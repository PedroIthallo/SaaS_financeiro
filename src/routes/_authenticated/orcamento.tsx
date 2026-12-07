import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Pencil, Plus, Trash2, BarChart3 } from "lucide-react";

import { MonthPicker } from "@/components/ui-kit/month-picker";
import { ConfirmDialog } from "@/components/ui-kit/confirm-dialog";
import { Field, FormDialog } from "@/components/ui-kit/form-dialog";
import { PageHeader } from "@/components/ui-kit/page-header";
import { EmptyState, Panel } from "@/components/ui-kit/panel";
import { ListSkeleton } from "@/components/ui-kit/skeletons";
import { StatCard } from "@/components/ui-kit/stat-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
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
import { formatCurrency, formatPercent, parseAmountInput, sumMoney } from "@/lib/finance/money";
import type { Budget } from "@/lib/finance/types";
import { cn, usageToneClass } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/orcamento")({
  head: () => ({
    meta: [
      { title: "Orçamento — SaasFin" },
      { name: "description", content: "Limites mensais por categoria e percentual consumido." },
      { property: "og:title", content: "Orçamento — SaasFin" },
      { property: "og:description", content: "Controle os limites de gasto de cada categoria." },
    ],
  }),
  component: BudgetPage,
});

function BudgetPage() {
  const [reference, setReference] = useState(() => new Date());
  const data = useFinanceData(reference);
  const upsert = useUpsertRow("budgets", [qk.budgets]);
  const remove = useDeleteRow("budgets", [qk.budgets]);

  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState("");
  const [limit, setLimit] = useState("");

  const parents = data.categories.filter((c) => !c.parent_id && c.kind === "EXPENSE");
  const totalLimit = sumMoney(data.budgetStatuses.map((b) => b.limit));
  const totalSpent = sumMoney(data.budgetStatuses.map((b) => b.spent));
  const monthStart = data.period.from;

  function reset() {
    setEditingId(null);
    setCategoryId("");
    setLimit("");
  }

  function openNew() {
    reset();
    setOpen(true);
  }

  function openEdit(budget: Budget) {
    setEditingId(budget.id);
    setCategoryId(budget.category_id);
    setLimit(String(budget.limit_amount ?? ""));
    setOpen(true);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Orçamento mensal"
        description="Defina um limite por categoria e acompanhe o consumo do mês."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <MonthPicker value={reference} onChange={setReference} />
            <Button onClick={openNew}>
              <Plus aria-hidden /> Definir limite
            </Button>
            <FormDialog
              open={open}
              onOpenChange={(value) => {
                setOpen(value);
                if (!value) reset();
              }}
              title={editingId ? "Editar limite" : "Novo limite"}
              submitLabel={editingId ? "Salvar alterações" : "Salvar"}
              onSubmit={async () => {
                const value = parseAmountInput(limit);
                if (!categoryId || value <= 0) return false;
                await upsert.mutateAsync({
                  ...(editingId ? { id: editingId } : {}),
                  category_id: categoryId,
                  month: monthStart,
                  limit_amount: value,
                });
                reset();
                return true;
              }}
            >
              <Field label="Categoria">
                <Select value={categoryId} onValueChange={setCategoryId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {parents.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Limite do mês">
                <Input
                  value={limit}
                  onChange={(e) => setLimit(e.target.value)}
                  inputMode="decimal"
                  required
                />
              </Field>
            </FormDialog>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard loading={data.loading} label="Limite total" value={totalLimit} />
        <StatCard loading={data.loading} label="Gasto" value={totalSpent} tone="negative" />
        <StatCard
          label="Restante"
          value={totalLimit - totalSpent}
          tone={totalLimit - totalSpent >= 0 ? "positive" : "negative"}
        />
      </div>

      <Panel title="Categorias" description="Ordenadas pelo percentual consumido">
        {data.loading ? (
          <ListSkeleton />
        ) : data.budgetStatuses.length === 0 ? (
          <EmptyState
            icon={BarChart3}
            title="Sem limites neste mês"
            message="Nenhum limite definido para este mês."
            actionLabel="Definir limite"
            onAction={openNew}
          />
        ) : (
          <ul className="space-y-5">
            {data.budgetStatuses.map((item) => (
              <li key={item.budget.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-medium">{item.categoryName}</p>
                    <p className="text-xs text-muted-foreground">
                      Limite {formatCurrency(item.limit)} · gasto {formatCurrency(item.spent)} ·{" "}
                      {item.exceeded
                        ? `excedeu ${formatCurrency(Math.abs(item.remaining))}`
                        : `restam ${formatCurrency(item.remaining)}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={cn(
                        "text-numeric text-sm font-semibold",
                        item.exceeded && "text-destructive",
                      )}
                    >
                      {formatPercent(item.usageRate)}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Editar limite de ${item.categoryName}`}
                      onClick={() => openEdit(item.budget)}
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <ConfirmDialog
                      title="Excluir este registro?"
                      description="Essa ação não pode ser desfeita."
                      onConfirm={() => remove.mutate(item.budget.id)}
                      trigger={
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Excluir limite de ${item.categoryName}`}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      }
                    />
                  </div>
                </div>
                <Progress
                  value={Math.min(item.usageRate, 100)}
                  indicatorClassName={usageToneClass(item.usageRate)}
                  className="mt-2 h-2"
                />
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
