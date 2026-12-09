import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { LineChart, Pencil, Plus, Trash2, PiggyBank } from "lucide-react";
import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

import { ConfirmDialog } from "@/components/ui-kit/confirm-dialog";
import { Field, FormDialog } from "@/components/ui-kit/form-dialog";
import { PersonBadge, PersonField } from "@/components/family/person-field";
import { PageHeader } from "@/components/ui-kit/page-header";
import { EmptyState, Panel } from "@/components/ui-kit/panel";
import { ListSkeleton } from "@/components/ui-kit/skeletons";
import { StatCard } from "@/components/ui-kit/stat-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { qk } from "@/lib/api/queries";
import { useDeleteRow, useUpsertRow } from "@/lib/api/mutations";
import { useFinanceData } from "@/lib/api/use-finance-data";
import { isoDate } from "@/lib/finance/dates";
import { formatCurrency, formatPercent, parseAmountInput, roundMoney } from "@/lib/finance/money";
import { INVESTMENT_TYPE_LABEL, type Investment, type InvestmentType } from "@/lib/finance/types";

export const Route = createFileRoute("/_authenticated/investimentos")({
  head: () => ({
    meta: [
      { title: "Investimentos — SaasFin" },
      { name: "description", content: "Carteira, rendimento e distribuição por classe de ativo." },
      { property: "og:title", content: "Investimentos — SaasFin" },
      { property: "og:description", content: "Acompanhe patrimônio investido e rentabilidade." },
    ],
  }),
  component: InvestmentsPage,
});

const COLORS = [
  "var(--color-chart-1)",
  "var(--color-chart-2)",
  "var(--color-chart-3)",
  "var(--color-chart-4)",
  "var(--color-chart-5)",
];

