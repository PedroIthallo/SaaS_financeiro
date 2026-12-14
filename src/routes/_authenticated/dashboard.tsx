import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import {
  AlertTriangle,
  FileUp,
  Plus,
  Sparkles,
  Target,
  CheckCircle2,
  CreditCard,
  Receipt,
  Landmark,
  PiggyBank,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Button } from "@/components/ui/button";
import { MonthPicker } from "@/components/ui-kit/month-picker";
import { PageHeader } from "@/components/ui-kit/page-header";
import { EmptyState, Panel } from "@/components/ui-kit/panel";
import { StatCard } from "@/components/ui-kit/stat-card";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ChartSkeleton, StatGridSkeleton } from "@/components/ui-kit/skeletons";
import { useFinanceData } from "@/lib/api/use-finance-data";
import { formatDate, shortMonthLabel } from "@/lib/finance/dates";
import { formatCompact, formatCurrency, formatPercent } from "@/lib/finance/money";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard financeiro — SaasFin" },
      { name: "description", content: "Receitas, despesas, patrimônio e alertas do mês." },
      { property: "og:title", content: "Dashboard financeiro — SaasFin" },
      { property: "og:description", content: "Sua vida financeira em um só painel." },
    ],
  }),
  component: DashboardPage,
});

const PIE_COLORS = [
  "var(--color-chart-1)",
  "var(--color-chart-2)",
  "var(--color-chart-3)",
  "var(--color-chart-4)",
  "var(--color-chart-5)",
  "var(--color-chart-6)",
];

const TOOLTIP_STYLE = {
  backgroundColor: "var(--color-popover)",
  border: "1px solid var(--color-border)",
  borderRadius: 10,
  boxShadow: "var(--shadow-pop)",
  fontSize: 13,
  color: "var(--color-popover-foreground)",
} as const;
const TOOLTIP_TEXT = { color: "var(--color-popover-foreground)" } as const;

const AXIS_TICK = { fill: "var(--color-muted-foreground)", fontSize: 12 } as const;

