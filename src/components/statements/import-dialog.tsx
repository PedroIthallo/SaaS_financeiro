import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { FileUp, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Field } from "@/components/ui-kit/form-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { qk, useAccounts, useCards, useCategories, useTransactions } from "@/lib/api/queries";
import { formatDate } from "@/lib/finance/dates";
import { formatCurrency } from "@/lib/finance/money";
import { findDuplicates, suggestCategories } from "@/lib/statements/classify";
import {
  fileKind,
  parseStatementFile,
  StatementError,
  type StatementRow,
} from "@/lib/statements/parse";
import { classifyDescriptions, parseStatementPdf } from "@/lib/statements/statements.functions";
import { sheetKeys } from "@/lib/sheets/use-sheets";

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Não consegui ler o arquivo."));
    reader.readAsDataURL(file);
  });
}

async function sha256(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const CHUNK = 150;

export function StatementImportDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const accounts = useAccounts();
  const cards = useCards();
  const categories = useCategories();
  const transactions = useTransactions("all");

  const [target, setTarget] = useState(""); // "acc:<id>" | "card:<id>"
  const [flip, setFlip] = useState(false);
  const [rows, setRows] = useState<StatementRow[] | null>(null);
  const [fileName, setFileName] = useState("");
  const [reading, setReading] = useState(false);
  const [sending, setSending] = useState(false);

  const [kind, id] = target.split(":");
  const isCard = kind === "card";
  const accountId = kind === "acc" ? (id ?? null) : null;
  const cardId = kind === "card" ? (id ?? null) : null;

  function reset() {
    setRows(null);
    setFileName("");
    setReading(false);
    setSending(false);
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    setReading(true);
    setRows(null);
    try {
      const type = fileKind(file);
      if (!type) throw new StatementError("Use um arquivo OFX, CSV ou PDF.");
      let parsed: StatementRow[];
      if (type === "pdf") {
        if (file.size > 5 * 1024 * 1024) throw new StatementError("O arquivo passa de 5 MB.");
        parsed = await parseStatementPdf({ data: { fileData: await readAsDataUrl(file) } });
      } else {
        parsed = await parseStatementFile(file);
      }
      setRows(parsed);
      setFileName(file.name);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não consegui ler o arquivo.");
    } finally {
      setReading(false);
    }
  }

  const signed = (row: StatementRow) => (flip ? -row.amount : row.amount);

  async function send() {
    if (!rows || !target) return;
    setSending(true);
    try {
      const cats = categories.data ?? [];
      const prepared = rows.map((row) => ({
        row,
        kind: (signed(row) < 0 ? "EXPENSE" : "INCOME") as "EXPENSE" | "INCOME",
      }));

      // 1) histórico e regras
      const suggestions = suggestCategories(
        prepared.map((p) => ({ description: p.row.description, kind: p.kind })),
        cats,
        transactions.data ?? [],
      );

      // 2) IA só para o que sobrou (envia só descrição e nomes das categorias)
      const pending = suggestions
        .map((s, index) => ({ s, index }))
        .filter(({ s }) => !s.categoryId)
        .map(({ index }) => index);
      const aiResult = new Map<number, string>();
      for (let start = 0; start < pending.length; start += CHUNK) {
        const slice = pending.slice(start, start + CHUNK);
        try {
          const result = await classifyDescriptions({
            data: {
              items: slice.map((index) => ({
                i: index,
                d: prepared[index]!.row.description,
                kind: prepared[index]!.kind,
              })),
              categories: cats.map((c) => ({
                id: c.id,
                name: c.name,
                kind: c.kind as "INCOME" | "EXPENSE",
              })),
            },
          });
          for (const [key, value] of Object.entries(result)) aiResult.set(Number(key), value);
        } catch {
          break; // sem IA ou limite atingido: segue só com histórico e regras
        }
      }

      // 3) possíveis duplicados
      const dup = findDuplicates(
        prepared.map((p) => ({ ...p.row, amount: signed(p.row) })),
        transactions.data ?? [],
        { accountId, cardId },
      );

      // 4) linhas para a Caixa de entrada (o hash impede importar o mesmo arquivo duas vezes)
      const seen = new Map<string, number>();
      const payload = [];
      for (let index = 0; index < prepared.length; index++) {
        const { row, kind: entryKind } = prepared[index]!;
        const base = row.externalId
          ? `${target}|${row.externalId}`
          : `${target}|${row.date}|${Math.round(row.amount * 100)}|${row.description}`;
        const n = (seen.get(base) ?? 0) + 1;
        seen.set(base, n);
        const suggestion = suggestions[index]!;
        const aiCategory = aiResult.get(index);
        payload.push({
          source: "statement",
          row_hash: await sha256(`statement|${base}|${n}`),
          entry_date: row.date,
          description: row.description,
          amount: Math.round(Math.abs(row.amount) * 100) / 100,
          kind: entryKind,
          account_id: accountId,
          card_id: cardId,
          category_id: suggestion.categoryId ?? aiCategory ?? null,
          suggestion: suggestion.categoryId ? suggestion.source : aiCategory ? "ai" : null,
          possible_duplicate: dup[index] ?? false,
        });
      }

      let inserted = 0;
      for (let start = 0; start < payload.length; start += 200) {
        const { data, error } = await supabase
          .from("inbox_entries" as never)
          .upsert(payload.slice(start, start + 200) as never, {
            onConflict: "user_id,row_hash",
            ignoreDuplicates: true,
          })
          .select("id");
        if (error) throw new Error(error.message);
        inserted += (data as unknown[] | null)?.length ?? 0;
      }

      await queryClient.invalidateQueries({ queryKey: sheetKeys.inbox });
      await queryClient.invalidateQueries({ queryKey: qk.transactions });
      const skipped = payload.length - inserted;
      toast.success(
        `${inserted} lançamento(s) na Caixa de entrada${skipped > 0 ? ` · ${skipped} já tinham sido importados` : ""}`,
      );
      reset();
      onOpenChange(false);
    } catch (error) {
      toast.error(
        /row-level security/i.test(String(error))
          ? "Você tem acesso somente leitura nesta conta."
          : error instanceof Error
            ? error.message
            : "Não consegui importar.",
      );
      setSending(false);
    }
  }

  const income = rows?.filter((r) => signed(r) > 0).reduce((s, r) => s + signed(r), 0) ?? 0;
  const expense = rows?.filter((r) => signed(r) < 0).reduce((s, r) => s - signed(r), 0) ?? 0;
  const dates = rows?.map((r) => r.date).sort() ?? [];

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (sending) return;
        if (!value) reset();
        onOpenChange(value);
      }}
    >
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Importar extrato</DialogTitle>
          <DialogDescription>
            Envie o extrato da conta ou a fatura do cartão (OFX, CSV ou PDF). O app lê as
            movimentações, sugere a categoria e você confirma cada uma na Caixa de entrada.
          </DialogDescription>
        </DialogHeader>

        <Field label="De qual conta ou cartão é o extrato?">
          <Select
            value={target}
            onValueChange={(value) => {
              setTarget(value);
              setFlip(value.startsWith("card:"));
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Escolha" />
            </SelectTrigger>
            <SelectContent>
              {(accounts.data ?? [])
                .filter((a) => !a.archived)
                .map((a) => (
                  <SelectItem key={a.id} value={`acc:${a.id}`}>
                    Conta · {a.name}
                  </SelectItem>
                ))}
              {(cards.data ?? [])
                .filter((c) => !c.archived)
                .map((c) => (
                  <SelectItem key={c.id} value={`card:${c.id}`}>
                    Cartão · {c.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </Field>

        {isCard ? (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={flip}
              onChange={(e) => setFlip(e.target.checked)}
              className="size-4"
            />
            Nesta fatura os gastos aparecem como valores positivos
          </label>
        ) : null}

        <Field
          label="Arquivo do extrato"
          hint="OFX e CSV são lidos no seu navegador. PDF é lido por IA (o arquivo é enviado ao provedor de IA só para essa leitura). Até 5 MB."
        >
          <input
            type="file"
            accept=".ofx,.qfx,.csv,.txt,.pdf,application/pdf"
            disabled={!target || reading || sending}
            onChange={(e) => void onFile(e.target.files?.[0])}
            className="block w-full text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-muted file:px-3 file:py-1.5"
          />
        </Field>
        {!target ? (
          <p className="text-xs text-muted-foreground">Escolha a conta primeiro.</p>
        ) : null}
        {reading ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden /> Lendo o arquivo…
          </p>
        ) : null}

        {rows ? (
          <div className="space-y-3">
            <div className="rounded-lg border border-border p-3 text-sm">
              <p className="font-medium">
                {rows.length} movimentações em {fileName}
              </p>
              <p className="text-xs text-muted-foreground">
                {dates[0] ? formatDate(dates[0]) : ""} a{" "}
                {dates.length ? formatDate(dates[dates.length - 1]!) : ""} · Entradas{" "}
                {formatCurrency(income)} · Saídas {formatCurrency(expense)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Confira o sinal: se as saídas e entradas estiverem trocadas, marque ou desmarque a
                opção acima.
              </p>
            </div>
            <ul className="max-h-48 divide-y divide-border overflow-y-auto rounded-lg border border-border text-sm">
              {rows.slice(0, 8).map((row, index) => (
                <li key={index} className="flex items-center justify-between gap-3 px-3 py-1.5">
                  <span className="min-w-0 truncate">
                    <span className="text-xs text-muted-foreground">{formatDate(row.date)} · </span>
                    {row.description}
                  </span>
                  <span className={signed(row) > 0 ? "text-numeric text-income" : "text-numeric"}>
                    {formatCurrency(signed(row))}
                  </span>
                </li>
              ))}
              {rows.length > 8 ? (
                <li className="px-3 py-1.5 text-xs text-muted-foreground">
                  … e mais {rows.length - 8}
                </li>
              ) : null}
            </ul>
            <div className="flex justify-end gap-3">
              <Button variant="outline" onClick={reset} disabled={sending}>
                Trocar arquivo
              </Button>
              <Button onClick={() => void send()} disabled={sending}>
                {sending ? (
                  <Loader2 className="animate-spin" aria-hidden />
                ) : (
                  <FileUp aria-hidden />
                )}
                Enviar para a Caixa de entrada
              </Button>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
