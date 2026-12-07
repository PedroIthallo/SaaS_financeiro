import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Pause, Play, RefreshCw, Search, TrendingDown, TrendingUp } from "lucide-react";
import {
  Area,
  AreaChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { PageHeader } from "@/components/ui-kit/page-header";
import { EmptyState, Panel } from "@/components/ui-kit/panel";
import { StatCard } from "@/components/ui-kit/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useFinanceData } from "@/lib/api/use-finance-data";
import { formatCurrency } from "@/lib/finance/money";
import { INVESTMENT_TYPE_LABEL, type Investment } from "@/lib/finance/types";
import {
  getQuote,
  getQuotes,
  type QuoteSummary,
  type QuotesBatch,
} from "@/lib/market/quotes.functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/cotacoes")({
  head: () => ({
    meta: [
      { title: "Cotações ao vivo — SaasFin" },
      {
        name: "description",
        content: "Acompanhe preço, variação do dia e histórico dos ativos da sua carteira.",
      },
      { property: "og:title", content: "Cotações ao vivo — SaasFin" },
      { property: "og:description", content: "Carteira atualizada automaticamente." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: QuotesPage,
});

const RANGES = [
  { v: "1d", l: "Hoje" },
  { v: "5d", l: "5 dias" },
  { v: "1mo", l: "1 mês" },
  { v: "6mo", l: "6 meses" },
  { v: "1y", l: "1 ano" },
] as const;

type Range = (typeof RANGES)[number]["v"];

const LIVE_MS = 15_000;
const FRESH_MS = 20 * 60_000;

function toSymbol(inv: Investment) {
  const raw = (inv.name.trim().split(/\s+/)[0] ?? "").toUpperCase();
  if (inv.type === "CRIPTO") return raw.includes("-") ? raw : `${raw}-USD`;
  return raw.includes(".") ? raw : `${raw}.SA`;
}

function normalizeSearch(value: string) {
  const code = value.trim().toUpperCase();
  return code.includes(".") || code.includes("-") ? code : `${code}.SA`;
}

const money = (value: number, currency: string) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency }).format(value);
const pct = (value: number) => `${value >= 0 ? "+" : ""}${value.toFixed(2).replace(".", ",")}%`;
const signed = (value: number, currency: string) =>
  `${value >= 0 ? "+" : "−"}${money(Math.abs(value), currency)}`;
const compact = (value: number) =>
  new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 }).format(value);

function dayChange(q: Pick<QuoteSummary, "price" | "dayPreviousClose">) {
  const change = q.price - q.dayPreviousClose;
  return { change, pct: q.dayPreviousClose ? (change / q.dayPreviousClose) * 100 : 0 };
}

/** Segundos desde um instante, atualizado a cada segundo. */
function useSecondsSince(timestamp: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return timestamp ? Math.max(Math.round((now - timestamp) / 1000), 0) : null;
}

