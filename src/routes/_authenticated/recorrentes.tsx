import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Lightbulb,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  Scale,
  Trash2,
} from "lucide-react";

import { ConfirmDialog } from "@/components/ui-kit/confirm-dialog";
import { Field, FormDialog } from "@/components/ui-kit/form-dialog";
import { PersonBadge, PersonField } from "@/components/family/person-field";
import { PageHeader } from "@/components/ui-kit/page-header";
import { EmptyState, Panel } from "@/components/ui-kit/panel";
import { ListSkeleton } from "@/components/ui-kit/skeletons";
import { StatCard } from "@/components/ui-kit/stat-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { qk } from "@/lib/api/queries";
import {
  syncRuleTransactions,
  useDeleteRow,
  useGenerateRecurring,
  useUpsertRow,
} from "@/lib/api/mutations";
import { useFinanceData } from "@/lib/api/use-finance-data";
import { accountLabel } from "@/lib/finance/accounts";
import { formatDate, isoDate } from "@/lib/finance/dates";
import { formatCurrency, parseAmountInput } from "@/lib/finance/money";
import { monthlyEquivalent } from "@/lib/finance/recurrence";
import {
  FREQ_LABEL,
  type RecurrenceFreq,
  type RecurringRule,
  type TxKind,
} from "@/lib/finance/types";

export const Route = createFileRoute("/_authenticated/recorrentes")({
  head: () => ({
    meta: [
      { title: "Recorrências — SaasFin" },
      {
        name: "description",
        content: "Receitas e despesas fixas que entram sozinhas nos seus lançamentos.",
      },
      { property: "og:title", content: "Recorrências — SaasFin" },
      { property: "og:description", content: "Configure receitas e despesas recorrentes." },
    ],
  }),
  component: RecurringPage,
});

const NONE = "__none";
const LOOKS_LIKE_INCOME =
  /sal[aá]rio|\bvale\b|renda|receita|13[ºo]|b[ôo]nus|comiss|freelanc|rendimento|dividendo|aposentadoria|pens[aã]o/i;