function DashboardPage() {
  const [reference, setReference] = useState(() => new Date());
  const [showAllAlerts, setShowAllAlerts] = useState(false);
  const data = useFinanceData(reference);
  const loading = data.loading;

  const historyData = data.history.map((row) => ({
    name: shortMonthLabel(row.month),
    Receitas: row.income,
    Despesas: row.expense,
    Saldo: row.balance,
    Taxa: Number(row.savingsRate.toFixed(1)),
  }));

  const categoryData = data.categorySpend.slice(0, 6);
  const biggest = categoryData[0];
  const [selectedCategory, setSelectedCategory] = useState<number | null>(null);
  const selected = selectedCategory !== null ? categoryData[selectedCategory] : undefined;
  const selectedRows = selected
    ? data.monthTransactions
        .filter((tx) => {
          if (tx.kind !== "EXPENSE") return false;
          let cat = data.categories.find((c) => c.id === tx.category_id);
          if (cat?.parent_id && data.categories.some((c) => c.id === cat?.parent_id)) {
            cat = data.categories.find((c) => c.id === cat?.parent_id);
          }
          return (cat?.id ?? null) === selected.categoryId;
        })
        .sort((a, b) => Number(b.amount) - Number(a.amount))
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Minha vida financeira"
        description="Como está o mês: o que entrou, o que saiu e o que sobrou."
        actions={<MonthPicker value={reference} onChange={setReference} />}
      />

      {/* 0. Resumo em destaque */}
      {loading ? (
        <div className="h-64 animate-pulse rounded-[2rem] bg-primary/20" />
      ) : (
        <section
          aria-label="Resumo"
          className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[oklch(0.5_0.24_293)] to-[oklch(0.32_0.15_295)] p-6 text-white shadow-[0_18px_40px_oklch(0.4_0.2_293/0.28)] sm:p-8"
        >
          <div className="pointer-events-none absolute -top-16 -right-10 size-56 rounded-full bg-white/10" />
          <p className="text-sm font-semibold text-white/80">Saldo disponível</p>
          <p className="text-numeric mt-1 text-4xl font-extrabold tracking-tight sm:text-5xl">
            {formatCurrency(data.available)}
          </p>
          <div className="mt-3 flex flex-wrap gap-2 text-xs font-bold">
            <span className="rounded-full bg-white/15 px-3 py-1.5">
              Guardado {formatCurrency(data.saved)}
            </span>
            <span className="rounded-full bg-white/15 px-3 py-1.5">
              Fim do mês {formatCurrency(data.projection.projectedBalance)}
            </span>
          </div>
          <div className="mt-6 grid max-w-md grid-cols-4 gap-2">
            {[
              { to: "/lancamentos", label: "Lançar", icon: Plus, search: { novo: true } },
              { to: "/caixa-de-entrada", label: "Importar", icon: FileUp },
              { to: "/metas", label: "Metas", icon: Target },
              { to: "/assistente", label: "Assistente", icon: Sparkles },
            ].map((item) => (
              <Link
                key={item.label}
                to={item.to}
                {...(item.search ? { search: item.search } : {})}
                className="group flex flex-col items-center gap-2 text-xs font-semibold"
              >
                <span className="flex size-14 items-center justify-center rounded-[1.25rem] bg-white text-primary shadow-sm transition-transform group-active:scale-95">
                  <item.icon className="size-6" aria-hidden />
                </span>
                {item.label}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 1. O essencial: 3 números */}
      {loading ? (
        <StatGridSkeleton count={3} />
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          <StatCard
            label="Saldo do mês"
            value={data.summary.balance}
            icon={Wallet}
            size="lg"
            hint={`Taxa de economia ${formatPercent(data.summary.savingsRate)}`}
            tone={data.summary.balance >= 0 ? "positive" : "negative"}
          />
          <StatCard
            label="Receitas do mês"
            value={data.summary.income}
            icon={TrendingUp}
            size="lg"
            tone="positive"
            invertChange={false}
            changeRate={data.incomeChangeRate}
          />
          <StatCard
            label="Despesas do mês"
            value={data.summary.expense}
            icon={TrendingDown}
            size="lg"
            tone="negative"
            changeRate={data.expenseChangeRate}
          />
        </div>
      )}

      {/* 2. O que precisa de atenção */}
      {!loading && data.alerts.length > 0 ? (
        <section aria-label="Alertas" className="space-y-2">
          {(showAllAlerts ? data.alerts : data.alerts.slice(0, 2)).map((alert) => (
            <div
              key={alert.id}
              role={alert.level === "danger" ? "alert" : undefined}
              className={cn(
                "flex items-start gap-3 rounded-xl border px-4 py-3 text-sm",
                alert.level === "danger" &&
                  "border-destructive/20 bg-danger-soft text-danger-soft-foreground",
                alert.level === "warning" &&
                  "border-warning/30 bg-warning-soft text-warning-soft-foreground",
                alert.level === "success" &&
                  "border-success/20 bg-success-soft text-success-soft-foreground",
              )}
            >
              {alert.level === "success" ? (
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
              ) : (
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              )}
              <span>
                <strong className="font-semibold">{alert.title}</strong>
                <span className="block opacity-90">{alert.detail}</span>
              </span>
            </div>
          ))}
          {data.alerts.length > 2 ? (
            <button
              type="button"
              onClick={() => setShowAllAlerts((v) => !v)}
              className="text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              {showAllAlerts ? "Mostrar menos" : `Ver mais ${data.alerts.length - 2} alerta(s)`}
            </button>
          ) : null}
        </section>
      ) : null}

      {/* 3. Detalhes sob demanda */}
      <Tabs defaultValue="mes" className="space-y-5">
        <TabsList className="h-11 w-full justify-start overflow-x-auto sm:w-auto">
          <TabsTrigger value="mes">Visão do mês</TabsTrigger>
          <TabsTrigger value="evolucao">Evolução</TabsTrigger>
          <TabsTrigger value="planejamento">Planejamento</TabsTrigger>
          <TabsTrigger value="patrimonio">Patrimônio</TabsTrigger>
        </TabsList>

        <TabsContent value="mes" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Onde estou gastando?" description="Top categorias do mês">
              {loading ? (
                <ChartSkeleton height={240} />
              ) : categoryData.length === 0 ? (
                <EmptyState
                  icon={Receipt}
                  title="Sem despesas neste mês"
                  message="Quando você registrar despesas, as categorias com mais gastos aparecem aqui."
                />
              ) : (
                <div className="space-y-4">
                  {categoryData.map((item, index) => (
                    <div key={item.name}>
                      <div className="flex items-center justify-between gap-3 text-sm">
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            className="size-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: PIE_COLORS[index % PIE_COLORS.length] ?? "" }}
                          />
                          <span className="truncate">{item.name}</span>
                        </span>
                        <span className="text-numeric shrink-0 text-muted-foreground">
                          {formatCurrency(item.total)} · {formatPercent(item.share)}
                        </span>
                      </div>
                      <Progress value={item.share} className="mt-1.5 h-1.5" />
                    </div>
                  ))}
                  {biggest ? (
                    <p className="pt-1 text-xs text-muted-foreground">
                      Maior categoria: <strong className="text-foreground">{biggest.name}</strong>
                    </p>
                  ) : null}
                </div>
              )}
            </Panel>

            <Panel title="Distribuição das despesas">
              {loading ? (
                <ChartSkeleton />
              ) : categoryData.length === 0 ? (
                <EmptyState icon={Receipt} message="Sem dados para o gráfico neste mês." />
              ) : (
                <Popover
                  open={selectedCategory !== null}
                  onOpenChange={(v) => !v && setSelectedCategory(null)}
                >
                  <PopoverAnchor asChild>
                    <div>
                      <ResponsiveContainer width="100%" height={240}>
                        <PieChart>
                          <Pie
                            data={categoryData}
                            dataKey="total"
                            nameKey="name"
                            innerRadius={62}
                            outerRadius={96}
                            paddingAngle={2}
                            stroke="var(--color-card)"
                            strokeWidth={2}
                            className="cursor-pointer"
                            onClick={(_, index) => setSelectedCategory(index)}
                          >
                            {categoryData.map((entry, index) => (
                              <Cell key={entry.name} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip
                            contentStyle={TOOLTIP_STYLE}
                            itemStyle={TOOLTIP_TEXT}
                            labelStyle={TOOLTIP_TEXT}
                            formatter={(value: number) => formatCurrency(value)}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  </PopoverAnchor>
                  <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                    {categoryData.map((item, index) => (
                      <li key={item.name}>
                        <button
                          type="button"
                          onClick={() => setSelectedCategory(index)}
                          className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-sm hover:bg-muted"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span
                              className="size-2.5 shrink-0 rounded-full"
                              style={{ background: PIE_COLORS[index % PIE_COLORS.length] }}
                            />
                            <span className="truncate">{item.name}</span>
                          </span>
                          <span className="text-numeric shrink-0 text-muted-foreground">
                            {formatCurrency(item.total)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  <PopoverContent className="w-80" side="right" align="center" draggable>
                    {selected ? (
                      <div className="space-y-2">
                        <p className="text-sm font-semibold">
                          {selected.name} · {formatCurrency(selected.total)}
                        </p>
                        <ul className="max-h-64 divide-y divide-border overflow-y-auto text-sm">
                          {selectedRows.map((tx) => (
                            <li
                              key={tx.id}
                              className="flex items-center justify-between gap-3 py-1.5"
                            >
                              <span className="min-w-0">
                                <span className="block truncate">{tx.description}</span>
                                <span className="text-xs text-muted-foreground">
                                  {formatDate(tx.date)}
                                </span>
                              </span>
                              <span className="text-numeric shrink-0 font-medium">
                                {formatCurrency(tx.amount)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </PopoverContent>
                </Popover>
              )}
            </Panel>
          </div>

          <Panel title="Gastos fixos x pontuais" description="Fixos primeiro, depois pontuais">
            <dl className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl bg-muted/60 p-4">
                <dt className="text-sm text-muted-foreground">Fixos</dt>
                <dd className="text-numeric mt-1 text-xl font-semibold">
                  {formatCurrency(data.summary.fixedExpense)}
                </dd>
              </div>
              <div className="rounded-xl bg-muted/60 p-4">
                <dt className="text-sm text-muted-foreground">Pontuais</dt>
                <dd className="text-numeric mt-1 text-xl font-semibold">
                  {formatCurrency(data.summary.oneTimeExpense)}
                </dd>
              </div>
            </dl>
          </Panel>
        </TabsContent>

        <TabsContent value="evolucao" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Receitas x despesas" description="Últimos 6 meses">
              {loading ? (
                <ChartSkeleton />
              ) : (
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={historyData} barGap={4}>
                    <CartesianGrid vertical={false} stroke="var(--color-border)" />
                    <XAxis dataKey="name" tick={AXIS_TICK} axisLine={false} tickLine={false} />
                    <YAxis
                      tick={AXIS_TICK}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) => formatCompact(v)}
                    />
                    <Tooltip
                      cursor={{ fill: "var(--color-muted)" }}
                      contentStyle={TOOLTIP_STYLE}
                      itemStyle={TOOLTIP_TEXT}
                      labelStyle={TOOLTIP_TEXT}
                      formatter={(value: number) => formatCurrency(value)}
                    />
                    <Legend iconType="circle" />
                    <Bar dataKey="Receitas" fill="var(--color-chart-2)" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Despesas" fill="var(--color-chart-4)" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </Panel>

            <Panel title="Evolução do saldo" description="Quanto sobrou em cada mês">
              {loading ? (
                <ChartSkeleton />
              ) : (
                <ResponsiveContainer width="100%" height={260}>
                  <AreaChart data={historyData}>
                    <CartesianGrid vertical={false} stroke="var(--color-border)" />
                    <XAxis dataKey="name" tick={AXIS_TICK} axisLine={false} tickLine={false} />
                    <YAxis
                      tick={AXIS_TICK}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) => formatCompact(v)}
                    />
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      itemStyle={TOOLTIP_TEXT}
                      labelStyle={TOOLTIP_TEXT}
                      formatter={(value: number) => formatCurrency(value)}
                    />
                    <Area
                      type="monotone"
                      dataKey="Saldo"
                      stroke="var(--color-chart-1)"
                      strokeWidth={2}
                      fill="var(--color-chart-1)"
                      fillOpacity={0.15}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </Panel>
          </div>

          <Panel title="Taxa de economia" description="Percentual da renda que sobrou">
            {loading ? (
              <ChartSkeleton height={160} />
            ) : (
              <ResponsiveContainer width="100%" height={160}>
                <LineChart data={historyData}>
                  <CartesianGrid vertical={false} stroke="var(--color-border)" />
                  <XAxis dataKey="name" tick={AXIS_TICK} axisLine={false} tickLine={false} />
                  <YAxis
                    tick={AXIS_TICK}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v: number) => `${v}%`}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    itemStyle={TOOLTIP_TEXT}
                    labelStyle={TOOLTIP_TEXT}
                    formatter={(value: number) => `${value}%`}
                  />
                  <Line
                    type="monotone"
                    dataKey="Taxa"
                    stroke="var(--color-chart-3)"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </Panel>
        </TabsContent>

        <TabsContent value="planejamento" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-3">
            <Panel title="Planejamento de economia">
              <p className="text-sm text-muted-foreground">
                Meta de {formatPercent(data.targetRate)} da renda
              </p>
              <p className="text-numeric mt-2 text-2xl font-semibold">
                {formatCurrency(data.savingsPlan.achieved)}{" "}
                <span className="text-base font-normal text-muted-foreground">
                  / {formatCurrency(data.savingsPlan.target)}
                </span>
              </p>
              <Progress value={data.savingsPlan.progress} className="mt-3 h-2" />
              <p className="mt-2 text-xs text-muted-foreground">
                {formatPercent(data.savingsPlan.progress)} da meta mensal
              </p>
            </Panel>

            <Panel title="Previsão financeira">
              <dl className="space-y-2 text-sm">
                <Row label="Saldo atual" value={data.projection.currentBalance} />
                <Row label="Receitas a receber" value={data.projection.scheduledIncome} />
                <Row label="Despesas recorrentes" value={-data.projection.recurringExpenses} />
                <Row label="Parcelas do mês" value={-data.projection.installments} />
                {data.projection.otherExpenses > 0 ? (
                  <Row label="Outras despesas previstas" value={-data.projection.otherExpenses} />
                ) : null}
                <div className="border-t border-border pt-2">
                  <Row
                    label="Saldo projetado (fim do mês)"
                    value={data.projection.projectedBalance}
                    strong
                  />
                </div>
              </dl>
              {data.projection.negative ? (
                <p className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger-soft-foreground">
                  Atenção: considerando o que está previsto até o fim do mês, seu saldo pode ficar
                  negativo.
                </p>
              ) : null}
            </Panel>

            <Panel title="Metas">
              {data.goalProgresses.length === 0 ? (
                <EmptyState
                  icon={PiggyBank}
                  title="Nenhuma meta ainda"
                  message="Crie uma meta para acompanhar quanto falta para chegar lá."
                  action={
                    <Button asChild size="sm">
                      <Link to="/metas">Criar meta</Link>
                    </Button>
                  }
                />
              ) : (
                <div className="space-y-4">
                  {data.goalProgresses.slice(0, 4).map((goal) => (
                    <div key={goal.goal.id}>
                      <div className="flex justify-between gap-2 text-sm">
                        <span className="truncate">{goal.goal.name}</span>
                        <span className="text-numeric shrink-0 text-muted-foreground">
                          {formatCurrency(goal.goal.current_amount)} /{" "}
                          {formatCurrency(goal.goal.target_amount)}
                        </span>
                      </div>
                      <Progress value={goal.progress} className="mt-1.5 h-1.5" />
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          </div>
        </TabsContent>

        <TabsContent value="patrimonio">
          {loading ? (
            <StatGridSkeleton />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label="Patrimônio total"
                value={data.netWorth.total}
                icon={Landmark}
                tone="brand"
                hint={`Investido ${formatCurrency(data.netWorth.invested)}`}
              />
              <StatCard label="Saldo disponível" value={data.available} icon={Wallet} />
              <StatCard label="Dinheiro guardado" value={data.saved} icon={PiggyBank} />
              <StatCard
                label="Fatura dos cartões"
                value={data.netWorth.cardDebt}
                icon={CreditCard}
                hint={`Parcelas futuras ${formatCurrency(data.upcomingInstallments)}`}
              />
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          "text-numeric",
          strong && "font-semibold",
          value < 0 ? "text-destructive" : undefined,
        )}
      >
        {formatCurrency(value)}
      </dd>
    </div>
  );
}