function Sparkline({ values, up }: { values: number[]; up: boolean }) {
  if (values.length < 2) return <div className="h-8 w-24" aria-hidden />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const points = values
    .map((v, i) => `${(i / (values.length - 1)) * 96},${30 - ((v - min) / span) * 28 - 1}`)
    .join(" ");
  return (
    <svg viewBox="0 0 96 30" className="h-8 w-24" role="img" aria-label="Últimos 5 dias">
      <polyline
        points={points}
        fill="none"
        stroke={up ? "var(--color-success)" : "var(--color-destructive)"}
        strokeWidth="1.8"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

function QuotesPage() {
  const data = useFinanceData(new Date());
  const tradable = useMemo(
    () => data.investments.filter((i) => ["ACOES", "FIIS", "ETFS", "CRIPTO"].includes(i.type)),
    [data.investments],
  );
  const rows = useMemo(() => tradable.map((inv) => ({ inv, symbol: toSymbol(inv) })), [tradable]);
  const symbols = useMemo(() => [...new Set(rows.map((r) => r.symbol))], [rows]);

  const [symbol, setSymbol] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [range, setRange] = useState<Range>("1d");
  const [live, setLive] = useState(true);
  const fetchQuote = useServerFn(getQuote);
  const fetchQuotes = useServerFn(getQuotes);

  useEffect(() => {
    const first = rows[0];
    if (!symbol && first) setSymbol(first.symbol);
  }, [symbol, rows]);

  const batch = useQuery({
    queryKey: ["quotes", symbols],
    queryFn: () => fetchQuotes({ data: { symbols } }),
    enabled: symbols.length > 0,
    refetchInterval: live ? LIVE_MS : false,
    retry: 1,
  });

  const detail = useQuery({
    queryKey: ["quote", symbol, range],
    queryFn: () => fetchQuote({ data: { symbol: symbol!, range } }),
    enabled: !!symbol,
    refetchInterval: live ? (range === "1d" || range === "5d" ? LIVE_MS : 60_000) : false,
    retry: 1,
  });

  const quotes: QuotesBatch = batch.data ?? {};
  const secondsAgo = useSecondsSince(Math.max(batch.dataUpdatedAt, detail.dataUpdatedAt));

  // Resumo da carteira
  const holdings = rows.flatMap(({ inv, symbol: s }) => {
    const q = quotes[s];
    if (!q) return [];
    const qty = Number(inv.quantity);
    const avg = Number(inv.avg_price);
    const day = dayChange(q);
    return [
      {
        inv,
        symbol: s,
        q,
        qty,
        value: qty * q.price,
        dayPnl: qty * day.change,
        dayPct: day.pct,
        cost: qty * avg,
        pnl: avg > 0 ? qty * (q.price - avg) : null,
      },
    ];
  });
  const totalValue = holdings.reduce((a, h) => a + h.value, 0);
  const dayPnl = holdings.reduce((a, h) => a + h.dayPnl, 0);
  const dayBase = totalValue - dayPnl;
  const costed = holdings.filter((h) => h.pnl !== null);
  const totalPnl = costed.reduce((a, h) => a + (h.pnl ?? 0), 0);
  const totalCost = costed.reduce((a, h) => a + h.cost, 0);
  const sorted = [...holdings].sort((a, b) => b.dayPct - a.dayPct);
  const best = sorted[0];
  const worst = sorted.length > 1 ? sorted[sorted.length - 1] : undefined;
  const loadingBatch = data.loading || (symbols.length > 0 && batch.isLoading);

  const lastTrade = Math.max(0, ...Object.values(quotes).map((q) => q?.marketTime ?? 0));
  const marketOpen = lastTrade > 0 && Date.now() - lastTrade < FRESH_MS;

  // Destaque quando o preço muda
  const previous = useRef<Record<string, number>>({});
  const [flash, setFlash] = useState<Record<string, "up" | "down">>({});
  useEffect(() => {
    const changes: Record<string, "up" | "down"> = {};
    for (const [s, q] of Object.entries(quotes)) {
      if (!q) continue;
      const before = previous.current[s];
      if (before !== undefined && before !== q.price) changes[s] = q.price > before ? "up" : "down";
      previous.current[s] = q.price;
    }
    if (Object.keys(changes).length === 0) return;
    setFlash(changes);
    const id = window.setTimeout(() => setFlash({}), 1200);
    return () => window.clearTimeout(id);
  }, [batch.dataUpdatedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const q = detail.data;
  const currency = q?.currency || "BRL";
  const day = q ? dayChange(q) : null;
  const up = (day?.change ?? 0) >= 0;
  const periodStart = q?.points[0]?.price ?? q?.previousClose ?? 0;
  const periodChange = q ? q.price - periodStart : 0;
  const periodPct = periodStart ? (periodChange / periodStart) * 100 : 0;
  const position = holdings.find((h) => h.symbol === symbol);

  const fmtTime = (t: number) =>
    new Date(t).toLocaleString(
      "pt-BR",
      range === "1d"
        ? { hour: "2-digit", minute: "2-digit" }
        : range === "5d"
          ? { weekday: "short", hour: "2-digit", minute: "2-digit" }
          : { day: "2-digit", month: "2-digit" },
    );

  function refreshAll() {
    void batch.refetch();
    void detail.refetch();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cotações ao vivo"
        description="Preço, variação do dia e histórico dos ativos da sua carteira, atualizados automaticamente."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={marketOpen ? "success" : "muted"}>
              <span
                className={cn(
                  "mr-1.5 inline-block size-2 rounded-full",
                  marketOpen && live ? "animate-pulse bg-success" : "bg-muted-foreground",
                )}
                aria-hidden
              />
              {marketOpen ? "Mercado aberto" : "Mercado fechado"}
            </Badge>
            <span className="text-xs text-muted-foreground" aria-live="off">
              {live
                ? secondsAgo === null
                  ? "Conectando…"
                  : `Atualizado há ${secondsAgo}s`
                : "Atualização pausada"}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setLive((v) => !v)}
              aria-pressed={live}
            >
              {live ? <Pause aria-hidden /> : <Play aria-hidden />}
              {live ? "Pausar" : "Retomar"}
            </Button>
            <Button variant="outline" size="icon" aria-label="Atualizar agora" onClick={refreshAll}>
              <RefreshCw
                className={cn("size-4", (batch.isFetching || detail.isFetching) && "animate-spin")}
              />
            </Button>
            <Button variant="outline" asChild>
              <Link to="/investimentos">
                <ArrowLeft aria-hidden /> Investimentos
              </Link>
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          loading={loadingBatch}
          label="Valor da carteira"
          value={totalValue}
          hint={`${holdings.length} ativo(s) com cotação`}
        />
        <StatCard
          loading={loadingBatch}
          label="Variação hoje"
          value={dayPnl}
          tone={dayPnl >= 0 ? "positive" : "negative"}
          icon={dayPnl >= 0 ? TrendingUp : TrendingDown}
          hint={dayBase > 0 ? pct((dayPnl / dayBase) * 100) : ""}
        />
        <StatCard
          loading={loadingBatch}
          label="Resultado total"
          value={totalPnl}
          tone={totalPnl >= 0 ? "positive" : "negative"}
          hint={
            totalCost > 0
              ? `${pct((totalPnl / totalCost) * 100)} sobre o preço médio`
              : "Informe o preço médio nos investimentos"
          }
        />
        <StatCard
          loading={loadingBatch}
          label="Destaques do dia"
          value={best ? `${best.inv.name.split(/\s+/)[0]} ${pct(best.dayPct)}` : "—"}
          hint={worst ? `Pior: ${worst.inv.name.split(/\s+/)[0]} ${pct(worst.dayPct)}` : ""}
          tone="positive"
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,26rem)_1fr]">
        <Panel title="Minha carteira">
          <form
            className="mb-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (search.trim()) setSymbol(normalizeSearch(search));
            }}
          >
            <Input
              placeholder="Buscar outro ativo (ex.: BBDC4)"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Buscar ativo pelo código"
            />
            <Button type="submit" size="icon" aria-label="Buscar">
              <Search className="size-4" />
            </Button>
          </form>

          {data.loading ? (
            <div className="space-y-2">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <EmptyState message="Cadastre ações, FIIs, ETFs ou cripto usando o código (ex.: BBDC4) como nome do ativo." />
          ) : (
            <ul className="space-y-1">
              {rows.map(({ inv, symbol: s }) => {
                const quote = quotes[s];
                const d = quote ? dayChange(quote) : null;
                const isUp = (d?.change ?? 0) >= 0;
                const h = holdings.find((x) => x.inv.id === inv.id);
                return (
                  <li key={inv.id}>
                    <button
                      onClick={() => setSymbol(s)}
                      aria-pressed={symbol === s}
                      className={cn(
                        "grid w-full grid-cols-[1fr_auto_auto] items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-muted",
                        symbol === s && "bg-muted",
                        flash[s] === "up" && "bg-success-soft",
                        flash[s] === "down" && "bg-danger-soft",
                      )}
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold">{inv.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {INVESTMENT_TYPE_LABEL[inv.type]} · {Number(inv.quantity)} un.
                        </span>
                      </span>
                      {quote ? <Sparkline values={quote.spark} up={isUp} /> : <span />}
                      <span className="text-right">
                        {quote && d ? (
                          <>
                            <span className="text-numeric block text-sm font-semibold">
                              {money(quote.price, quote.currency)}
                            </span>
                            <span
                              className={cn(
                                "text-numeric block text-xs font-medium",
                                isUp ? "text-success" : "text-destructive",
                              )}
                            >
                              {pct(d.pct)}
                              {h ? ` · ${signed(h.dayPnl, quote.currency)}` : ""}
                            </span>
                          </>
                        ) : batch.isLoading ? (
                          <Skeleton className="h-8 w-20" />
                        ) : (
                          <span className="text-xs text-muted-foreground">sem cotação</span>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel
          title={q ? `${q.name} (${q.symbol})` : (symbol ?? "Selecione um ativo")}
          actions={RANGES.map((r) => (
            <Button
              key={r.v}
              size="sm"
              variant={range === r.v ? "default" : "outline"}
              onClick={() => setRange(r.v)}
            >
              {r.l}
            </Button>
          ))}
        >
          {!symbol ? (
            <EmptyState message="Escolha um ativo para ver o gráfico." />
          ) : detail.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-10 w-64" />
              <Skeleton className="h-72 w-full" />
            </div>
          ) : detail.isError || !q || !day ? (
            <EmptyState message="Não foi possível obter a cotação. Confira se o código do ativo está correto (ex.: BBDC4, PETR4)." />
          ) : (
            <>
              <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-numeric text-3xl font-semibold">{money(q.price, currency)}</p>
                  <p
                    className={cn("text-sm font-medium", up ? "text-success" : "text-destructive")}
                  >
                    {up ? "▲" : "▼"} {signed(day.change, currency)} ({pct(day.pct)}) hoje
                  </p>
                </div>
                <div className="text-right text-xs text-muted-foreground">
                  <p>
                    Última negociação:{" "}
                    {q.marketTime
                      ? new Date(q.marketTime).toLocaleString("pt-BR", {
                          day: "2-digit",
                          month: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "—"}
                  </p>
                  <p>
                    No período:{" "}
                    <span className={periodChange >= 0 ? "text-success" : "text-destructive"}>
                      {signed(periodChange, currency)} ({pct(periodPct)})
                    </span>
                  </p>
                </div>
              </div>

              <ResponsiveContainer width="100%" height={300}>
                <AreaChart data={q.points}>
                  <defs>
                    <linearGradient id="qfill" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="0%"
                        stopColor={up ? "var(--color-success)" : "var(--color-destructive)"}
                        stopOpacity={0.35}
                      />
                      <stop
                        offset="100%"
                        stopColor={up ? "var(--color-success)" : "var(--color-destructive)"}
                        stopOpacity={0}
                      />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="t" tickFormatter={fmtTime} minTickGap={48} fontSize={12} />
                  <YAxis
                    domain={["auto", "auto"]}
                    width={64}
                    fontSize={12}
                    tickFormatter={(v: number) => v.toFixed(2)}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "var(--color-card)",
                      border: "1px solid var(--color-border)",
                      borderRadius: 8,
                    }}
                    labelFormatter={(t) => fmtTime(Number(t))}
                    formatter={(v: number) => money(v, currency)}
                  />
                  {range === "1d" ? (
                    <ReferenceLine
                      y={q.dayPreviousClose}
                      stroke="var(--color-muted-foreground)"
                      strokeDasharray="4 4"
                      label={{
                        value: "Fech. anterior",
                        fill: "var(--color-muted-foreground)",
                        fontSize: 11,
                        position: "insideTopLeft",
                      }}
                    />
                  ) : null}
                  <Area
                    type="monotone"
                    dataKey="price"
                    name="Preço"
                    stroke={up ? "var(--color-success)" : "var(--color-destructive)"}
                    fill="url(#qfill)"
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>

              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3 lg:grid-cols-5">
                {(
                  [
                    ["Fechamento anterior", money(q.dayPreviousClose, currency)],
                    [
                      "Mín. – Máx. do dia",
                      q.dayLow !== null && q.dayHigh !== null
                        ? `${money(q.dayLow, currency)} – ${money(q.dayHigh, currency)}`
                        : "—",
                    ],
                    [
                      "Mín. – Máx. 52 sem.",
                      q.low52 !== null && q.high52 !== null
                        ? `${money(q.low52, currency)} – ${money(q.high52, currency)}`
                        : "—",
                    ],
                    ["Volume", q.volume !== null ? compact(q.volume) : "—"],
                    [
                      "Sua posição",
                      position
                        ? `${position.qty} un. · ${formatCurrency(position.value)}`
                        : "Fora da carteira",
                    ],
                  ] as const
                ).map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="text-numeric font-medium">{value}</dd>
                  </div>
                ))}
              </dl>

              {position ? (
                <div className="mt-3 grid grid-cols-1 gap-3 rounded-lg border border-border bg-muted/40 p-3 text-sm sm:grid-cols-3">
                  <div>
                    <p className="text-xs text-muted-foreground">Ganho/perda hoje</p>
                    <p
                      className={cn(
                        "text-numeric font-semibold",
                        position.dayPnl >= 0 ? "text-success" : "text-destructive",
                      )}
                    >
                      {signed(position.dayPnl, currency)} ({pct(position.dayPct)})
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Preço médio</p>
                    <p className="text-numeric font-medium">
                      {Number(position.inv.avg_price) > 0
                        ? money(Number(position.inv.avg_price), currency)
                        : "não informado"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Resultado total</p>
                    {position.pnl !== null ? (
                      <p
                        className={cn(
                          "text-numeric font-semibold",
                          position.pnl >= 0 ? "text-success" : "text-destructive",
                        )}
                      >
                        {signed(position.pnl, currency)} (
                        {pct((position.pnl / position.cost) * 100)})
                      </p>
                    ) : (
                      <p className="text-muted-foreground">—</p>
                    )}
                  </div>
                </div>
              ) : null}

              <p className="mt-3 text-xs text-muted-foreground">
                Atualiza a cada {LIVE_MS / 1000}s enquanto a página está aberta. Os preços vêm de
                uma fonte pública e podem ter atraso de alguns minutos em relação à bolsa.
              </p>
            </>
          )}
        </Panel>
      </div>
    </div>
  );
}
