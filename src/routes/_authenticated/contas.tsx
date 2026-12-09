import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Pencil,
  PiggyBank,
  Plus,
  Trash2,
  Wallet,
} from "lucide-react";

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
import { INSTITUTION_SUGGESTIONS, groupAccounts, monthlyYield } from "@/lib/finance/accounts";
import { isoDate } from "@/lib/finance/dates";
import {
  formatCurrency,
  formatPercent,
  parseAmountInput,
  roundMoney,
  sumMoney,
} from "@/lib/finance/money";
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
  const [personId, setPersonId] = useState("");
  const [name, setName] = useState("");
  const [institution, setInstitution] = useState("");
  const [type, setType] = useState<AccountType>("CHECKING");
  const [initial, setInitial] = useState("0");
  const [isSavings, setIsSavings] = useState(false);
  const [mode, setMode] = useState<"ACCOUNT" | "VAULT">("ACCOUNT");
  const [parentId, setParentId] = useState("");
  const [yieldRate, setYieldRate] = useState("");
  const [deductFromParent, setDeductFromParent] = useState(false);

  const transfer = useUpsertRow("transactions", [qk.transactions]);
  const [moveOpen, setMoveOpen] = useState(false);
  const [moveVault, setMoveVault] = useState<Account | null>(null);
  const [moveDirection, setMoveDirection] = useState<"DEPOSIT" | "WITHDRAW">("DEPOSIT");
  const [moveAmount, setMoveAmount] = useState("");
  const [moveDate, setMoveDate] = useState(() => isoDate(new Date()));

  const groups = groupAccounts(data.accounts);
  const savedByInstitution = (() => {
    const map = new Map<string, { total: number; count: number }>();
    for (const account of data.accounts) {
      if (!account.is_savings || account.archived) continue;
      const key = account.institution?.trim() || "Sem instituição";
      const row = map.get(key) ?? { total: 0, count: 0 };
      row.total += accountBalance(account, data.transactions);
      row.count += 1;
      map.set(key, row);
    }
    return [...map.entries()]
      .filter(([, row]) => row.count > 1)
      .map(([institution, row]) => ({
        institution,
        total: Math.round(row.total * 100) / 100,
        count: row.count,
      }));
  })();
  const originOptions = data.accounts.filter(
    (a) => !a.parent_account_id && !a.is_savings && a.id !== editingId,
  );

  function openMove(vault: Account, direction: "DEPOSIT" | "WITHDRAW") {
    setMoveVault(vault);
    setMoveDirection(direction);
    setMoveAmount("");
    setMoveDate(isoDate(new Date()));
    setMoveOpen(true);
  }

  function reset() {
    setEditingId(null);
    setPersonId("");
    setName("");
    setInstitution("");
    setType("CHECKING");
    setInitial("0");
    setIsSavings(false);
    setMode("ACCOUNT");
    setParentId("");
    setYieldRate("");
    setDeductFromParent(false);
  }

  function openNew() {
    reset();
    setOpen(true);
  }

  function openNewVault(parent?: Account) {
    reset();
    setMode("VAULT");
    setParentId(parent?.id ?? originOptions[0]?.id ?? "");
    setInstitution(parent?.institution ?? "");
    setOpen(true);
  }

  function openEdit(account: Account) {
    setEditingId(account.id);
    setPersonId(account.person_id ?? "");
    setName(account.name);
    setInstitution(account.institution ?? "");
    setType(account.type);
    setInitial(String(account.initial_balance ?? 0));
    setIsSavings(account.is_savings);
    setMode(account.parent_account_id ? "VAULT" : "ACCOUNT");
    setParentId(account.parent_account_id ?? "");
    setYieldRate(account.yield_rate ? String(account.yield_rate) : "");
    setDeductFromParent(false);
    setOpen(true);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Contas"
        description="Saldo por conta calculado a partir dos lançamentos e transferências."
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => openNewVault()}
              disabled={originOptions.length === 0}
            >
              <PiggyBank aria-hidden /> Novo cofre
            </Button>
            <Button onClick={openNew}>
              <Plus aria-hidden /> Nova conta
            </Button>
            <FormDialog
              open={open}
              onOpenChange={(value) => {
                setOpen(value);
                if (!value) reset();
              }}
              title={
                editingId
                  ? mode === "VAULT"
                    ? "Editar cofre"
                    : "Editar conta"
                  : mode === "VAULT"
                    ? "Novo cofre"
                    : "Nova conta"
              }
              description={
                mode === "VAULT"
                  ? "Cofre é o dinheiro guardado dentro de uma conta, como os cofrinhos do Mercado Pago e as caixinhas do Nubank."
                  : undefined
              }
              submitLabel={editingId ? "Salvar alterações" : "Salvar"}
              onSubmit={async () => {
                if (!name.trim()) return false;
                if (mode === "VAULT" && !parentId) {
                  toast.error("Escolha a conta onde fica o cofre.");
                  return false;
                }
                const parent = data.accounts.find((a) => a.id === parentId);
                const initialValue = parseAmountInput(initial);
                const moveFromParent = mode === "VAULT" && deductFromParent && initialValue > 0;
                const savedId = await upsert.mutateAsync({
                  ...(editingId ? { id: editingId } : {}),
                  name: name.trim(),
                  institution:
                    mode === "VAULT" ? (parent?.institution ?? null) : institution.trim() || null,
                  type: mode === "VAULT" ? "OTHER" : type,
                  initial_balance: moveFromParent ? 0 : initialValue,
                  is_savings: mode === "VAULT" ? true : isSavings,
                  parent_account_id: mode === "VAULT" ? parentId : null,
                  person_id: personId || null,
                  yield_rate: yieldRate.trim() ? parseAmountInput(yieldRate) : null,
                });
                if (moveFromParent) {
                  await transfer.mutateAsync({
                    kind: "TRANSFER",
                    nature: "ONE_TIME",
                    description: `Guardado em ${name.trim()}`,
                    amount: initialValue,
                    date: isoDate(new Date()),
                    account_id: parentId,
                    to_account_id: savedId,
                    payment_method: "TRANSFER",
                    paid: true,
                  });
                }
                reset();
                return true;
              }}
            >
              <PersonField value={personId} onChange={setPersonId} />
              <Field label="O que você está cadastrando?">
                <Select value={mode} onValueChange={(v) => setMode(v as "ACCOUNT" | "VAULT")}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ACCOUNT">Uma conta</SelectItem>
                    <SelectItem value="VAULT" disabled={originOptions.length === 0}>
                      Um cofre dentro de uma conta
                    </SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              {mode === "VAULT" ? (
                <Field label="Conta onde fica o cofre">
                  <Select value={parentId} onValueChange={setParentId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Escolha a conta" />
                    </SelectTrigger>
                    <SelectContent>
                      {originOptions.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.name}
                          {a.institution ? ` · ${a.institution}` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              ) : null}
              <Field label={mode === "VAULT" ? "Nome do cofre" : "Nome"}>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={mode === "VAULT" ? "Ex.: Viagem, Reserva de emergência" : undefined}
                  required
                />
              </Field>
              {mode === "ACCOUNT" ? (
                <>
                  <Field label="Instituição" hint="Escolha da lista ou digite outra.">
                    <Input
                      value={institution}
                      onChange={(e) => setInstitution(e.target.value)}
                      list="institution-suggestions"
                      autoComplete="off"
                    />
                    <datalist id="institution-suggestions">
                      {INSTITUTION_SUGGESTIONS.map((item) => (
                        <option key={item} value={item} />
                      ))}
                    </datalist>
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
                </>
              ) : null}
              <Field
                label={mode === "VAULT" ? "Valor já guardado no cofre" : "Saldo inicial"}
                hint={
                  mode === "VAULT"
                    ? "Depois, use Guardar e Resgatar para mover dinheiro entre a conta e o cofre."
                    : undefined
                }
              >
                <Input
                  value={initial}
                  onChange={(e) => setInitial(e.target.value)}
                  inputMode="decimal"
                />
              </Field>
              {mode === "VAULT" ? (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2">
                  <span className="text-sm">
                    Esse valor já está dentro do saldo da conta (descontar dela)
                  </span>
                  <Switch checked={deductFromParent} onCheckedChange={setDeductFromParent} />
                </div>
              ) : null}
              <Field
                label="Rendimento (% ao ano)"
                hint="Opcional. Usado para estimar quanto rende por mês. Ex.: cofrinho a 100% do CDI ≈ taxa CDI do ano."
              >
                <Input
                  value={yieldRate}
                  onChange={(e) => setYieldRate(e.target.value)}
                  inputMode="decimal"
                  placeholder="Ex.: 14,5"
                />
              </Field>
              {mode === "ACCOUNT" ? (
                <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
                  <span className="text-sm">Conta de dinheiro guardado</span>
                  <Switch checked={isSavings} onCheckedChange={setIsSavings} />
                </div>
              ) : null}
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
          <>
            {savedByInstitution.length > 0 ? (
              <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {savedByInstitution.map((row) => (
                  <div key={row.institution} className="rounded-lg border border-border p-3">
                    <p className="text-xs text-muted-foreground">
                      Total guardado · {row.institution} ({row.count}{" "}
                      {row.count === 1 ? "cofre" : "cofres"})
                    </p>
                    <p className="text-numeric text-lg font-semibold">
                      {formatCurrency(row.total)}
                    </p>
                  </div>
                ))}
              </div>
            ) : null}
            <ul className="divide-y divide-border">
              {unlinkedBalance(data.transactions) !== 0 ? (
                <li className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium">Sem conta vinculada</p>
                    <p className="text-xs text-muted-foreground">
                      Receitas e despesas já realizadas sem escolher uma conta. Recorrências só
                      entram aqui depois de marcadas como recebidas/pagas em Lançamentos.
                    </p>
                  </div>
                  <span className="text-numeric font-semibold">
                    {formatCurrency(unlinkedBalance(data.transactions))}
                  </span>
                </li>
              ) : null}
              {groups.map(({ account, vaults }) => {
                const own = accountBalance(account, data.transactions);
                const inVaults = sumMoney(vaults.map((v) => accountBalance(v, data.transactions)));
                const monthlyTotal = roundMoney(
                  monthlyYield(own, account.yield_rate) +
                    sumMoney(
                      vaults.map((v) =>
                        monthlyYield(accountBalance(v, data.transactions), v.yield_rate),
                      ),
                    ),
                );
                return (
                  <li key={account.id} className="py-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 font-medium">
                          {account.name}
                          <PersonBadge id={account.person_id} />
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {ACCOUNT_TYPE_LABEL[account.type]}
                          {account.institution ? ` · ${account.institution}` : ""}
                          {account.is_savings ? " · guardado" : ""}
                          {monthlyYield(own, account.yield_rate) > 0
                            ? ` · rende ≈ ${formatCurrency(monthlyYield(own, account.yield_rate))}/mês`
                            : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 sm:gap-3">
                        <span className="text-numeric font-semibold">{formatCurrency(own)}</span>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Novo cofre em ${account.name}`}
                          title="Novo cofre nesta conta"
                          onClick={() => openNewVault(account)}
                        >
                          <PiggyBank className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Editar ${account.name}`}
                          onClick={() => openEdit(account)}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <ConfirmDialog
                          title={`Excluir "${account.name}"?`}
                          description={
                            vaults.length > 0
                              ? "Os cofres dentro dela continuam existindo, mas ficam sem conta de origem. Os lançamentos ligados a ela perdem o vínculo com a conta."
                              : "Os lançamentos ligados a ela perdem o vínculo com a conta. Essa ação não pode ser desfeita."
                          }
                          onConfirm={() => remove.mutate(account.id)}
                          trigger={
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Excluir ${account.name}`}
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          }
                        />
                      </div>
                    </div>

                    {vaults.length > 0 ? (
                      <div className="mt-3 ml-3 space-y-1 border-l-2 border-border pl-4">
                        {vaults.map((vault) => {
                          const balance = accountBalance(vault, data.transactions);
                          return (
                            <div
                              key={vault.id}
                              className="flex items-center justify-between gap-3 rounded-lg py-1.5"
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                <PiggyBank className="size-4 shrink-0 text-brand" aria-hidden />
                                <span className="truncate text-sm font-medium">{vault.name}</span>
                                <PersonBadge id={vault.person_id} />
                                <Badge variant="muted">Cofre</Badge>
                                {monthlyYield(balance, vault.yield_rate) > 0 ? (
                                  <span className="hidden text-xs text-income sm:inline">
                                    rende ≈{" "}
                                    {formatCurrency(monthlyYield(balance, vault.yield_rate))}
                                    /mês · {formatPercent(Number(vault.yield_rate))} a.a.
                                  </span>
                                ) : null}
                              </div>
                              <div className="flex items-center gap-1 sm:gap-2">
                                <span className="text-numeric text-sm font-semibold">
                                  {formatCurrency(balance)}
                                </span>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-8"
                                  onClick={() => openMove(vault, "DEPOSIT")}
                                >
                                  <ArrowDownToLine aria-hidden /> Guardar
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-8"
                                  onClick={() => openMove(vault, "WITHDRAW")}
                                  disabled={balance <= 0}
                                >
                                  <ArrowUpFromLine aria-hidden /> Resgatar
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  aria-label={`Editar ${vault.name}`}
                                  onClick={() => openEdit(vault)}
                                >
                                  <Pencil className="size-4" />
                                </Button>
                                <ConfirmDialog
                                  title={`Excluir o cofre "${vault.name}"?`}
                                  description="Os lançamentos ligados a ele perdem o vínculo com o cofre. Essa ação não pode ser desfeita."
                                  onConfirm={() => remove.mutate(vault.id)}
                                  trigger={
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      aria-label={`Excluir ${vault.name}`}
                                    >
                                      <Trash2 className="size-4" />
                                    </Button>
                                  }
                                />
                              </div>
                            </div>
                          );
                        })}
                        <p className="pt-1 text-xs text-muted-foreground">
                          Na conta {formatCurrency(own)} · Em cofres {formatCurrency(inVaults)} ·
                          Total {formatCurrency(roundMoney(own + inVaults))}
                          {monthlyTotal > 0
                            ? ` · Rendimento estimado ≈ ${formatCurrency(monthlyTotal)}/mês`
                            : ""}
                        </p>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Panel>

      <FormDialog
        open={moveOpen}
        onOpenChange={setMoveOpen}
        title={moveDirection === "DEPOSIT" ? "Guardar no cofre" : "Resgatar do cofre"}
        description={
          moveVault
            ? moveDirection === "DEPOSIT"
              ? `Move dinheiro da conta para "${moveVault.name}". Vira uma transferência nos lançamentos.`
              : `Traz dinheiro de "${moveVault.name}" de volta para a conta. Vira uma transferência nos lançamentos.`
            : undefined
        }
        submitLabel={moveDirection === "DEPOSIT" ? "Guardar" : "Resgatar"}
        onSubmit={async () => {
          const value = parseAmountInput(moveAmount);
          if (!moveVault || !moveVault.parent_account_id || value <= 0) return false;
          if (moveDirection === "WITHDRAW") {
            const balance = accountBalance(moveVault, data.transactions);
            if (value > balance) {
              toast.error(`O cofre tem só ${formatCurrency(balance)}.`);
              return false;
            }
          }
          const deposit = moveDirection === "DEPOSIT";
          await transfer.mutateAsync({
            kind: "TRANSFER",
            nature: "ONE_TIME",
            description: `${deposit ? "Guardar em" : "Resgatar de"} ${moveVault.name}`,
            amount: value,
            date: moveDate,
            account_id: deposit ? moveVault.parent_account_id : moveVault.id,
            to_account_id: deposit ? moveVault.id : moveVault.parent_account_id,
            payment_method: "TRANSFER",
            paid: true,
          });
          return true;
        }}
      >
        <Field label="Valor">
          <Input
            value={moveAmount}
            onChange={(e) => setMoveAmount(e.target.value)}
            inputMode="decimal"
            placeholder="0,00"
            required
          />
        </Field>
        <Field label="Data">
          <Input type="date" value={moveDate} onChange={(e) => setMoveDate(e.target.value)} />
        </Field>
      </FormDialog>
    </div>
  );
}