function InvestmentsPage() {
  const data = useFinanceData(new Date());
  const upsert = useUpsertRow("investments", [qk.investments]);
  const remove = useDeleteRow("investments", [qk.investments]);

  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [personId, setPersonId] = useState("");
  const [name, setName] = useState("");
  const [institution, setInstitution] = useState("");
  const [type, setType] = useState<InvestmentType>("RENDA_FIXA");
  const [quantity, setQuantity] = useState("1");
  const [avgPrice, setAvgPrice] = useState("");
  const [currentPrice, setCurrentPrice] = useState("");
  const [purchaseDate, setPurchaseDate] = useState(() => isoDate(new Date()));

  const metrics = data.investmentMetrics;
  const byType = Object.entries(
    data.investments.reduce<Record<string, number>>((acc, inv) => {
      const label = INVESTMENT_TYPE_LABEL[inv.type];
      const value = roundMoney(Number(inv.quantity) * Number(inv.current_price || inv.avg_price));
      acc[label] = roundMoney((acc[label] ?? 0) + value);
      return acc;
    }, {}),
  ).map(([label, value]) => ({ name: label, value }));

  function reset() {
    setEditingId(null);
    setPersonId("");
    setName("");
    setInstitution("");
    setType("RENDA_FIXA");
    setQuantity("1");
    setAvgPrice("");
    setCurrentPrice("");
    setPurchaseDate(isoDate(new Date()));
  }

  function openNew() {
    reset();
    setOpen(true);
  }

  function openEdit(inv: Investment) {
    setEditingId(inv.id);
    setPersonId(inv.person_id ?? "");
    setName(inv.name);
    setInstitution(inv.institution ?? "");
    setType(inv.type);
    setQuantity(String(inv.quantity ?? 1));
    setAvgPrice(String(inv.avg_price ?? ""));
    setCurrentPrice(String(inv.current_price ?? ""));
    setPurchaseDate(inv.purchase_date);
    setOpen(true);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Investimentos"
        description="Posição consolidada da carteira e rentabilidade."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/cotacoes">
                <LineChart aria-hidden /> Cotações ao vivo
              </Link>
            </Button>
            <Button onClick={openNew}>
              <Plus aria-hidden /> Novo ativo
            </Button>
            <FormDialog
              open={open}
              onOpenChange={(value) => {
                setOpen(value);
                if (!value) reset();
              }}
              title={editingId ? "Editar investimento" : "Novo investimento"}
              submitLabel={editingId ? "Salvar alterações" : "Salvar"}
              onSubmit={async () => {
                if (!name.trim()) return false;
                const avg = parseAmountInput(avgPrice);
                await upsert.mutateAsync({
                  ...(editingId ? { id: editingId } : {}),
                  person_id: personId || null,
                  name: name.trim(),
                  institution: institution.trim() || null,
                  type,
                  quantity: Number(quantity.replace(",", ".")) || 1,
                  avg_price: avg,
                  current_price: parseAmountInput(currentPrice) || avg,
                  purchase_date: purchaseDate,
                });
                reset();
                return true;
              }}
            >
              <PersonField value={personId} onChange={setPersonId} />
              <Field label="Ativo">
                <Input value={name} onChange={(e) => setName(e.target.value)} required />
              </Field>
              <Field label="Instituição">
                <Input value={institution} onChange={(e) => setInstitution(e.target.value)} />
              </Field>
              <Field label="Tipo">
                <Select value={type} onValueChange={(v) => setType(v as InvestmentType)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(INVESTMENT_TYPE_LABEL).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <div className="grid grid-cols-3 gap-3">
                <Field label="Quantidade">
                  <Input
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    inputMode="decimal"
                  />
                </Field>
                <Field label="Preço médio">
                  <Input
                    value={avgPrice}
                    onChange={(e) => setAvgPrice(e.target.value)}
                    inputMode="decimal"
                  />
                </Field>
                <Field label="Preço atual">
                  <Input
                    value={currentPrice}
                    onChange={(e) => setCurrentPrice(e.target.value)}
                    inputMode="decimal"
                  />
                </Field>
              </div>
              <Field label="Data da compra">
                <Input
                  type="date"
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                />
              </Field>
            </FormDialog>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard loading={data.loading} label="Valor investido" value={metrics.invested} />
        <StatCard
          loading={data.loading}
          label="Patrimônio investido"
          value={metrics.currentValue}
          tone="brand"
        />
        <StatCard
          label="Rendimento"
          value={metrics.profit}
          tone={metrics.profit >= 0 ? "positive" : "negative"}
        />
        <StatCard
          loading={data.loading}
          label="Rentabilidade"
          value={formatPercent(metrics.profitRate)}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Distribuição da carteira">
          {byType.length === 0 ? (
            <EmptyState message="Cadastre ativos para ver a distribuição." />
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie data={byType} dataKey="value" nameKey="name" innerRadius={60} outerRadius={95}>
                  {byType.map((entry, index) => (
                    <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(value: number) => formatCurrency(value)} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </Panel>

        <Panel title="Meus ativos">
          {data.loading ? (
            <ListSkeleton />
          ) : data.investments.length === 0 ? (
            <EmptyState message="Nenhum investimento cadastrado." />
          ) : (
            <ul className="divide-y divide-border">
              {data.investments.map((inv) => {
                const invested = roundMoney(Number(inv.quantity) * Number(inv.avg_price));
                const current = roundMoney(
                  Number(inv.quantity) * Number(inv.current_price || inv.avg_price),
                );
                const profit = roundMoney(current - invested);
                return (
                  <li key={inv.id} className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <p className="flex flex-wrap items-center gap-2 font-medium">
                        {inv.name}
                        <PersonBadge id={inv.person_id} />
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {INVESTMENT_TYPE_LABEL[inv.type]}
                        {inv.institution ? ` · ${inv.institution}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 text-right">
                      <div>
                        <p className="text-numeric font-semibold">{formatCurrency(current)}</p>
                        <p
                          className={
                            profit >= 0 ? "text-xs text-success" : "text-xs text-destructive"
                          }
                        >
                          {formatCurrency(profit)}
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Editar ${inv.name}`}
                        onClick={() => openEdit(inv)}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <ConfirmDialog
                        title="Excluir este registro?"
                        description="Essa ação não pode ser desfeita."
                        onConfirm={() => remove.mutate(inv.id)}
                        trigger={
                          <Button variant="ghost" size="icon" aria-label={`Excluir ${inv.name}`}>
                            <Trash2 className="size-4" />
                          </Button>
                        }
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
