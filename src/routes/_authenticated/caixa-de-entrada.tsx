import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Check, Inbox, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/ui-kit/page-header";
import { EmptyState, Panel } from "@/components/ui-kit/panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { usePeople } from "@/lib/api/people";
import { qk, useAccounts, useCards, useCategories } from "@/lib/api/queries";
import { formatDate } from "@/lib/finance/dates";
import { formatCurrency } from "@/lib/finance/money";
import {
  sheetKeys,
  useInbox,
  useSheetConnection,
  useSyncSheet,
  type InboxEntry,
} from "@/lib/sheets/use-sheets";

export const Route = createFileRoute("/_authenticated/caixa-de-entrada")({
  head: () => ({ meta: [{ title: "Caixa de entrada — SaasFin" }] }),
  component: InboxPage,
});

const norm = (value: string | null | undefined) =>
  (value ?? "").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

function InboxPage() {
  const queryClient = useQueryClient();
  const inbox = useInbox();
  const connection = useSheetConnection();
  const sync = useSyncSheet();
  const categories = useCategories();
  const accounts = useAccounts();
  const cards = useCards();
  const { people } = usePeople();
  const [busy, setBusy] = useState<string | null>(null);

  function resolve(entry: InboxEntry) {
    const category = (categories.data ?? []).find(
      (c) => norm(c.name) === norm(entry.category_name) && c.kind === entry.kind,
    );
    const card = (cards.data ?? []).find((c) => norm(c.name) === norm(entry.account_name));
    const account = (accounts.data ?? []).find((a) => norm(a.name) === norm(entry.account_name));
    const person = people.find((p) => norm(p.name) === norm(entry.person_name));
    const notes: string[] = [];
    if (entry.category_name && !category)
      notes.push(`categoria "${entry.category_name}" não encontrada`);
    if (entry.account_name && !card && !account)
      notes.push(`conta/cartão "${entry.account_name}" não encontrado`);
    if (entry.person_name && !person) notes.push(`pessoa "${entry.person_name}" não encontrada`);
    return { category, card, account, person, notes };
  }

  async function setStatus(id: string, status: "approved" | "rejected") {
    const { error } = await supabase
      .from("inbox_entries" as never)
      .update({ status } as never)
      .eq("id", id);
    if (error) throw new Error(error.message);
  }

  async function approve(entry: InboxEntry) {
    const { category, card, account, person } = resolve(entry);
    const { error } = await supabase.from("transactions").insert({
      kind: entry.kind,
      nature: "ONE_TIME",
      description: entry.description,
      amount: entry.amount,
      date: entry.entry_date,
      category_id: category?.id ?? null,
      account_id: card ? null : (account?.id ?? null),
      card_id: card?.id ?? null,
      payment_method: card ? "CREDIT" : "PIX",
      paid: !card,
      person_id: person?.id ?? null,
    } as never);
    if (error) throw new Error(error.message);
    await setStatus(entry.id, "approved");
  }

  async function run(key: string, task: () => Promise<void>, message: string) {
    setBusy(key);
    try {
      await task();
      toast.success(message);
    } catch (error) {
      toast.error(
        /row-level security/i.test(String(error))
          ? "Você tem acesso somente leitura nesta conta."
          : error instanceof Error
            ? error.message
            : "Não consegui concluir.",
      );
    } finally {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: sheetKeys.inbox }),
        queryClient.invalidateQueries({ queryKey: qk.transactions }),
      ]);
      setBusy(null);
    }
  }

  const entries = inbox.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Caixa de entrada"
        description="Lançamentos vindos da planilha, aguardando a sua confirmação."
        actions={
          <>
            {connection.data ? (
              <Button variant="outline" onClick={() => sync.mutate()} disabled={sync.isPending}>
                <RefreshCw aria-hidden /> Sincronizar
              </Button>
            ) : null}
            <Button
              disabled={entries.length === 0 || busy !== null}
              onClick={() =>
                void run(
                  "all",
                  async () => {
                    for (const entry of entries) await approve(entry);
                  },
                  "Todos aprovados",
                )
              }
            >
              <Check aria-hidden /> Aprovar tudo
            </Button>
          </>
        }
      />
      <Panel title={`Aguardando (${entries.length})`}>
        {entries.length === 0 ? (
          <EmptyState
            icon={Inbox}
            message={
              connection.data
                ? "Nada aguardando. Quando entrar algo novo na planilha, aparece aqui."
                : "Conecte uma planilha em Configurações para receber lançamentos aqui."
            }
          />
        ) : (
          <ul className="divide-y divide-border">
            {entries.map((entry) => {
              const info = resolve(entry);
              return (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-medium">
                      {entry.description}
                      <Badge variant={entry.kind === "INCOME" ? "success" : "muted"}>
                        {entry.kind === "INCOME" ? "Receita" : "Despesa"}
                      </Badge>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(entry.entry_date)}
                      {entry.category_name ? ` · ${entry.category_name}` : ""}
                      {entry.account_name ? ` · ${entry.account_name}` : ""}
                      {entry.person_name ? ` · ${entry.person_name}` : ""}
                    </p>
                    {info.notes.length > 0 ? (
                      <p className="text-xs text-warning-soft-foreground">
                        Atenção: {info.notes.join("; ")}. Entra sem esse campo; ajuste depois em
                        Lançamentos.
                      </p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={
                        entry.kind === "INCOME"
                          ? "text-numeric font-semibold text-income"
                          : "text-numeric font-semibold"
                      }
                    >
                      {entry.kind === "INCOME" ? "+" : "-"}
                      {formatCurrency(entry.amount)}
                    </span>
                    <Button
                      size="sm"
                      disabled={busy !== null}
                      onClick={() => void run(entry.id, () => approve(entry), "Lançamento criado")}
                    >
                      <Check aria-hidden /> Aprovar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy !== null}
                      onClick={() =>
                        void run(entry.id, () => setStatus(entry.id, "rejected"), "Descartado")
                      }
                    >
                      <X aria-hidden /> Descartar
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
      {!connection.data ? (
        <p className="text-sm text-muted-foreground">
          <Link to="/configuracoes" className="underline underline-offset-4">
            Ir para Configurações
          </Link>{" "}
          para conectar a planilha.
        </p>
      ) : null}
    </div>
  );
}
