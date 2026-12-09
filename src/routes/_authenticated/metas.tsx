import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { CalendarClock, CheckCircle2, Pencil, PiggyBank, Plus, Trash2, Target } from "lucide-react";

import { ConfirmDialog } from "@/components/ui-kit/confirm-dialog";
import { Field, FormDialog } from "@/components/ui-kit/form-dialog";
import { PersonBadge, PersonField } from "@/components/family/person-field";
import { PageHeader } from "@/components/ui-kit/page-header";
import { EmptyState, Panel } from "@/components/ui-kit/panel";
import { ListSkeleton } from "@/components/ui-kit/skeletons";
import { StatCard } from "@/components/ui-kit/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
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
import { formatDate, isoDate } from "@/lib/finance/dates";
import { planGoal } from "@/lib/finance/goals";
import { formatCurrency, formatPercent, parseAmountInput, sumMoney } from "@/lib/finance/money";
import { GOAL_STATUS_LABEL, type Goal, type GoalStatus } from "@/lib/finance/types";

export const Route = createFileRoute("/_authenticated/metas")({
  head: () => ({
    meta: [
      { title: "Metas — SaasFin" },
      { name: "description", content: "Reserva de emergência, viagens e objetivos financeiros." },
      { property: "og:title", content: "Metas — SaasFin" },
      { property: "og:description", content: "Acompanhe o progresso das suas metas." },
    ],
  }),
  component: GoalsPage,
});

