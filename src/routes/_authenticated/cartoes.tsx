import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Pencil, Plus, Trash2, CreditCard } from "lucide-react";

import { ConfirmDialog } from "@/components/ui-kit/confirm-dialog";
import { Field, FormDialog } from "@/components/ui-kit/form-dialog";
import { PersonField } from "@/components/family/person-field";
import { usePeople } from "@/lib/api/people";
import { PageHeader } from "@/components/ui-kit/page-header";
import { EmptyState, Panel } from "@/components/ui-kit/panel";
import { ListSkeleton } from "@/components/ui-kit/skeletons";
import { StatCard } from "@/components/ui-kit/stat-card";
import { MonthPicker } from "@/components/ui-kit/month-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { usageToneClass } from "@/lib/utils";
import { qk } from "@/lib/api/queries";
import { useDeleteRow, useUpsertRow } from "@/lib/api/mutations";
import { useFinanceData } from "@/lib/api/use-finance-data";
import { formatCurrency, formatPercent, parseAmountInput, sumMoney } from "@/lib/finance/money";
import type { Card } from "@/lib/finance/types";

export const Route = createFileRoute("/_authenticated/cartoes")({
  head: () => ({
    meta: [
      { title: "Cartões — SaasFin" },
      { name: "description", content: "Faturas, limites e compromissos dos seus cartões." },
      { property: "og:title", content: "Cartões — SaasFin" },
      { property: "og:description", content: "Acompanhe fatura, limite usado e disponível." },
    ],
  }),
  component: CardsPage,
});

function CardsPage() {
  const { hasFamily, nameOf } = usePeople();
  const [reference, setReference] = useState(() => new Date());
  const data = useFinanceData(reference);
  const upsert = useUpsertRow("cards", [qk.cards]);
  const remove = useDeleteRow("cards", [qk.cards]);

  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [personId, setPersonId] = useState("");
  const [name, setName] = useState("");
  const [institution, setInstitution] = useState("");
  const [limit, setLimit] = useState("0");
  const [closingDay, setClosingDay] = useState("1");
  const [dueDay, setDueDay] = useState("10");

  const totalLimit = sumMoney(data.cards.map((c) => c.credit_limit as unknown as number));
  const totalUsed = sumMoney(data.cardUsages.map((u) => u.used));

  function reset() {
    setEditingId(null);
    setPersonId("");
    setName("");
    setInstitution("");
    setLimit("0");
    setClosingDay("1");
    setDueDay("10");
  }

  function openNew() {
    reset();
    setOpen(true);
  }

  function openEdit(card: Card) {
    setEditingId(card.id);
    setPersonId(card.person_id ?? "");
    setName(card.name);
    setInstitution(card.institution ?? "");
    setLimit(String(card.credit_limit ?? 0));
    setClosingDay(String(card.closing_day));
    setDueDay(String(card.due_day));
    setOpen(true);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cartões"
        description="Fatura do mês, limite comprometido e disponível."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <MonthPicker value={reference} onChange={setReference} />
            <Button onClick={openNew}>
              <Plus aria-hidden /> Novo cartão
            </Button>
            <FormDialog
              open={open}
              onOpenChange={(value) => {
                setOpen(value);
                if (!value) reset();
              }}
              title={editingId ? "Editar cartão" : "Novo cartão"}
              submitLabel={editingId ? "Salvar alterações" : "Salvar"}
              onSubmit={async () => {
                if (!name.trim()) return false;
                await upsert.mutateAsync({
                  ...(editingId ? { id: editingId } : {}),
                  person_id: personId || null,
                  name: name.trim(),
                  institution: institution.trim() || null,
                  credit_limit: parseAmountInput(limit),
                  closing_day: Math.min(Math.max(Number(closingDay) || 1, 1), 28),
                  due_day: Math.min(Math.max(Number(dueDay) || 10, 1), 28),
                });
                reset();
                return true;
              }}
            >
              <PersonField value={personId} onChange={setPersonId} />
              <Field label="Nome">
                <Input value={name} onChange={(e) => setName(e.target.value)} required />
              </Field>
              <Field label="Instituição">
                <Input value={institution} onChange={(e) => setInstitution(e.target.value)} />
              </Field>
              <Field label="Limite">
                <Input
                  value={limit}
                  onChange={(e) => setLimit(e.target.value)}
                  inputMode="decimal"
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Dia de fechamento">
                  <Input
                    type="number"
                    min={1}
                    max={28}
                    value={closingDay}
                    onChange={(e) => setClosingDay(e.target.value)}
                  />
                </Field>
                <Field label="Dia de vencimento">
                  <Input
                    type="number"
                    min={1}
                    max={28}
                    value={dueDay}
                    onChange={(e) => setDueDay(e.target.value)}
                  />
                </Field>
              </div>
            </FormDialog>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard loading={data.loading} label="Limite total" value={totalLimit} />
        <StatCard loading={data.loading} label="Utilizado" value={totalUsed} tone="negative" />
        <StatCard
          loading={data.loading}
          label="Disponível"
          value={totalLimit - totalUsed}
          tone="positive"
        />
      </div>

      {data.loading ? (
        <ListSkeleton />
      ) : data.cardUsages.length === 0 ? (
        <Panel title="Meus cartões">
          <EmptyState
            icon={CreditCard}
            title="Nenhum cartão ainda"
            message="Nenhum cartão cadastrado."
            actionLabel="Novo cartão"
            onAction={openNew}
          />
        </Panel>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.cardUsages.map((usage) => (
            <Panel
              key={usage.card.id}
              title={usage.card.name}
              description={`Fecha dia ${usage.card.closing_day} · vence dia ${usage.card.due_day}${hasFamily ? ` · ${nameOf(usage.card.person_id)}` : ""}`}
              actions={
                <>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Editar ${usage.card.name}`}
                    onClick={() => openEdit(usage.card)}
                  >
                    <Pencil className="size-4" />
                  </Button>
                  <ConfirmDialog
                    title="Excluir este registro?"
                    description="Essa ação não pode ser desfeita."
                    onConfirm={() => remove.mutate(usage.card.id)}
                    trigger={
                      <Button variant="ghost" size="icon" aria-label={`Excluir ${usage.card.name}`}>
                        <Trash2 className="size-4" />
                      </Button>
                    }
                  />
                </>
              }
            >
              <dl className="grid grid-cols-3 gap-2 text-sm">
                <div>
                  <dt className="text-muted-foreground">Fatura</dt>
                  <dd className="text-numeric font-semibold">{formatCurrency(usage.invoice)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Utilizado</dt>
                  <dd className="text-numeric font-semibold">{formatCurrency(usage.used)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Disponível</dt>
                  <dd className="text-numeric font-semibold">{formatCurrency(usage.available)}</dd>
                </div>
              </dl>
              <Progress
                value={Math.min(usage.usageRate, 100)}
                indicatorClassName={usageToneClass(usage.usageRate)}
                className="mt-4 h-2"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                {formatPercent(usage.usageRate)} do limite comprometido
              </p>
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}
