import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function limitQuotes(supabase: unknown) {
  const { enforceRateLimit } = await import("@/lib/security/rate-limit.server");
  await enforceRateLimit(supabase as never, "quotes", 3000, 3600);
}

export type QuotePoint = { t: number; price: number };

export type QuoteResult = {
  symbol: string;
  name: string;
  currency: string;
  /** Último preço negociado. */
  price: number;
  /** Fechamento do pregão anterior (base da variação do dia). */
  dayPreviousClose: number;
  /** Preço no início do período do gráfico (base da variação do período). */
  previousClose: number;
  dayHigh: number | null;
  dayLow: number | null;
  volume: number | null;
  high52: number | null;
  low52: number | null;
  /** Horário (ms) da última negociação. */
  marketTime: number | null;
  points: QuotePoint[];
};

type Json = Record<string, unknown>;

const num = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const text = (value: unknown): string | null => (typeof value === "string" && value ? value : null);
const asRecord = (value: unknown): Json =>
  value && typeof value === "object" ? (value as Json) : {};

const symbolSchema = z
  .string()
  .trim()
  .min(1)
  .max(20)
  .regex(/^[A-Za-z0-9.\-^=]+$/);

const INTERVAL: Record<string, string> = {
  "1d": "5m",
  "5d": "15m",
  "1mo": "1d",
  "6mo": "1d",
  "1y": "1wk",
};

function dayKey(ms: number, timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date(ms));
}