function GoalsPage() {
  const data = useFinanceData(new Date());
  const upsert = useUpsertRow("goals", [qk.goals]);
  const remove = useDeleteRow("goals", [qk.goals]);

  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [personId, setPersonId] = useState("");
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [current, setCurrent] = useState("0");
  const [deadline, setDeadline] = useState("");
  const [status, setStatus] = useState<GoalStatus>("ACTIVE");
  const [description, setDescription] = useState("");

  const totalTarget = sumMoney(data.goals.map((g) => g.target_amount as unknown as number));
  const totalCurrent = sumMoney(data.goals.map((g) => g.current_amount as unknown as number));

  const todayIso = isoDate(new Date());
  const plans = data.goalProgresses.map(({ goal, progress, missing }) => ({
    goal,
    progress,
    missing,
    plan:
      goal.status === "ACTIVE"
        ? planGoal(
            Number(goal.target_amount),
            Number(goal.current_amount),
            goal.deadline ?? null,
            todayIso,
          )
        : null,
  }));
  const monthlyNeeded = sumMoney(
    plans.map((row) => (row.plan?.kind === "plan" ? row.plan.perMonth : 0)),
  );
  const monthlyBalance = data.summary.balance;
  const monthsLabel = (months: number) =>
    months < 1.5 ? "cerca de 1 mês" : `cerca de ${Math.round(months)} meses`;

  function reset() {
    setEditingId(null);
    setPersonId("");
    setName("");
    setTarget("");
    setCurrent("0");
    setDeadline("");
    setStatus("ACTIVE");
    setDescription("");
  }

  function openNew() {
    reset();
    setOpen(true);
  }

  function openEdit(goal: Goal) {
    setEditingId(goal.id);
    setPersonId(goal.person_id ?? "");
    setName(goal.name);
    setTarget(String(goal.target_amount ?? ""));
    setCurrent(String(goal.current_amount ?? 0));
    setDeadline(goal.deadline ?? "");
    setStatus(goal.status);
    setDescription(goal.description ?? "");
    setOpen(true);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Metas"
        description="Defina objetivos e acompanhe quanto falta para alcançá-los."
        actions={
          <>
            <Button onClick={openNew}>
              <Plus aria-hidden /> Nova meta
            </Button>
            <FormDialog
              open={open}
              onOpenChange={(value) => {
                setOpen(value);
                if (!value) reset();
              }}
              title={editingId ? "Editar meta" : "Nova meta"}
              submitLabel={editingId ? "Salvar alterações" : "Salvar"}
              onSubmit={async () => {
                const targetValue = parseAmountInput(target);
                if (!name.trim() || targetValue <= 0) return false;
                await upsert.mutateAsync({
                  ...(editingId ? { id: editingId } : {}),
                  person_id: personId || null,
                  name: name.trim(),
                  target_amount: targetValue,
                  current_amount: parseAmountInput(current),
                  deadline: deadline || null,
                  status,
                  description: description.trim() || null,
                });
                reset();
                return true;
              }}
            >
              <PersonField value={personId} onChange={setPersonId} />
              <Field label="Nome">
                <Input value={name} onChange={(e) => setName(e.target.value)} required />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Valor alvo">
                  <Input
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                    inputMode="decimal"
                    required
                  />
                </Field>
                <Field label="Já acumulado">
                  <Input
                    value={current}
                    onChange={(e) => setCurrent(e.target.value)}
                    inputMode="decimal"
                  />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Prazo">
                  <Input
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                  />
                </Field>
                <Field label="Situação">
                  <Select value={status} onValueChange={(v) => setStatus(v as GoalStatus)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(GOAL_STATUS_LABEL).map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>
              <Field label="Descrição">
                <Textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                />
              </Field>
            </FormDialog>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard loading={data.loading} label="Total das metas" value={totalTarget} />
        <StatCard loading={data.loading} label="Acumulado" value={totalCurrent} tone="positive" />
        <StatCard
          loading={data.loading}
          label="Falta"
          value={Math.max(totalTarget - totalCurrent, 0)}
          tone="negative"
        />
        <StatCard
          loading={data.loading}
          label="Guardar por mês"
          value={monthlyNeeded}
          icon={PiggyBank}
          tone="brand"
          hint={
            monthlyNeeded > 0 && monthlyBalance > 0
              ? `Equivale a ${formatPercent((monthlyNeeded / monthlyBalance) * 100, 0)} da sua sobra deste mês`
              : "Para cumprir todas as metas ativas com prazo"
          }
        />
      </div>

      <Panel title="Minhas metas">
        {data.loading ? (
          <ListSkeleton />
        ) : data.goalProgresses.length === 0 ? (
          <EmptyState
            icon={Target}
            title="Nenhuma meta ainda"
            message="Nenhuma meta cadastrada."
            actionLabel="Nova meta"
            onAction={openNew}
          />
        ) : (
          <ul className="space-y-5">
            {plans.map(({ goal, progress, missing, plan }) => (
              <li key={goal.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-medium">
                      {goal.name} <PersonBadge id={goal.person_id} />{" "}
                      <Badge variant={goal.status === "DONE" ? "default" : "secondary"}>
                        {GOAL_STATUS_LABEL[goal.status]}
                      </Badge>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {goal.deadline ? `Prazo ${formatDate(goal.deadline)} · ` : ""}
                      Faltam {formatCurrency(missing)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-numeric text-sm">
                      {formatCurrency(goal.current_amount)} / {formatCurrency(goal.target_amount)}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Editar ${goal.name}`}
                      onClick={() => openEdit(goal)}
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <ConfirmDialog
                      title="Excluir este registro?"
                      description="Essa ação não pode ser desfeita."
                      onConfirm={() => remove.mutate(goal.id)}
                      trigger={
                        <Button variant="ghost" size="icon" aria-label={`Excluir ${goal.name}`}>
                          <Trash2 className="size-4" />
                        </Button>
                      }
                    />
                  </div>
                </div>
                <Progress value={progress} className="mt-2 h-2" />
                <p className="mt-1 text-xs text-muted-foreground">{formatPercent(progress)}</p>

                {plan?.kind === "plan" ? (
                  <div className="mt-3 rounded-lg border border-border bg-muted/40 p-3">
                    <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                      <CalendarClock className="size-3.5" aria-hidden />
                      Para chegar lá até {formatDate(goal.deadline)} ({monthsLabel(plan.months)})
                    </p>
                    <dl className="mt-2 grid grid-cols-3 gap-3 text-sm">
                      <div>
                        <dt className="text-xs text-muted-foreground">Por mês</dt>
                        <dd className="text-numeric font-semibold">
                          {formatCurrency(plan.perMonth)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Por semana</dt>
                        <dd className="text-numeric font-medium">{formatCurrency(plan.perWeek)}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Por dia</dt>
                        <dd className="text-numeric font-medium">{formatCurrency(plan.perDay)}</dd>
                      </div>
                    </dl>
                    {monthlyBalance > 0 ? (
                      <p className="mt-2 text-xs text-muted-foreground">
                        {plan.perMonth <= monthlyBalance
                          ? `Cabe na sua sobra deste mês (${formatCurrency(monthlyBalance)}).`
                          : `Maior que a sua sobra deste mês (${formatCurrency(monthlyBalance)}): considere ampliar o prazo ou o aporte.`}
                      </p>
                    ) : null}
                  </div>
                ) : plan?.kind === "no-deadline" ? (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Defina um prazo para ver quanto guardar por mês.
                  </p>
                ) : plan?.kind === "overdue" ? (
                  <p className="mt-2 text-xs text-destructive">
                    Prazo vencido há {plan.daysLate} dia(s). Faltam {formatCurrency(plan.missing)}:
                    edite a meta para definir um novo prazo.
                  </p>
                ) : plan?.kind === "reached" ? (
                  <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-success">
                    <CheckCircle2 className="size-3.5" aria-hidden /> Meta atingida
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
