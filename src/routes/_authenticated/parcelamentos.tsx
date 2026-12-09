import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { CalendarClock, CheckCircle2, Layers, Pencil, Plus, Trash2, Wallet } from "lucide-react";

import { ConfirmDialog } from "@/components/ui-kit/confirm-dialog";
import { CurrencyInput } from "@/components/ui-kit/currency-input";
import { Field, FormDialog } from "@/components/ui-kit/form-dialog";
import { PersonBadge, PersonField } from "@/components/family/person-field";
import { PageHeader } from "@/components/ui-kit/page-header";
import { EmptyState, Panel } from "@/components/ui-kit/panel";
import { ListSkeleton } from "@/components/ui-kit/skeletons";
import { StatCard } from "@/components/ui-kit/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useCreateInstallmentPlan,
  useDeleteRow,
  useUpdateInstallmentPlan,
  useUpsertRow,
} from "@/lib/api/mutations";
import { qk, useInstallmentPlans } from "@/lib/api/queries";
import { useFinanceData } from "@/lib/api/use-finance-data";
import { formatDate, isoDate } from "@/lib/finance/dates";
import {
  analyzeInstallments,
  isInstallmentSettled,
  summarizePlan,
} from "@/lib/finance/installments";
import { formatCurrency, formatPercent, parseAmountInput, toCents } from "@/lib/finance/money";
import type { InstallmentPlan } from "@/lib/finance/types";

export const Route = createFileRoute("/_authenticated/parcelamentos")({
  head: () => ({
    meta: [
      { title: "Parcelamentos — SaasFin" },
      { name: "description", content: "Compras parceladas e compromissos futuros." },
      { property: "og:title", content: "Parcelamentos — SaasFin" },
      { property: "og:description", content: "Acompanhe cada parcela e o total comprometido." },
    ],
  }),
  component: InstallmentsPage,
});

const NONE = "__none";

