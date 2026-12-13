import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, CheckCircle2, Pencil, Plus, Search, Trash2 } from "lucide-react";

import { BillScan } from "@/components/finance/bill-scan";
import type { BillScanResult } from "@/lib/ai/bill-scan.functions";
import { MonthPicker } from "@/components/ui-kit/month-picker";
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
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { qk } from "@/lib/api/queries";
import { useDeleteRow, useUpsertRow } from "@/lib/api/mutations";
import { useFinanceData } from "@/lib/api/use-finance-data";
import { accountLabel } from "@/lib/finance/accounts";
import { formatDate, isoDate } from "@/lib/finance/dates";
import { formatCurrency, parseAmountInput } from "@/lib/finance/money";
import {
  PAYMENT_METHOD_LABEL,
  type PaymentMethod,
  type Transaction,
  type TxKind,
  type TxNature,
} from "@/lib/finance/types";

export const Route = createFileRoute("/_authenticated/lancamentos")({
  head: () => ({
    meta: [
      { title: "Lançamentos — SaasFin" },
      { name: "description", content: "Receitas, despesas e transferências do período." },
      { property: "og:title", content: "Lançamentos — SaasFin" },
      { property: "og:description", content: "Cadastre e filtre receitas e despesas." },
    ],
  }),
  validateSearch: (search: Record<string, unknown>): { novo?: boolean } =>
    search["novo"] === true || search["novo"] === "true" ? { novo: true } : {},
  component: TransactionsPage,
});

const NONE = "__none";

