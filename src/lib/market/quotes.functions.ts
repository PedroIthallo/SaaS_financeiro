import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export type QuotePoint = { t: number; price: number };
export type QuoteResult = {
  symbol: string;
  name: string;
  currency: string;
  price: number;
  previousClose: number;
  points: QuotePoint[];
};

export const getQuote = createServerFn({ method: "GET" })
  .inputValidator((input) =>
    z
      .object({
        symbol: z
          .string()
          .trim()
          .min(1)
          .max(20)
          .regex(/^[A-Za-z0-9.\-^=]+$/),
        range: z.enum(["1d", "5d", "1mo", "6mo", "1y"]).default("1d"),
      })
      .parse(input),
  )
  .handler(async ({ data }): Promise<QuoteResult> => {
    const interval = { "1d": "5m", "5d": "30m", "1mo": "1d", "6mo": "1d", "1y": "1wk" }[data.range];
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      data.symbol.toUpperCase(),
    )}?interval=${interval}&range=${data.range}`;
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
    if (!res.ok) throw new Error("Ativo não encontrado ou cotação indisponível.");
    const json = (await res.json()) as any;
    const r = json?.chart?.result?.[0];
    if (!r) throw new Error("Ativo não encontrado.");
    const ts: number[] = r.timestamp ?? [];
    const closes: (number | null)[] = r.indicators?.quote?.[0]?.close ?? [];
    const points = ts
      .map((t, i) => ({ t: t * 1000, price: closes[i] as number }))
      .filter((p) => typeof p.price === "number");
    const meta = r.meta ?? {};
    return {
      symbol: meta.symbol ?? data.symbol,
      name: meta.longName ?? meta.shortName ?? meta.symbol ?? data.symbol,
      currency: meta.currency ?? "BRL",
      price: meta.regularMarketPrice ?? points.at(-1)?.price ?? 0,
      previousClose: meta.chartPreviousClose ?? meta.previousClose ?? points[0]?.price ?? 0,
      points,
    };
  });