function InstallmentsPage() {
  const data = useFinanceData(new Date());
  const plans = useInstallmentPlans();
  const create = useCreateInstallmentPlan();
  const updatePlan = useUpdateInstallmentPlan();
  const removePlan = useDeleteRow("installment_plans", [qk.plans, qk.transactions]);

  const setPaid = useUpsertRow("transactions", [qk.transactions]);
  const [detailPlanId, setDetailPlanId] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [total, setTotal] = useState("");
  const [installment, setInstallment] = useState("");
  const [count, setCount] = useState("12");
  const [firstDue, setFirstDue] = useState(() => isoDate(new Date()));
  const [categoryId, setCategoryId] = useState(NONE);
  const [cardId, setCardId] = useState(NONE);

  const [editOpen, setEditOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [personId, setPersonId] = useState("");
  const [editPersonId, setEditPersonId] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editCategoryId, setEditCategoryId] = useState(NONE);
  const [editCardId, setEditCardId] = useState(NONE);
  const [editInstallment, setEditInstallment] = useState("");
  const [editCount, setEditCount] = useState("");
  const [editPaid, setEditPaid] = useState(0);

  function openEdit(plan: InstallmentPlan) {
    const planTx = data.transactions.filter((t) => t.installment_plan_id === plan.id);
    const today = isoDate(new Date());
    const reference = planTx.find((t) => !isInstallmentSettled(t, today)) ?? planTx[0];
    const value = reference
      ? Number(reference.amount)
      : plan.total_amount / plan.installments_count;
    setEditInstallment(String(Math.round(value * 100) / 100).replace(".", ","));
    setEditCount(String(plan.installments_count));
    setEditPaid(planTx.filter((t) => isInstallmentSettled(t, today)).length);
    setEditingId(plan.id);
    setEditPersonId(plan.person_id ?? "");
    setEditDescription(plan.description);
    setEditCategoryId(plan.category_id ?? NONE);
    setEditCardId(plan.card_id ?? NONE);
    setEditOpen(true);
  }

  const analysis = analyzeInstallments({
    installment: parseAmountInput(installment),
    total: parseAmountInput(total),
    count: Number(count),
  });
  const todayIso = isoDate(new Date());
  const summaries = (plans.data ?? [])
    .map((plan) => ({
      plan,
      info: summarizePlan(
        data.transactions.filter((t) => t.installment_plan_id === plan.id),
        Number(plan.total_amount),
        plan.installments_count,
        todayIso,
      ),
    }))
    .sort(
      (a, b) =>
        Number(a.info.done) - Number(b.info.done) ||
        (a.info.next?.date ?? "9999").localeCompare(b.info.next?.date ?? "9999"),
    );
  const active = summaries.filter((row) => !row.info.done);
  const totalPaid = summaries.reduce((acc, row) => acc + toCents(row.info.paid), 0) / 100;
  const totalRemaining = summaries.reduce((acc, row) => acc + toCents(row.info.remaining), 0) / 100;
  const monthlyCommitment =
    active.reduce((acc, row) => acc + toCents(row.info.next?.amount ?? 0), 0) / 100;
  const nextDue = active
    .map((row) => row.info.next)
    .filter((next): next is NonNullable<typeof next> => next !== null)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const categoryName = (id: string | null) => data.categories.find((c) => c.id === id)?.name;
  const cardName = (id: string | null) => data.cards.find((c) => c.id === id)?.name;

  const editAnalysis = analyzeInstallments({
    installment: parseAmountInput(editInstallment),
    total: 0,
    count: Number(editCount),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Parcelamentos"
        description="Cada parcela vira um lançamento (1/12, 2/12 ...) com centavos ajustados."
        actions={
          <FormDialog
            title="Novo parcelamento"
            trigger={
              <Button>
                <Plus aria-hidden /> Novo parcelamento
              </Button>
            }
            onSubmit={async () => {
              const installments = Math.max(Math.trunc(Number(count)) || 1, 1);
              const result = analyzeInstallments({
                installment: parseAmountInput(installment),
                total: parseAmountInput(total),
                count: installments,
              });
              if (!description.trim() || !result) return false;
              await create.mutateAsync({
                description: description.trim(),
                total_amount: result.totalPaid,
                installment_value:
                  parseAmountInput(installment) > 0 ? result.installmentValue : null,
                installments_count: installments,
                first_due_date: firstDue,
                category_id: categoryId === NONE ? null : categoryId,
                account_id: null,
                card_id: cardId === NONE ? null : cardId,
                person_id: personId || null,
              });
              setDescription("");
              setTotal("");
              setInstallment("");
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
              <Field label="Valor da parcela" hint="Quanto você paga por mês.">
                <CurrencyInput value={installment} onValueChange={setInstallment} />
              </Field>
              <Field label="Parcelas">
                <Input
                  type="number"
                  min={1}
                  max={360}
                  value={count}
                  onChange={(e) => setCount(e.target.value)}
                />
              </Field>
            </div>
            <Field
              label="Valor total / à vista"
              hint="Opcional. Informe junto com a parcela para ver quanto você paga de juros."
            >
              <CurrencyInput value={total} onValueChange={setTotal} />
            </Field>
            <Field label="Primeiro vencimento">
              <Input type="date" value={firstDue} onChange={(e) => setFirstDue(e.target.value)} />
            </Field>
            <Field label="Categoria">
              <Select value={categoryId} onValueChange={setCategoryId}>
                <SelectTrigger>
                  <SelectValue placeholder="Sem categoria" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sem categoria</SelectItem>
                  {data.categories
                    .filter((c) => c.kind === "EXPENSE")
                    .map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Cartão">
              <Select value={cardId} onValueChange={setCardId}>
                <SelectTrigger>
                  <SelectValue placeholder="Nenhum" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Nenhum</SelectItem>
                  {data.cards.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            {analysis ? (
              <div className="space-y-1 rounded-lg border border-border bg-muted/40 p-3 text-sm">
                <p>
                  {Number(count) || 1}x de{" "}
                  <strong className="text-numeric">
                    {formatCurrency(analysis.installmentValue ?? 0)}
                  </strong>
                </p>
                <p>
                  Total a pagar:{" "}
                  <strong className="text-numeric">{formatCurrency(analysis.totalPaid)}</strong>
                </p>
                {analysis.interest !== null ? (
                  analysis.interest > 0 ? (
                    <p className="text-destructive">
                      Você paga{" "}
                      <strong className="text-numeric">{formatCurrency(analysis.interest)}</strong>{" "}
                      a mais que o valor à vista
                      {analysis.interestPct !== null
                        ? ` (+${analysis.interestPct.toFixed(1).replace(".", ",")}%`
                        : ""}
                      {analysis.monthlyRatePct !== null
                        ? `, cerca de ${analysis.monthlyRatePct.toFixed(2).replace(".", ",")}% ao mês)`
                        : analysis.interestPct !== null
                          ? ")"
                          : ""}
                      .
                    </p>
                  ) : (
                    <p className="text-success">
                      Sem juros: as parcelas não passam do valor à vista.
                    </p>
                  )
                ) : null}
              </div>
            ) : null}
          </FormDialog>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          loading={data.loading || plans.isLoading}
          label="Total pago até agora"
          value={totalPaid}
          icon={CheckCircle2}
          tone="positive"
          hint={`${summaries.reduce((acc, row) => acc + row.info.paidCount, 0)} parcelas pagas`}
        />
        <StatCard
          loading={data.loading || plans.isLoading}
          label="Restante a pagar"
          value={totalRemaining}
          icon={Wallet}
          tone="negative"
          hint={`${summaries.reduce((acc, row) => acc + row.info.remainingCount, 0)} parcelas em aberto`}
        />
        <StatCard
          loading={data.loading || plans.isLoading}
          label="Compromisso mensal"
          value={monthlyCommitment}
          icon={CalendarClock}
          hint={
            nextDue
              ? `Próximo vencimento: ${formatDate(nextDue.date)} · ${formatCurrency(nextDue.amount)}`
              : "Nenhuma parcela em aberto"
          }
        />
        <StatCard
          loading={data.loading || plans.isLoading}
          label="Planos ativos"
          value={`${active.length} de ${summaries.length}`}
          icon={Layers}
          hint={`Total dos planos: ${formatCurrency(totalPaid + totalRemaining)}`}
        />
      </div>

      <Panel title="Planos de parcelamento">
        {plans.isLoading ? (
          <ListSkeleton />
        ) : (plans.data?.length ?? 0) === 0 ? (
          <EmptyState
            icon={Layers}
            title="Nenhuma compra parcelada"
            message="Cadastre uma compra parcelada e cada parcela vira um lançamento automaticamente."
          />
        ) : (
          <ul className="divide-y divide-border">
            {summaries.map(({ plan, info }) => (
              <li key={plan.id} className="space-y-4 py-5 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1.5">
                    <button
                      type="button"
                      className="truncate text-left font-medium underline-offset-4 hover:underline"
                      onClick={() => setDetailPlanId(plan.id)}
                    >
                      {plan.description}
                    </button>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <PersonBadge id={plan.person_id} />
                      <Badge variant={info.done ? "success" : "info"}>
                        {info.done ? "Quitado" : "Em andamento"}
                      </Badge>
                      {categoryName(plan.category_id) ? (
                        <Badge variant="muted">{categoryName(plan.category_id)}</Badge>
                      ) : null}
                      {cardName(plan.card_id) ? (
                        <Badge variant="muted">{cardName(plan.card_id)}</Badge>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button variant="outline" size="sm" onClick={() => setDetailPlanId(plan.id)}>
                      Ver parcelas
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Editar ${plan.description}`}
                      onClick={() => openEdit(plan)}
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <ConfirmDialog
                      title={`Excluir "${plan.description}"?`}
                      description={`As ${info.count} parcelas lançadas deste parcelamento, inclusive as já pagas, também serão excluídas. Essa ação não pode ser desfeita.`}
                      onConfirm={() => removePlan.mutate(plan.id)}
                      trigger={
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Excluir ${plan.description}`}
                        >
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      }
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>
                      {info.paidCount} de {info.count} parcelas pagas
                    </span>
                    <span className="text-numeric">{formatPercent(info.percent)}</span>
                  </div>
                  <Progress
                    value={info.percent}
                    aria-label={`${info.paidCount} de ${info.count} parcelas pagas`}
                  />
                </div>

                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
                  {[
                    ["Valor da parcela", formatCurrency(info.installmentValue)],
                    ["Total pago", formatCurrency(info.paid)],
                    ["Restante", formatCurrency(info.remaining)],
                    ["Total do plano", formatCurrency(info.total)],
                    [
                      "Próxima parcela",
                      info.next
                        ? `${info.next.number}/${info.count} · ${formatDate(info.next.date)}`
                        : "—",
                    ],
                    ["Última parcela", info.lastDate ? formatDate(info.lastDate) : "—"],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-xs text-muted-foreground">{label}</dt>
                      <dd className="text-numeric font-medium">{value}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {(() => {
        const plan = plans.data?.find((p) => p.id === detailPlanId);
        const rows = plan
          ? data.transactions
              .filter((t) => t.installment_plan_id === plan.id)
              .sort((a, b) => a.date.localeCompare(b.date))
          : [];
        const month = isoDate(new Date()).slice(0, 7);
        return (
          <Dialog open={detailPlanId !== null} onOpenChange={(v) => !v && setDetailPlanId(null)}>
            <DialogContent className="max-h-[85vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>{plan?.description ?? "Parcelas"}</DialogTitle>
                <DialogDescription>
                  Marque as parcelas já pagas. Parcela paga não entra no saldo; só entra a parcela
                  ainda não paga do mês atual. As dos próximos meses ficam de fora até chegar o mês.
                </DialogDescription>
              </DialogHeader>
              <ul className="divide-y divide-border">
                {rows.map((tx, index) => (
                  <li key={tx.id}>
                    <label className="flex cursor-pointer items-center gap-3 py-2.5">
                      <input
                        type="checkbox"
                        className="size-4 accent-[var(--brand,currentColor)]"
                        checked={tx.paid}
                        disabled={setPaid.isPending}
                        onChange={(e) => setPaid.mutate({ id: tx.id, paid: e.target.checked })}
                      />
                      <span className="flex-1 text-sm">
                        {index + 1}/{rows.length} · {formatDate(tx.date)}
                        {tx.date.slice(0, 7) === month && !tx.paid ? (
                          <Badge variant="warning" className="ml-2">
                            Mês atual
                          </Badge>
                        ) : null}
                      </span>
                      <span className="text-numeric text-sm font-medium">
                        {formatCurrency(tx.amount)}
                      </span>
                      <span className="w-12 text-right text-xs text-muted-foreground">
                        {tx.paid ? "Paga" : "Aberta"}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </DialogContent>
          </Dialog>
        );
      })()}

      <FormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        title="Editar parcelamento"
        description="Parcelas pagas ou já vencidas continuam como estão. As demais são refeitas com o novo valor e número de parcelas."
        submitLabel="Salvar alterações"
        onSubmit={async () => {
          const value = parseAmountInput(editInstallment);
          const installments = Math.trunc(Number(editCount));
          if (!editingId || !editDescription.trim() || value <= 0 || installments < 1) return false;
          await updatePlan.mutateAsync({
            id: editingId,
            description: editDescription.trim(),
            category_id: editCategoryId === NONE ? null : editCategoryId,
            card_id: editCardId === NONE ? null : editCardId,
            installment_value: value,
            installments_count: installments,
            person_id: editPersonId || null,
          });
          return true;
        }}
      >
        <PersonField value={editPersonId} onChange={setEditPersonId} />
        <Field label="Descrição">
          <Input
            value={editDescription}
            onChange={(e) => setEditDescription(e.target.value)}
            required
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Valor da parcela">
            <CurrencyInput value={editInstallment} onValueChange={setEditInstallment} />
          </Field>
          <Field label="Parcelas">
            <Input
              type="number"
              min={Math.max(editPaid, 1)}
              max={360}
              value={editCount}
              onChange={(e) => setEditCount(e.target.value)}
            />
          </Field>
        </div>
        {editAnalysis ? (
          <p className="text-xs text-muted-foreground">
            {editPaid} paga(s) ou vencida(s) mantida(s). Parcelas restantes:{" "}
            {Math.max((Number(editCount) || 0) - editPaid, 0)}x de{" "}
            {formatCurrency(editAnalysis.installmentValue ?? 0)}.
          </p>
        ) : null}
        <Field label="Categoria">
          <Select value={editCategoryId} onValueChange={setEditCategoryId}>
            <SelectTrigger>
              <SelectValue placeholder="Sem categoria" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Sem categoria</SelectItem>
              {data.categories
                .filter((c) => c.kind === "EXPENSE")
                .map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Cartão">
          <Select value={editCardId} onValueChange={setEditCardId}>
            <SelectTrigger>
              <SelectValue placeholder="Nenhum" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Nenhum</SelectItem>
              {data.cards.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </FormDialog>
    </div>
  );
}
