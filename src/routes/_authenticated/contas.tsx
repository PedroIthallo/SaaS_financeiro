import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Pencil, Plus, Trash2, Wallet } from "lucide-react";

import { ConfirmDialog } from "@/components/ui-kit/confirm-dialog";
import { Field, FormDialog } from "@/components/ui-kit/form-dialog";
import { PageHeader } from "@/components/ui-kit/page-header";
import { EmptyState, Panel } from "@/components/ui-kit/panel";
import { ListSkeleton } from "@/components/ui-kit/skeletons";
import { StatCard } from "@/components/ui-kit/stat-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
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
import { accountBalance, unlinkedBalance } from "@/lib/finance/calculations";
import { formatCurrency, parseAmountInput } from "@/lib/finance/money";
import { ACCOUNT_TYPE_LABEL, type Account, type AccountType } from "@/lib/finance/types";

export const Route = createFileRoute("/_authenticated/contas")({
  head: () => ({
    meta: [
      { title: "Contas — SaasFin" },
      { name: "description", content: "Contas bancárias, carteiras e saldos consolidados." },
      { property: "og:title", content: "Contas — SaasFin" },
      { property: "og:description", content: "Gerencie saldos por conta e dinheiro guardado." },
    ],
  }),
  component: AccountsPage,
});

function AccountsPage() {
  const data = useFinanceData(new Date());
  const upsert = useUpsertRow("accounts", [qk.accounts, qk.transactions]);
  const remove = useDeleteRow("accounts", [qk.accounts]);

  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [institution, setInstitution] = useState("");
  const [type, setType] = useState<AccountType>("CHECKING");
  const [initial, setInitial] = useState("0");
  const [isSavings, setIsSavings] = useState(false);

  function reset() {
    setEditingId(null);
    setName("");
    setInstitution("");
    setType("CHECKING");
    setInitial("0");
    setIsSavings(false);
  }

  function openNew() {
    reset();
    setOpen(true);
  }

  function openEdit(account: Account) {
    setEditingId(account.id);
    setName(account.name);
    setInstitution(account.institution ?? "");
    setType(account.type);
    setInitial(String(account.initial_balance ?? 0));
    setIsSavings(account.is_savings);
    setOpen(true);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Contas"
        description="Saldo por conta calculado a partir dos lançamentos e transferências."
        actions={
          <>
            <Button onClick={openNew}>
              <Plus aria-hidden /> Nova conta
            </Button>
            <FormDialog
              open={open}
              onOpenChange={(value) => {
                setOpen(value);
                if (!value) reset();
              }}
              title={editingId ? "Editar conta" : "Nova conta"}
              submitLabel={editingId ? "Salvar alterações" : "Salvar"}
              onSubmit={async () => {
                if (!name.trim()) return false;
                await upsert.mutateAsync({
                  ...(editingId ? { id: editingId } : {}),
                  name: name.trim(),
                  institution: institution.trim() || null,
                  type,
                  initial_balance: parseAmountInput(initial),
                  is_savings: isSavings,
                });
                reset();
                return true;
              }}
            >
              <Field label="Nome">
                <Input value={name} onChange={(e) => setName(e.target.value)} required />
              </Field>
              <Field label="Instituição">
                <Input value={institution} onChange={(e) => setInstitution(e.target.value)} />
              </Field>
              <Field label="Tipo">
                <Select value={type} onValueChange={(v) => setType(v as AccountType)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(ACCOUNT_TYPE_LABEL).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Saldo inicial">
                <Input
                  value={initial}
                  onChange={(e) => setInitial(e.target.value)}
                  inputMode="decimal"
                />
              </Field>
              <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
                <span className="text-sm">Conta de dinheiro guardado</span>
                <Switch checked={isSavings} onCheckedChange={setIsSavings} />
              </div>
            </FormDialog>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard loading={data.loading} label="Saldo disponível" value={data.available} />
        <StatCard
          loading={data.loading}
          label="Dinheiro guardado"
          value={data.saved}
          tone="brand"
        />
        <StatCard
          loading={data.loading}
          label="Patrimônio total"
          value={data.netWorth.total}
          tone="positive"
        />
      </div>

      <Panel title="Minhas contas">
        {data.loading ? (
          <ListSkeleton />
        ) : data.accounts.length === 0 ? (
          <EmptyState
            icon={Wallet}
            title="Nenhuma conta ainda"
            message="Cadastre sua primeira conta para acompanhar saldos."
            actionLabel="Nova conta"
            onAction={openNew}
          />
        ) : (
          <ul className="divide-y divide-border">
            {unlinkedBalance(data.transactions) !== 0 ? (
              <li className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-medium">Sem conta vinculada</p>
                  <p className="text-xs text-muted-foreground">
                    Receitas e despesas lançadas (inclusive recorrências) sem escolher uma conta.
                    Entram no saldo disponível.
                  </p>
                </div>
                <span className="text-numeric font-semibold">
                  {formatCurrency(unlinkedBalance(data.transactions))}
                </span>
              </li>
            ) : null}
            {data.accounts.map((account) => (
              <li key={account.id} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-medium">{account.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {ACCOUNT_TYPE_LABEL[account.type]}
                    {account.institution ? ` · ${account.institution}` : ""}
                    {account.is_savings ? " · guardado" : ""}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-numeric font-semibold">
                    {formatCurrency(accountBalance(account, data.transactions))}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Editar ${account.name}`}
                    onClick={() => openEdit(account)}
                  >
                    <Pencil className="size-4" />
                  </Button>
                  <ConfirmDialog
                    title="Excluir este registro?"
                    description="Essa ação não pode ser desfeita."
                    onConfirm={() => remove.mutate(account.id)}
                    trigger={
                      <Button variant="ghost" size="icon" aria-label={`Excluir ${account.name}`}>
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
