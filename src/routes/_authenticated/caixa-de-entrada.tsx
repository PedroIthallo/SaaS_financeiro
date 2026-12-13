import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Check, FileUp, Inbox, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";

import { StatementImportDialog } from "@/components/statements/import-dialog";
import { PageHeader } from "@/components/ui-kit/page-header";
import { EmptyState, Panel } from "@/components/ui-kit/panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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

const NONE = "__none";
const SUGGESTION_LABEL = { history: "do seu histórico", rule: "por regra", ai: "por IA" } as const;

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
  const [importOpen, setImportOpen] = useState(false);

  const options = useMemo(() => {
    const all = categories.data ?? [];
    const label = (c: (typeof all)[number]) => {
      const parent = c.parent_id ? all.find((p) => p.id === c.parent_id) : undefined;
      return parent ? `${parent.name} › ${c.name}` : c.name;
    };
    const build = (kind: string) =>
      all
        .filter((c) => c.kind === kind)
        .map((c) => ({ id: c.id, label: label(c) }))
        .sort((a, b) => a.label.localeCompare(b.label));
    return { INCOME: build("INCOME"), EXPENSE: build("EXPENSE") };
  }, [categories.data]);

  function resolve(entry: InboxEntry) {
    const category = entry.category_id
      ? (categories.data ?? []).find((c) => c.id === entry.category_id)
      : (categories.data ?? []).find(
          (c) => norm(c.name) === norm(entry.category_name) && c.kind === entry.kind,
        );
    const card = entry.card_id
      ? (cards.data ?? []).find((c) => c.id === entry.card_id)
      : (cards.data ?? []).find((c) => norm(c.name) === norm(entry.account_name));
    const account = entry.account_id
      ? (accounts.data ?? []).find((a) => a.id === entry.account_id)
      : (accounts.data ?? []).find((a) => norm(a.name) === norm(entry.account_name));
    const person = people.find((p) => norm(p.name) === norm(entry.person_name));
    const notes: string[] = [];
    if (entry.category_name && !category)
      notes.push(`categoria "${entry.category_name}" não encontrada`);
    if (entry.account_name && !card && !account)
      notes.push(`conta/cartão "${entry.account_name}" não encontrado`);
    if (entry.person_name && !person) notes.push(`pessoa "${entry.person_name}" não encontrada`);
    return { category, card, account, person, notes };
  }

  async function patch(id: string, values: Record<string, unknown>) {
    const { error } = await supabase
      .from("inbox_entries" as never)
      .update(values as never)
      .eq("id", id);
    if (error) throw new Error(error.message);
  }

  const setStatus = (id: string, status: "approved" | "rejected") => patch(id, { status });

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
  const duplicates = entries.filter((e) => e.possible_duplicate);
  const regular = entries.filter((e) => !e.possible_duplicate);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Caixa de entrada"
        description="Lançamentos vindos de extratos e da planilha, aguardando a sua confirmação."
        actions={
          <>
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <FileUp aria-hidden /> Importar extrato
            </Button>
            {connection.data ? (
              <Button variant="outline" onClick={() => sync.mutate()} disabled={sync.isPending}>
                <RefreshCw aria-hidden /> Sincronizar planilha
              </Button>
            ) : null}
            <Button
              disabled={regular.length === 0 || busy !== null}
              onClick={() =>
                void run(
                  "all",
                  async () => {
                    for (const entry of regular) await approve(entry);
                  },
                  `${regular.length} aprovado(s)`,
                )
              }
            >
              <Check aria-hidden /> Aprovar tudo{duplicates.length ? " (sem duplicados)" : ""}
            </Button>
          </>
        }
      />
      <StatementImportDialog open={importOpen} onOpenChange={setImportOpen} />

      {duplicates.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/60 p-3 text-sm">
          <p>
            {duplicates.length} movimentação(ões) parecem já estar lançadas (mesmo valor e data
            próxima). Confira abaixo antes de aprovar.
          </p>
          <Button
            size="sm"
            variant="outline"
            disabled={busy !== null}
            onClick={() =>
              void run(
                "dups",
                async () => {
                  for (const entry of duplicates) await setStatus(entry.id, "rejected");
                },
                "Duplicados descartados",
              )
            }
          >
            <X aria-hidden /> Descartar duplicados
          </Button>
        </div>
      ) : null}

      <Panel title={`Aguardando (${entries.length})`}>
        {entries.length === 0 ? (
          <EmptyState
            icon={Inbox}
            message="Nada aguardando. Importe um extrato ou conecte uma planilha em Configurações."
          />
        ) : (
          <ul className="space-y-3">
            {entries.map((entry) => {
              const info = resolve(entry);
              const list = options[entry.kind];
              const target = info.card ? `Cartão ${info.card.name}` : info.account?.name;
              return (
                <li
                  key={entry.id}
                  className="space-y-3 rounded-3xl border border-border bg-background/60 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 font-medium">
                        {entry.description}
                        <Badge variant={entry.kind === "INCOME" ? "success" : "muted"}>
                          {entry.kind === "INCOME" ? "Receita" : "Despesa"}
                        </Badge>
                        {entry.source === "statement" ? (
                          <Badge variant="info">Extrato</Badge>
                        ) : null}
                        {entry.possible_duplicate ? (
                          <Badge variant="warning">Possível duplicado</Badge>
                        ) : null}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatDate(entry.entry_date)}
                        {target ? ` · ${target}` : ""}
                        {entry.person_name ? ` · ${entry.person_name}` : ""}
                      </p>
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
                        onClick={() =>
                          void run(entry.id, () => approve(entry), "Lançamento criado")
                        }
                      >
                        <Check aria-hidden /> Certo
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
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Select
                      value={info.category?.id ?? NONE}
                      onValueChange={(value) =>
                        void run(
                          entry.id,
                          () =>
                            patch(entry.id, {
                              category_id: value === NONE ? null : value,
                              suggestion: null,
                            }),
                          "Categoria atualizada",
                        )
                      }
                    >
                      <SelectTrigger className="h-8 w-64 text-xs">
                        <SelectValue placeholder="Categoria" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE}>Sem categoria</SelectItem>
                        {list.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {entry.suggestion ? (
                      <span className="text-xs text-muted-foreground">
                        Sugerida {SUGGESTION_LABEL[entry.suggestion]}: confira
                      </span>
                    ) : null}
                    {info.notes.length > 0 ? (
                      <span className="text-xs text-warning-soft-foreground">
                        Atenção: {info.notes.join("; ")}. Entra sem esse campo.
                      </span>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
      {!connection.data && entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          <Link to="/configuracoes" className="underline underline-offset-4">
            Ir para Configurações
          </Link>{" "}
          para conectar uma planilha.
        </p>
      ) : null}
    </div>
  );
}
