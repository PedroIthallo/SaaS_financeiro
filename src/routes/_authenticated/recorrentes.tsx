import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Pause, Pencil, Play, Plus, RefreshCw, Trash2, Repeat } from "lucide-react";

import { ConfirmDialog } from "@/components/ui-kit/confirm-dialog";
import { Field, FormDialog } from "@/components/ui-kit/form-dialog";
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
import { useDeleteRow, useGenerateRecurring, useUpsertRow } from "@/lib/api/mutations";
import { useFinanceData } from "@/lib/api/use-finance-data";
import { isoDate } from "@/lib/finance/dates";
import { formatCurrency, parseAmountInput } from "@/lib/finance/money";
import {
  FREQ_LABEL,
  type RecurrenceFreq,
  type RecurringRule,
  type TxKind,
} from "@/lib/finance/types";

export const Route = createFileRoute("/_authenticated/recorrentes")({
  head: () => ({
    meta: [
      { title: "Recorrentes — SaasFin" },
      { name: "description", content: "Assinaturas e contas fixas com geração automática." },
      { property: "og:title", content: "Recorrentes — SaasFin" },
      { property: "og:description", content: "Configure despesas e receitas recorrentes." },
    ],
  }),
  component: RecurringPage,
});

const NONE = "__none";

function RecurringPage() {
  const data = useFinanceData(new Date());
  const upsert = useUpsertRow("recurring_rules", [qk.recurring]);
  const remove = useDeleteRow("recurring_rules", [qk.recurring, qk.transactions]);
  const generate = useGenerateRecurring();

  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [kind, setKind] = useState<TxKind>("EXPENSE");
  const [amount, setAmount] = useState("");
  const [frequency, setFrequency] = useState<RecurrenceFreq>("MONTHLY");
  const [dayOfMonth, setDayOfMonth] = useState("10");
  const [startDate, setStartDate] = useState(() => isoDate(new Date()));
  const [categoryId, setCategoryId] = useState(NONE);
  const [accountId, setAccountId] = useState(NONE);

  function reset() {
    setEditingId(null);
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
        title="Despesas recorrentes"
        description="Cadastre uma vez e gere as ocorrências futuras quando quiser."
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
                await upsert.mutateAsync({
                  ...(editingId ? { id: editingId } : {}),
                  description: description.trim(),
                  kind,
                  amount: value,
                  frequency,
                  day_of_month: frequency === "WEEKLY" ? null : Number(dayOfMonth) || 1,
                  start_date: startDate,
                  category_id: categoryId === NONE ? null : categoryId,
                  account_id: accountId === NONE ? null : accountId,
                });
                reset();
                return true;
              }}
            >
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
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </FormDialog>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard
          loading={data.loading}
          label="Compromisso mensal recorrente"
          value={data.recurringMonthly}
          tone="negative"
        />
        <StatCard
          loading={data.loading}
          label="Regras ativas"
          value={`${data.recurringRules.filter((r) => !r.paused).length}`}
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
                  <p className="font-medium">
                    {rule.description}{" "}
                    {rule.paused ? <Badge variant="secondary">Pausada</Badge> : null}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {FREQ_LABEL[rule.frequency]}
                    {rule.day_of_month ? ` · todo dia ${rule.day_of_month}` : ""} ·{" "}
                    {rule.kind === "INCOME" ? "Receita" : "Despesa"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-numeric font-semibold">{formatCurrency(rule.amount)}</span>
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
