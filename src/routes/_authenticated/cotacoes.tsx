import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Search } from "lucide-react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { PageHeader } from "@/components/ui-kit/page-header";
import { EmptyState, Panel } from "@/components/ui-kit/panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFinanceData } from "@/lib/api/use-finance-data";
import { getQuote } from "@/lib/market/quotes.functions";
import { INVESTMENT_TYPE_LABEL, type Investment } from "@/lib/finance/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/cotacoes")({
  head: () => ({
    meta: [
      { title: "Cotações em tempo real — SaasFin" },
      {
        name: "description",
        content: "Acompanhe a variação das ações dos seus investimentos em tempo real.",
      },
      { property: "og:title", content: "Cotações em tempo real — SaasFin" },
      { property: "og:description", content: "Gráficos ao vivo das ações da sua carteira." },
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

function toSymbol(inv: Investment) {
  const raw = (inv.name.trim().split(/\s+/)[0] ?? "").toUpperCase();
  if (inv.type === "CRIPTO") return raw.includes("-") ? raw : `${raw}-BRL`;
  return raw.includes(".") ? raw : `${raw}.SA`;
}

function QuotesPage() {
  const data = useFinanceData(new Date());
  const tradable = data.investments.filter((i) =>
    ["ACOES", "FIIS", "ETFS", "CRIPTO"].includes(i.type),
  );
  const [symbol, setSymbol] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [range, setRange] = useState<(typeof RANGES)[number]["v"]>("1d");
  const fetchQuote = useServerFn(getQuote);

  useEffect(() => {
    const first = tradable[0];
    if (!symbol && first) setSymbol(toSymbol(first));
  }, [symbol, tradable]);

  const quote = useQuery({
    queryKey: ["quote", symbol, range],
    queryFn: () => fetchQuote({ data: { symbol: symbol!, range } }),
    enabled: !!symbol,
    refetchInterval: 15_000,
    retry: 1,
  });

  const q = quote.data;
  const change = q ? q.price - q.previousClose : 0;
  const changePct = q && q.previousClose ? (change / q.previousClose) * 100 : 0;
  const up = change >= 0;
  const fmt = useMemo(
    () => new Intl.NumberFormat("pt-BR", { style: "currency", currency: q?.currency || "BRL" }),
    [q?.currency],
  );
  const fmtTime = (t: number) =>
    new Date(t).toLocaleString(
      "pt-BR",
      range === "1d"
        ? { hour: "2-digit", minute: "2-digit" }
        : { day: "2-digit", month: "2-digit" },
    );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cotações em tempo real"
        description="Selecione um ativo da sua carteira para ver a variação ao vivo (atualiza a cada 15s)."
        actions={
          <Button variant="outline" asChild>
            <Link to="/investimentos">
              <ArrowLeft aria-hidden /> Investimentos
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <Panel title="Meus ativos">
          <form
            className="mb-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (search.trim())
                setSymbol(
                  search.trim().toUpperCase().includes(".") || search.includes("-")
                    ? search.trim().toUpperCase()
                    : `${search.trim().toUpperCase()}.SA`,
                );
            }}
          >
            <Input
              placeholder="Ex.: BBDC4"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Button type="submit" size="icon" aria-label="Buscar">
              <Search className="size-4" />
            </Button>
          </form>
          {tradable.length === 0 ? (
            <EmptyState message="Cadastre ações, FIIs, ETFs ou cripto usando o código (ex.: BBDC4) como nome do ativo." />
          ) : (
            <ul className="space-y-1">
              {tradable.map((inv) => {
                const s = toSymbol(inv);
                return (
                  <li key={inv.id}>
                    <button
                      onClick={() => setSymbol(s)}
                      className={cn(
                        "w-full rounded-md px-3 py-2 text-left text-sm hover:bg-muted",
                        symbol === s && "bg-muted font-semibold",
                      )}
                    >
                      {inv.name}
                      <span className="block text-xs text-muted-foreground">
                        {INVESTMENT_TYPE_LABEL[inv.type]} · {s}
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
          ) : quote.isLoading ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Carregando cotação…</p>
          ) : quote.isError || !q ? (
            <EmptyState message="Não foi possível obter a cotação. Confira se o código do ativo está correto (ex.: BBDC4, PETR4)." />
          ) : (
            <>
              <div className="mb-4 flex flex-wrap items-baseline gap-3">
                <p className="text-numeric text-3xl font-semibold">{fmt.format(q.price)}</p>
                <p className={cn("text-sm font-medium", up ? "text-success" : "text-destructive")}>
                  {up ? "▲" : "▼"} {fmt.format(Math.abs(change))} ({changePct.toFixed(2)}%)
                </p>
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <span className="size-2 animate-pulse rounded-full bg-success" /> ao vivo
                </span>
              </div>
              <ResponsiveContainer width="100%" height={320}>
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
                  <XAxis dataKey="t" tickFormatter={fmtTime} minTickGap={40} fontSize={12} />
                  <YAxis
                    domain={["auto", "auto"]}
                    width={70}
                    fontSize={12}
                    tickFormatter={(v: number) => v.toFixed(2)}
                  />
                  <Tooltip
                    labelFormatter={(t) => fmtTime(Number(t))}
                    formatter={(v: number) => fmt.format(v)}
                  />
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
              <p className="mt-2 text-xs text-muted-foreground">
                Dados de mercado com possível atraso de até 15 minutos.
              </p>
            </>
          )}
        </Panel>
      </div>
    </div>
  );
}
