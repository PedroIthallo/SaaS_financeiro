import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { FileDown, FileJson, FileSpreadsheet, Printer } from "lucide-react";

import { MonthPicker } from "@/components/ui-kit/month-picker";
import { PageHeader } from "@/components/ui-kit/page-header";
import { EmptyState, Panel } from "@/components/ui-kit/panel";
import { StatCard } from "@/components/ui-kit/stat-card";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useFinanceData } from "@/lib/api/use-finance-data";
import { exportCsv, exportExcel, exportJson, printReport, type Row } from "@/lib/export/exporters";
import { formatDate, monthLabel } from "@/lib/finance/dates";
import { formatCurrency, formatPercent } from "@/lib/finance/money";
import { ACCOUNT_TYPE_LABEL, INVESTMENT_TYPE_LABEL } from "@/lib/finance/types";
import { accountBalance } from "@/lib/finance/calculations";

export const Route = createFileRoute("/_authenticated/relatorios")({
  head: () => ({
    meta: [
      { title: "Relatórios — SaasFin" },
      {
        name: "description",
        content: "Relatórios financeiros com exportação em PDF, Excel, CSV e JSON.",
      },
      { property: "og:title", content: "Relatórios — SaasFin" },
      { property: "og:description", content: "Gere, imprima e exporte relatórios do período." },
    ],
  }),
  component: ReportsPage,
});

type ReportKey =
  | "resumo"
  | "despesas"
  | "receitas"
  | "categorias"
  | "contas"
  | "cartoes"
  | "investimentos"
  | "metas"
  | "orcamento";

const REPORTS: { key: ReportKey; label: string }[] = [
  { key: "resumo", label: "Resumo financeiro" },
  { key: "despesas", label: "Despesas" },
  { key: "receitas", label: "Receitas" },
  { key: "categorias", label: "Categorias" },
  { key: "contas", label: "Contas" },
  { key: "cartoes", label: "Cartões" },
  { key: "investimentos", label: "Investimentos" },
  { key: "metas", label: "Metas" },
  { key: "orcamento", label: "Orçamento" },
];

