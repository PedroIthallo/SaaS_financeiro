import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Layers, Pencil, Plus } from "lucide-react";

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
import { useCreateInstallmentPlan, useUpsertRow } from "@/lib/api/mutations";
import { qk, useInstallmentPlans } from "@/lib/api/queries";
import { useFinanceData } from "@/lib/api/use-finance-data";
import { formatDate, isoDate } from "@/lib/finance/dates";
import { formatCurrency, parseAmountInput, splitInstallments } from "@/lib/finance/money";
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
  const updatePlan = useUpsertRow("installment_plans", [qk.plans, qk.transactions]);

  const [description, setDescription] = useState("");
  const [total, setTotal] = useState("");
  const [count, setCount] = useState("12");
  const [firstDue, setFirstDue] = useState(() => isoDate(new Date()));
  const [categoryId, setCategoryId] = useState(NONE);
  const [cardId, setCardId] = useState(NONE);

  const [editOpen, setEditOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDescription, setEditDescription] = useState("");
  const [editCategoryId, setEditCategoryId] = useState(NONE);
  const [editCardId, setEditCardId] = useState(NONE);

  function openEdit(plan: InstallmentPlan) {
    setEditingId(plan.id);
    setEditDescription(plan.description);
    setEditCategoryId(plan.category_id ?? NONE);
    setEditCardId(plan.card_id ?? NONE);
    setEditOpen(true);
  }

  const preview = splitInstallments(parseAmountInput(total), Math.max(Number(count) || 1, 1));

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
              const amount = parseAmountInput(total);
              const installments = Math.max(Number(count) || 1, 1);
              if (!description.trim() || amount <= 0) return false;
              await create.mutateAsync({
                description: description.trim(),
                total_amount: amount,
                installments_count: installments,
                first_due_date: firstDue,
                category_id: categoryId === NONE ? null : categoryId,
                account_id: null,
                card_id: cardId === NONE ? null : cardId,
              });
              setDescription("");
              setTotal("");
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
              <Field label="Valor total">
                <Input
                  value={total}
                  onChange={(e) => setTotal(e.target.value)}
                  inputMode="decimal"
                  required
                />
              </Field>
              <Field label="Parcelas">
                <Input
                  type="number"
                  min={1}
                  max={72}
                  value={count}
                  onChange={(e) => setCount(e.target.value)}
                />
              </Field>
            </div>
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
            {preview[0] ? (
              <p className="text-xs text-muted-foreground">
                Prévia: {count}x de {formatCurrency(preview[0])}
              </p>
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
                (t) => t.installment_plan_id === plan.id && t.paid,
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
        description="Valor e número de parcelas não podem ser alterados aqui, pois as parcelas já foram lançadas."
        submitLabel="Salvar alterações"
        onSubmit={async () => {
          if (!editingId || !editDescription.trim()) return false;
          await updatePlan.mutateAsync({
            id: editingId,
            description: editDescription.trim(),
            category_id: editCategoryId === NONE ? null : editCategoryId,
            card_id: editCardId === NONE ? null : editCardId,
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