function RecurringPage() {
  const data = useFinanceData(new Date());
  const upsert = useUpsertRow("recurring_rules", [qk.recurring, qk.transactions]);
  const remove = useDeleteRow("recurring_rules", [qk.recurring, qk.transactions]);
  const generate = useGenerateRecurring();

  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [personId, setPersonId] = useState("");
  const [description, setDescription] = useState("");
  const [kind, setKind] = useState<TxKind>("EXPENSE");
  const [amount, setAmount] = useState("");
  const [frequency, setFrequency] = useState<RecurrenceFreq>("MONTHLY");
  const [dayOfMonth, setDayOfMonth] = useState("10");
  const [startDate, setStartDate] = useState(() => isoDate(new Date()));
  const [categoryId, setCategoryId] = useState(NONE);
  const [accountId, setAccountId] = useState(NONE);

  async function changeKind(rule: RecurringRule, nextKind: TxKind) {
    await upsert.mutateAsync({ id: rule.id, kind: nextKind });
    await syncRuleTransactions({
      id: rule.id,
      description: rule.description,
      kind: nextKind,
      amount: Number(rule.amount),
      category_id: rule.category_id,
      account_id: rule.account_id,
    });
  }

  function reset() {
    setEditingId(null);
    setPersonId("");
    setDescription("");
    setKind("EXPENSE");
    setAmount("");
    setFrequency("MONTHLY");
    setDayOfMonth("10");
    setStartDate(isoDate(new Date()));
    setCategoryId(NONE);
    setAccountId(NONE);
  }

  function openNew() {
    reset();
    setOpen(true);
  }

  function openEdit(rule: RecurringRule) {
    setEditingId(rule.id);
    setPersonId(rule.person_id ?? "");
    setDescription(rule.description);
    setKind(rule.kind);
    setAmount(String(rule.amount ?? ""));
    setFrequency(rule.frequency);
    setDayOfMonth(String(rule.day_of_month ?? 10));
    setStartDate(rule.start_date);
    setCategoryId(rule.category_id ?? NONE);
    setAccountId(rule.account_id ?? NONE);
    setOpen(true);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Recorrências"
        description="Receitas e despesas fixas: cadastre uma vez e elas entram sozinhas nos seus lançamentos, no saldo e nos relatórios."
        actions={
          <>
            <Button onClick={openNew}>
              <Plus aria-hidden /> Nova recorrência
            </Button>
            <FormDialog
              open={open}
              onOpenChange={(value) => {
                setOpen(value);
                if (!value) reset();
              }}
              title={editingId ? "Editar recorrência" : "Nova recorrência"}
              submitLabel={editingId ? "Salvar alterações" : "Salvar"}
              onSubmit={async () => {
                const value = parseAmountInput(amount);
                if (!description.trim() || value <= 0) return false;
                const values = {
                  person_id: personId || null,
                  description: description.trim(),
                  kind,
                  amount: value,
                  frequency,
                  day_of_month: frequency === "WEEKLY" ? null : Number(dayOfMonth) || 1,
                  start_date: startDate,
                  category_id: categoryId === NONE ? null : categoryId,
                  account_id: accountId === NONE ? null : accountId,
                };
                await upsert.mutateAsync({ ...(editingId ? { id: editingId } : {}), ...values });
                if (editingId) await syncRuleTransactions({ id: editingId, ...values });
                reset();
                return true;
              }}
            >
              <PersonField value={personId} onChange={setPersonId} />
              <Field label="Descrição">
                <Input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Tipo">
                  <Select value={kind} onValueChange={(v) => setKind(v as TxKind)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="EXPENSE">Despesa</SelectItem>
                      <SelectItem value="INCOME">Receita</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Valor">
                  <Input
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    inputMode="decimal"
                    required
                  />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Frequência">
                  <Select
                    value={frequency}
                    onValueChange={(v) => setFrequency(v as RecurrenceFreq)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(FREQ_LABEL).map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Dia do mês">
                  <Input
                    type="number"
                    min={1}
                    max={28}
                    value={dayOfMonth}
                    onChange={(e) => setDayOfMonth(e.target.value)}
                    disabled={frequency === "WEEKLY"}
                  />
                </Field>
              </div>
              <Field label="Início">
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </Field>
              <Field label="Categoria">
                <Select value={categoryId} onValueChange={setCategoryId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Sem categoria" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Sem categoria</SelectItem>
                    {data.categories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Conta">
                <Select value={accountId} onValueChange={setAccountId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Nenhuma" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Nenhuma</SelectItem>
                    {data.accounts.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {accountLabel(a, data.accounts)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </FormDialog>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          loading={data.loading}
          label="Receitas recorrentes / mês"
          value={data.recurringIncomeMonthly}
          icon={ArrowDownLeft}
          tone="positive"
        />
        <StatCard
          loading={data.loading}
          label="Despesas recorrentes / mês"
          value={data.recurringMonthly}
          icon={ArrowUpRight}
          tone="negative"
        />
        <StatCard
          loading={data.loading}
          label="Saldo recorrente / mês"
          value={data.recurringIncomeMonthly - data.recurringMonthly}
          icon={Scale}
          tone={data.recurringIncomeMonthly - data.recurringMonthly >= 0 ? "positive" : "negative"}
          hint="Receitas fixas menos despesas fixas"
        />
        <StatCard
          loading={data.loading}
          label="Regras ativas"
          value={`${data.recurringRules.filter((r) => !r.paused).length}`}
          hint="Geradas automaticamente até o fim do mês"
        />
      </div>

      <Panel title="Regras">
        {data.loading ? (
          <ListSkeleton />
        ) : data.recurringRules.length === 0 ? (
          <EmptyState
            icon={Repeat}
            title="Nenhuma recorrência"
            message="Nenhuma recorrência cadastrada."
            actionLabel="Nova recorrência"
            onAction={openNew}
          />
        ) : (
          <ul className="divide-y divide-border">
            {data.recurringRules.map((rule) => (
              <li key={rule.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    {rule.description}
                    <PersonBadge id={rule.person_id} />
                    <Badge variant={rule.kind === "INCOME" ? "success" : "danger"}>
                      {rule.kind === "INCOME" ? "Receita" : "Despesa"}
                    </Badge>
                    {rule.paused ? <Badge variant="secondary">Pausada</Badge> : null}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {FREQ_LABEL[rule.frequency]}
                    {rule.day_of_month ? ` · todo dia ${rule.day_of_month}` : ""} · desde{" "}
                    {formatDate(rule.start_date)}
                    {rule.frequency !== "MONTHLY"
                      ? ` · equivale a ${formatCurrency(monthlyEquivalent(rule))}/mês`
                      : ""}
                  </p>
                  {rule.kind === "EXPENSE" && LOOKS_LIKE_INCOME.test(rule.description) ? (
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-warning-soft-foreground">
                      <Lightbulb className="size-3.5" aria-hidden />
                      Parece uma receita, mas está como despesa.
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7"
                        onClick={() => void changeKind(rule, "INCOME")}
                      >
                        Mudar para receita
                      </Button>
                    </p>
                  ) : null}
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-numeric font-semibold ${
                      rule.kind === "INCOME" ? "text-success" : "text-destructive"
                    }`}
                  >
                    {rule.kind === "INCOME" ? "+" : "−"}
                    {formatCurrency(rule.amount)}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => generate.mutate({ ruleId: rule.id, months: 12 })}
                    disabled={rule.paused}
                  >
                    <RefreshCw aria-hidden /> Gerar 12 meses
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={rule.paused ? "Retomar" : "Pausar"}
                    onClick={() => upsert.mutate({ id: rule.id, paused: !rule.paused })}
                  >
                    {rule.paused ? <Play className="size-4" /> : <Pause className="size-4" />}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Editar ${rule.description}`}
                    onClick={() => openEdit(rule)}
                  >
                    <Pencil className="size-4" />
                  </Button>
                  <ConfirmDialog
                    title="Excluir este registro?"
                    description="Essa ação não pode ser desfeita."
                    onConfirm={() => remove.mutate(rule.id)}
                    trigger={
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Excluir ${rule.description}`}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    }
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