function TransactionsPage() {
  const [reference, setReference] = useState(() => new Date());
  const data = useFinanceData(reference);
  const upsert = useUpsertRow("transactions", [qk.transactions]);
  const remove = useDeleteRow("transactions", [qk.transactions]);

  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<"ALL" | TxKind>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");

  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [personId, setPersonId] = useState("");
  const [kind, setKind] = useState<TxKind>("EXPENSE");
  const [nature, setNature] = useState<TxNature>("ONE_TIME");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => isoDate(new Date()));
  const [categoryId, setCategoryId] = useState(NONE);
  const [accountId, setAccountId] = useState(NONE);
  const [toAccountId, setToAccountId] = useState(NONE);
  const [cardId, setCardId] = useState(NONE);
  const [method, setMethod] = useState<PaymentMethod>("PIX");
  const [notes, setNotes] = useState("");
  const [attempted, setAttempted] = useState(false);

  const search_ = Route.useSearch();
  const navigate = useNavigate();
  useEffect(() => {
    if (search_.novo) {
      reset();
      setOpen(true);
      navigate({ to: "/lancamentos", search: {}, replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search_.novo]);

  const categoryName = useMemo(() => {
    const map = new Map(data.categories.map((c) => [c.id, c.name]));
    return (id: string | null) => (id ? (map.get(id) ?? "—") : "—");
  }, [data.categories]);

  const rows = data.monthTransactions.filter((tx) => {
    if (kindFilter !== "ALL" && tx.kind !== kindFilter) return false;
    if (categoryFilter !== "ALL" && tx.category_id !== categoryFilter) return false;
    if (search && !tx.description.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  function reset() {
    setEditingId(null);
    setPersonId("");
    setKind("EXPENSE");
    setNature("ONE_TIME");
    setDescription("");
    setAmount("");
    setDate(isoDate(new Date()));
    setCategoryId(NONE);
    setAccountId(NONE);
    setToAccountId(NONE);
    setCardId(NONE);
    setMethod("PIX");
    setNotes("");
    setAttempted(false);
  }

  function openNew() {
    reset();
    setOpen(true);
  }

  function applyScan(result: BillScanResult) {
    reset();
    setKind("EXPENSE");
    setNature("FIXED");
    setMethod("BOLETO");
    if (result.description) setDescription(result.description);
    else if (result.issuer) setDescription(result.issuer);
    if (result.amount) setAmount(result.amount.replace(".", ","));
    if (result.date && /^\d{4}-\d{2}-\d{2}$/.test(result.date)) setDate(result.date);
    setOpen(true);
  }

  function openEdit(tx: Transaction) {
    setEditingId(tx.id);
    setPersonId(tx.person_id ?? "");
    setKind(tx.kind);
    setNature(tx.nature);
    setDescription(tx.description);
    setAmount(String(tx.amount ?? ""));
    setDate(tx.date);
    setCategoryId(tx.category_id ?? NONE);
    setAccountId(tx.account_id ?? NONE);
    setToAccountId(tx.to_account_id ?? NONE);
    setCardId(tx.card_id ?? NONE);
    setMethod(tx.payment_method);
    setNotes(tx.notes ?? "");
    setOpen(true);
  }

  async function submit() {
    const value = parseAmountInput(amount);
    setAttempted(true);
    if (!description.trim() || value <= 0) return false;
    await upsert.mutateAsync({
      ...(editingId ? { id: editingId } : {}),
      person_id: personId || null,
      kind,
      nature: kind === "EXPENSE" ? nature : "ONE_TIME",
      description: description.trim(),
      amount: value,
      date,
      category_id: kind === "TRANSFER" || categoryId === NONE ? null : categoryId,
      account_id: accountId === NONE ? null : accountId,
      to_account_id: kind === "TRANSFER" && toAccountId !== NONE ? toAccountId : null,
      card_id: cardId === NONE ? null : cardId,
      payment_method: method,
      notes: notes.trim() || null,
      paid: editingId ? (data.transactions.find((t) => t.id === editingId)?.paid ?? true) : true,
    });
    reset();
    return true;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Lançamentos"
        description="Receitas, despesas e transferências entre contas."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <MonthPicker value={reference} onChange={setReference} />
            <Button onClick={openNew}>
              <Plus aria-hidden /> Novo lançamento
            </Button>
            <FormDialog
              open={open}
              onOpenChange={(value) => {
                setOpen(value);
                if (!value) reset();
              }}
              title={editingId ? "Editar lançamento" : "Novo lançamento"}
              submitLabel={editingId ? "Salvar alterações" : "Salvar"}
              description="Transferências não entram como receita nem despesa."
              onSubmit={submit}
            >
              <div className="grid grid-cols-2 gap-3">
                <PersonField value={personId} onChange={setPersonId} />
                <Field label="Tipo">
                  <Select value={kind} onValueChange={(v) => setKind(v as TxKind)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="INCOME">Receita</SelectItem>
                      <SelectItem value="EXPENSE">Despesa</SelectItem>
                      <SelectItem value="TRANSFER">Transferência</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Natureza">
                  <Select
                    value={nature}
                    onValueChange={(v) => setNature(v as TxNature)}
                    disabled={kind !== "EXPENSE"}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="FIXED">Fixa</SelectItem>
                      <SelectItem value="ONE_TIME">Pontual</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              </div>
              <Field
                label="Descrição"
                error={attempted && !description.trim() ? "Informe uma descrição." : undefined}
              >
                <Input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ex.: Mercado, salário, aluguel"
                  aria-invalid={attempted && !description.trim()}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field
                  label="Valor"
                  error={
                    attempted && parseAmountInput(amount) <= 0
                      ? "Informe um valor maior que zero."
                      : undefined
                  }
                >
                  <CurrencyInput
                    value={amount}
                    onValueChange={setAmount}
                    aria-invalid={attempted && parseAmountInput(amount) <= 0}
                  />
                </Field>
                <Field label="Data">
                  <Input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                  />
                </Field>
              </div>
              {kind !== "TRANSFER" ? (
                <Field label="Categoria">
                  <Select value={categoryId} onValueChange={setCategoryId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Sem categoria" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>Sem categoria</SelectItem>
                      {data.categories
                        .filter((c) =>
                          kind === "INCOME" ? c.kind === "INCOME" : c.kind === "EXPENSE",
                        )
                        .map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.parent_id ? "— " : ""}
                            {c.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </Field>
              ) : null}
              <div className="grid grid-cols-2 gap-3">
                <Field label={kind === "TRANSFER" ? "Conta de origem" : "Conta"}>
                  <Select value={accountId} onValueChange={setAccountId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione" />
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
                {kind === "TRANSFER" ? (
                  <Field label="Conta de destino">
                    <Select value={toAccountId} onValueChange={setToAccountId}>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione" />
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
                ) : (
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
                )}
              </div>
              <Field label="Forma de pagamento">
                <Select value={method} onValueChange={(v) => setMethod(v as PaymentMethod)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(PAYMENT_METHOD_LABEL).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Observações">
                <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
              </Field>
            </FormDialog>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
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
      </div>

      <BillScan onScanned={applyScan} />

      <Panel title="Movimentações do mês">
        <div className="mb-4 flex flex-wrap gap-2">
          <div className="relative min-w-56 flex-1">
            <Search className="absolute top-2.5 left-3 size-4 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Pesquisar descrição"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={kindFilter} onValueChange={(v) => setKindFilter(v as "ALL" | TxKind)}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Todos os tipos</SelectItem>
              <SelectItem value="INCOME">Receitas</SelectItem>
              <SelectItem value="EXPENSE">Despesas</SelectItem>
              <SelectItem value="TRANSFER">Transferências</SelectItem>
            </SelectContent>
          </Select>
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Todas as categorias</SelectItem>
              {data.categories.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {data.loading ? (
          <ListSkeleton />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={ArrowLeftRight}
            title="Nenhum lançamento"
            message="Nenhum lançamento neste período."
            actionLabel="Novo lançamento"
            onAction={openNew}
          />
        ) : (
          <>
            <ul className="divide-y divide-border md:hidden">
              {rows.map((tx) => (
                <li key={tx.id} className="flex items-center gap-3 py-3">
                  <span
                    className={cn(
                      "flex size-11 shrink-0 items-center justify-center rounded-2xl text-sm font-extrabold",
                      tx.kind === "INCOME"
                        ? "bg-success-soft text-success-soft-foreground"
                        : "bg-secondary text-secondary-foreground",
                    )}
                    aria-hidden
                  >
                    {(categoryName(tx.category_id) || tx.description).slice(0, 1).toUpperCase()}
                  </span>
                  <button
                    type="button"
                    onClick={() => openEdit(tx)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="block truncate text-[15px] font-bold">
                      {tx.description}{" "}
                      {tx.recurring_rule_id && !tx.paid ? (
                        <Badge variant="warning" className="ml-1">
                          Previsto
                        </Badge>
                      ) : null}
                    </span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      {formatDate(tx.date)} · {categoryName(tx.category_id) || "Sem categoria"}
                      <PersonBadge id={tx.person_id} />
                    </span>
                  </button>
                  <span
                    className={cn(
                      "text-numeric shrink-0 text-[15px] font-extrabold",
                      tx.kind === "INCOME" && "text-income",
                    )}
                  >
                    {tx.kind === "EXPENSE" ? "-" : tx.kind === "INCOME" ? "+" : ""}
                    {formatCurrency(tx.amount)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead className="border-b border-border text-left text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  <tr>
                    <th className="py-3 pr-3">Data</th>
                    <th className="pr-3">Descrição</th>
                    <th className="hidden pr-3 md:table-cell">Categoria</th>
                    <th className="hidden pr-3 sm:table-cell">Tipo</th>
                    <th className="text-right">Valor</th>
                    <th />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((tx) => (
                    <tr key={tx.id} className="transition-colors hover:bg-muted/50">
                      <td className="py-3 pr-3 whitespace-nowrap text-muted-foreground">
                        {formatDate(tx.date)}
                      </td>
                      <td className="pr-3 font-medium">
                        {tx.description} <PersonBadge id={tx.person_id} />
                        {tx.recurring_rule_id && !tx.paid && (
                          <Badge variant="warning" className="ml-2">
                            Previsto
                          </Badge>
                        )}
                      </td>
                      <td className="hidden pr-3 text-muted-foreground md:table-cell">
                        {categoryName(tx.category_id)}
                      </td>
                      <td className="hidden pr-3 sm:table-cell">
                        <Badge
                          variant={
                            tx.kind === "INCOME"
                              ? "success"
                              : tx.kind === "TRANSFER"
                                ? "info"
                                : "muted"
                          }
                        >
                          {tx.kind === "INCOME"
                            ? "Receita"
                            : tx.kind === "EXPENSE"
                              ? tx.nature === "FIXED"
                                ? "Fixa"
                                : "Pontual"
                              : "Transferência"}
                        </Badge>
                      </td>
                      <td
                        className={cn(
                          "text-numeric pr-2 text-right font-medium whitespace-nowrap",
                          tx.kind === "INCOME" && "text-income",
                        )}
                      >
                        {tx.kind === "EXPENSE" ? "-" : tx.kind === "INCOME" ? "+" : ""}
                        {formatCurrency(tx.amount)}
                      </td>
                      <td className="no-print text-right whitespace-nowrap">
                        {tx.recurring_rule_id && (
                          <Button
                            variant={tx.paid ? "ghost" : "outline"}
                            size="sm"
                            className="mr-1"
                            disabled={upsert.isPending}
                            onClick={() => upsert.mutate({ id: tx.id, paid: !tx.paid })}
                          >
                            <CheckCircle2 className="size-4" />
                            {tx.paid
                              ? "Desfazer"
                              : tx.kind === "INCOME"
                                ? "Marcar recebido"
                                : "Marcar pago"}
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Editar ${tx.description}`}
                          onClick={() => openEdit(tx)}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <ConfirmDialog
                          title="Excluir este registro?"
                          description="Essa ação não pode ser desfeita."
                          onConfirm={() => remove.mutate(tx.id)}
                          trigger={
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Excluir ${tx.description}`}
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          }
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Panel>
    </div>
  );
}
