import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Layers, Pencil, Plus, Trash2 } from "lucide-react";

import { ConfirmDialog } from "@/components/ui-kit/confirm-dialog";
import { CurrencyInput } from "@/components/ui-kit/currency-input";
import { Field, FormDialog } from "@/components/ui-kit/form-dialog";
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
import {
  useCreateInstallmentPlan,
  useDeleteRow,
  useUpdateInstallmentPlan,
} from "@/lib/api/mutations";
import { qk, useInstallmentPlans } from "@/lib/api/queries";
import { useFinanceData } from "@/lib/api/use-finance-data";
import { formatDate, isoDate } from "@/lib/finance/dates";
import { analyzeInstallments, isInstallmentSettled } from "@/lib/finance/installments";
import { formatCurrency, parseAmountInput } from "@/lib/finance/money";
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

  const [description, setDescription] = useState("");
  const [total, setTotal] = useState("");
  const [installment, setInstallment] = useState("");
  const [count, setCount] = useState("12");
  const [firstDue, setFirstDue] = useState(() => isoDate(new Date()));
  const [categoryId, setCategoryId] = useState(NONE);
  const [cardId, setCardId] = useState(NONE);

  const [editOpen, setEditOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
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
              });
              setDescription("");
              setTotal("");
              setInstallment("");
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

      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard
          loading={data.loading}
          label="Parcelas futuras"
          value={data.upcomingInstallments}
          tone="negative"
        />
        <StatCard
          loading={data.loading}
          label="Planos ativos"
          value={`${plans.data?.length ?? 0}`}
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
            {(plans.data ?? []).map((plan) => {
              const paidCount = data.transactions.filter(
                (t) =>
                  t.installment_plan_id === plan.id && isInstallmentSettled(t, isoDate(new Date())),
              ).length;
              return (
                <li
                  key={plan.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div>
                    <p className="font-medium">{plan.description}</p>
                    <p className="text-xs text-muted-foreground">
                      {plan.installments_count}x · início {formatDate(plan.first_due_date)} ·{" "}
                      {paidCount}/{plan.installments_count} pagas
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-numeric font-semibold">
                      {formatCurrency(plan.total_amount)}
                    </span>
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
                      description={`As ${plan.installments_count} parcelas lançadas deste parcelamento, inclusive as já pagas, também serão excluídas. Essa ação não pode ser desfeita.`}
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
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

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
          });
          return true;
        }}
      >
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