async function fetchChart(symbol: string, range: string, interval: string): Promise<QuoteResult> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    symbol.toUpperCase(),
  )}?interval=${interval}&range=${range}`;
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) throw new Error("Ativo não encontrado ou cotação indisponível.");
  const json = asRecord(await res.json());
  const result = asRecord((asRecord(json["chart"])["result"] as unknown[] | undefined)?.[0]);
  const meta = asRecord(result["meta"]);
  if (!Object.keys(meta).length) throw new Error("Ativo não encontrado.");

  const stamps = (result["timestamp"] as number[] | undefined) ?? [];
  const quote = asRecord((asRecord(result["indicators"])["quote"] as unknown[] | undefined)?.[0]);
  const closes = (quote["close"] as Array<number | null> | undefined) ?? [];
  const points = stamps
    .map((t, i) => ({ t: t * 1000, price: closes[i] as number }))
    .filter((p) => typeof p.price === "number");

  const price = num(meta["regularMarketPrice"]) ?? points.at(-1)?.price ?? 0;
  const marketSeconds = num(meta["regularMarketTime"]);
  const marketTime = marketSeconds ? marketSeconds * 1000 : (points.at(-1)?.t ?? null);
  const timeZone = text(meta["exchangeTimezoneName"]) ?? "America/Sao_Paulo";

  // Fechamento anterior = último ponto de um dia anterior ao da última negociação.
  let dayPreviousClose: number | null = null;
  if (marketTime) {
    const today = dayKey(marketTime, timeZone);
    for (let i = points.length - 1; i >= 0; i -= 1) {
      const point = points[i];
      if (point && dayKey(point.t, timeZone) < today) {
        dayPreviousClose = point.price;
        break;
      }
    }
  }
  dayPreviousClose ??= num(meta["previousClose"]) ?? num(meta["chartPreviousClose"]) ?? price;

  return {
    symbol: text(meta["symbol"]) ?? symbol,
    name: text(meta["longName"]) ?? text(meta["shortName"]) ?? text(meta["symbol"]) ?? symbol,
    currency: text(meta["currency"]) ?? "BRL",
    price,
    dayPreviousClose,
    previousClose: num(meta["chartPreviousClose"]) ?? points[0]?.price ?? dayPreviousClose,
    dayHigh: num(meta["regularMarketDayHigh"]),
    dayLow: num(meta["regularMarketDayLow"]),
    volume: num(meta["regularMarketVolume"]),
    high52: num(meta["fiftyTwoWeekHigh"]),
    low52: num(meta["fiftyTwoWeekLow"]),
    marketTime,
    points,
  };
}

/** Cripto só tem par em dólar na fonte: converte para reais pelo câmbio atual. */
async function fetchInBrl(
  symbol: string,
  range: string,
  interval: string,
  rate?: Promise<number>,
): Promise<QuoteResult> {
  const quote = await fetchChart(symbol, range, interval);
  if (quote.currency !== "USD" || !symbol.toUpperCase().endsWith("-USD")) return quote;
  const factor = await (rate ?? fetchChart("USDBRL=X", "1d", "5m").then((r) => r.price));
  if (!(factor > 0)) return quote;
  const scale = (v: number | null) => (v === null ? null : v * factor);
  return {
    ...quote,
    currency: "BRL",
    price: quote.price * factor,
    dayPreviousClose: quote.dayPreviousClose * factor,
    previousClose: quote.previousClose * factor,
    dayHigh: scale(quote.dayHigh),
    dayLow: scale(quote.dayLow),
    high52: scale(quote.high52),
    low52: scale(quote.low52),
    points: quote.points.map((p) => ({ t: p.t, price: p.price * factor })),
  };
}

/** Cotação e gráfico de um ativo. */
export const getQuote = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        symbol: symbolSchema,
        range: z.enum(["1d", "5d", "1mo", "6mo", "1y"]).default("1d"),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<QuoteResult> => {
    await limitQuotes(context.supabase);
    return fetchInBrl(data.symbol, data.range, INTERVAL[data.range] ?? "5m");
  });

export type QuoteSummary = Omit<QuoteResult, "points"> & { spark: number[] };
export type QuotesBatch = Record<string, QuoteSummary | null>;

function downsample(values: number[], max: number) {
  if (values.length <= max) return values;
  const step = (values.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => values[Math.round(i * step)] as number);
}

/** Cotações resumidas (com mini-gráfico de 5 dias) de vários ativos de uma vez. */
export const getQuotes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ symbols: z.array(symbolSchema).max(30) }).parse(input))
  .handler(async ({ data, context }): Promise<QuotesBatch> => {
    await limitQuotes(context.supabase);
    const unique = [...new Set(data.symbols.map((s) => s.toUpperCase()))];
    const rate = fetchChart("USDBRL=X", "1d", "5m").then((r) => r.price);
    rate.catch(() => undefined);
    const settled = await Promise.allSettled(unique.map((s) => fetchInBrl(s, "5d", "30m", rate)));
    const out: QuotesBatch = {};
    unique.forEach((symbol, index) => {
      const result = settled[index];
      if (result?.status === "fulfilled") {
        const { points, ...rest } = result.value;
        out[symbol] = {
          ...rest,
          spark: downsample(
            points.map((p) => p.price),
            48,
          ),
        };
      } else {
        out[symbol] = null;
      }
    });
    return out;
  });

export type SymbolSuggestion = {
  symbol: string;
  name: string;
  kind: "Ação" | "FII / ETF" | "Cripto";
};

/** Sugestões de ativos (B3 e cripto) a partir do que o usuário digita. */
export const searchSymbols = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ q: z.string().trim().min(2).max(40) }).parse(input))
  .handler(async ({ data, context }): Promise<SymbolSuggestion[]> => {
    await limitQuotes(context.supabase);
    const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(
      data.q,
    )}&quotesCount=15&newsCount=0&lang=pt-BR&region=BR`;
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
    if (!res.ok) return [];
    const json = asRecord(await res.json());
    const quotes = (json["quotes"] as unknown[] | undefined) ?? [];

    const out: SymbolSuggestion[] = [];
    for (const raw of quotes) {
      const item = asRecord(raw);
      const symbol = text(item["symbol"]);
      const type = text(item["quoteType"]);
      if (!symbol || !type) continue;
      const name = text(item["longname"]) ?? text(item["shortname"]) ?? symbol;
      if (symbol.endsWith(".SA") && (type === "EQUITY" || type === "ETF")) {
        const code = symbol.replace(".SA", "");
        if (/\d[FQ]$/.test(code)) continue; // lote fracionário e variantes
        out.push({
          symbol,
          name,
          kind: type === "ETF" || /11$/.test(code) ? "FII / ETF" : "Ação",
        });
      } else if (type === "CRYPTOCURRENCY" && symbol.endsWith("-USD")) {
        out.push({ symbol, name: name.replace(/\s+USD$/, ""), kind: "Cripto" });
      }
    }
    return out.slice(0, 8);
  });