function ReportsPage() {
  const [reference, setReference] = useState(() => new Date());
  const [report, setReport] = useState<ReportKey>("resumo");
  const data = useFinanceData(reference);

  const categoryName = useMemo(() => {
    const map = new Map(data.categories.map((c) => [c.id, c.name]));
    return (id: string | null) => (id ? (map.get(id) ?? "—") : "—");
  }, [data.categories]);

  const sheets = useMemo(() => {
    const expenses: Row[] = data.monthTransactions
      .filter((t) => t.kind === "EXPENSE")
      .map((t) => ({
        Data: formatDate(t.date),
        Descrição: t.description,
        Categoria: categoryName(t.category_id),
        Natureza: t.nature === "FIXED" ? "Fixa" : "Pontual",
        Valor: Number(t.amount),
      }));
    const incomes: Row[] = data.monthTransactions
      .filter((t) => t.kind === "INCOME")
      .map((t) => ({
        Data: formatDate(t.date),
        Descrição: t.description,
        Categoria: categoryName(t.category_id),
        Valor: Number(t.amount),
      }));
    const summary: Row[] = [
      { Indicador: "Receitas", Valor: data.summary.income },
      { Indicador: "Despesas", Valor: data.summary.expense },
      { Indicador: "Despesas fixas", Valor: data.summary.fixedExpense },
      { Indicador: "Despesas pontuais", Valor: data.summary.oneTimeExpense },
      { Indicador: "Saldo", Valor: data.summary.balance },
      { Indicador: "Taxa de economia (%)", Valor: Number(data.summary.savingsRate.toFixed(2)) },
      { Indicador: "Saldo disponível", Valor: data.available },
      { Indicador: "Dinheiro guardado", Valor: data.saved },
      { Indicador: "Investimentos", Valor: data.netWorth.invested },
      { Indicador: "Patrimônio total", Valor: data.netWorth.total },
    ];
    const categories: Row[] = data.categorySpend.map((c) => ({
      Categoria: c.name,
      Total: c.total,
      "Participação (%)": Number(c.share.toFixed(2)),
    }));
    const accounts: Row[] = data.accounts.map((a) => ({
      Conta: a.name,
      Tipo: ACCOUNT_TYPE_LABEL[a.type],
      Instituição: a.institution ?? "—",
      Saldo: accountBalance(a, data.transactions),
    }));
    const cards: Row[] = data.cardUsages.map((u) => ({
      Cartão: u.card.name,
      Limite: Number(u.card.credit_limit),
      Fatura: u.invoice,
      Utilizado: u.used,
      Disponível: u.available,
    }));
    const investments: Row[] = data.investments.map((i) => ({
      Ativo: i.name,
      Tipo: INVESTMENT_TYPE_LABEL[i.type],
      Quantidade: Number(i.quantity),
      "Preço médio": Number(i.avg_price),
      "Preço atual": Number(i.current_price),
      Posição: Number(i.quantity) * Number(i.current_price || i.avg_price),
    }));
    const goals: Row[] = data.goalProgresses.map((g) => ({
      Meta: g.goal.name,
      Alvo: Number(g.goal.target_amount),
      Acumulado: Number(g.goal.current_amount),
      "Progresso (%)": Number(g.progress.toFixed(2)),
    }));
    const budgets: Row[] = data.budgetStatuses.map((b) => ({
      Categoria: b.categoryName,
      Limite: b.limit,
      Gasto: b.spent,
      Restante: b.remaining,
      "Consumo (%)": Number(b.usageRate.toFixed(2)),
    }));

    return {
      resumo: summary,
      despesas: expenses,
      receitas: incomes,
      categorias: categories,
      contas: accounts,
      cartoes: cards,
      investimentos: investments,
      metas: goals,
      orcamento: budgets,
    } satisfies Record<ReportKey, Row[]>;
  }, [data, categoryName]);

  const currentRows = sheets[report];
  const filename = `saasfin-${report}-${data.period.from.slice(0, 7)}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Relatórios"
        description="Escolha o relatório, filtre o período e exporte nos formatos disponíveis."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <MonthPicker value={reference} onChange={setReference} />
            <Select value={report} onValueChange={(v) => setReport(v as ReportKey)}>
              <SelectTrigger className="w-52">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REPORTS.map((r) => (
                  <SelectItem key={r.key} value={r.key}>
                    {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={() => exportCsv(currentRows, filename)}>
              <FileDown aria-hidden /> CSV
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                exportExcel(
                  REPORTS.map((r) => ({ name: r.label.slice(0, 28), rows: sheets[r.key] })),
                  `saasfin-relatorios-${data.period.from.slice(0, 7)}`,
                )
              }
            >
              <FileSpreadsheet aria-hidden /> Excel
            </Button>
            <Button
              variant="outline"
              onClick={() => exportJson({ periodo: data.period, relatorios: sheets }, filename)}
            >
              <FileJson aria-hidden /> JSON
            </Button>
            <Button onClick={printReport}>
              <Printer aria-hidden /> Imprimir / PDF
            </Button>
          </div>
        }
      />

      <div className="hidden print:block">
        <h2 className="text-lg font-semibold">
          SaasFin — {REPORTS.find((r) => r.key === report)?.label}
        </h2>
        <p className="text-sm capitalize">{monthLabel(reference)}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          loading={data.loading}
          label="Receitas"
          value={data.summary.income}
          tone="positive"
        />
        <StatCard
          loading={data.loading}
          label="Despesas"
          value={data.summary.expense}
          tone="negative"
        />
        <StatCard loading={data.loading} label="Saldo" value={data.summary.balance} />
        <StatCard
          loading={data.loading}
          label="Taxa de economia"
          value={formatPercent(data.summary.savingsRate)}
        />
      </div>

      <Panel
        title={REPORTS.find((r) => r.key === report)?.label ?? "Relatório"}
        description={`Período: ${formatDate(data.period.from)} a ${formatDate(data.period.to)}`}
      >
        {currentRows.length === 0 ? (
          <EmptyState message="Sem dados para este relatório no período." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground uppercase">
                <tr>
                  {Object.keys(currentRows[0]!).map((header) => (
                    <th key={header} className="py-2 pr-4">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {currentRows.map((row, index) => (
                  <tr key={index}>
                    {Object.entries(row).map(([key, value]) => (
                      <td key={key} className="py-2 pr-4">
                        {typeof value === "number" &&
                        !key.includes("%") &&
                        !key.includes("Quantidade")
                          ? formatCurrency(value)
                          : String(value ?? "—")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-4 text-xs text-muted-foreground">
          Gerado em {formatDate(new Date())} · SaasFin
        </p>
      </Panel>
    </div>
  );
}
