import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  PROOF_CELL,
  SHEET_HEADERS,
  SHEET_LAST_COLUMN,
  SHEET_NAME,
  STATUS_IN_INBOX,
} from "./sheet-template";

export interface SheetStatus {
  configured: boolean;
  serviceEmail: string;
  /** Código para colar na célula J1 da aba Lançamentos. */
  proofCode: string;
}

export interface SyncResult {
  imported: number;
  errors: number;
  skipped: number;
}

const MAX_ROWS = 300;

function spreadsheetId(url: string): string | null {
  const match = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,})/);
  if (match?.[1]) return match[1];
  return /^[a-zA-Z0-9_-]{30,}$/.test(url.trim()) ? url.trim() : null;
}

function parseDate(raw: string): string | null {
  const text = raw.trim();
  let y: number, m: number, d: number;
  let match = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (match) {
    d = Number(match[1]);
    m = Number(match[2]);
    y = Number(match[3]);
  } else {
    match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return null;
    y = Number(match[1]);
    m = Number(match[2]);
    d = Number(match[3]);
  }
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) {
    return null;
  }
  if (y < 2000 || y > 2100) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function parseAmount(raw: string): number | null {
  let text = raw.replace(/[^\d.,-]/g, "");
  if (!text || text === "-") return null;
  const lastComma = text.lastIndexOf(",");
  const lastDot = text.lastIndexOf(".");
  if (lastComma > lastDot) text = text.replace(/\./g, "").replace(",", ".");
  else if (lastDot > lastComma && lastComma !== -1) text = text.replace(/,/g, "");
  else if (lastComma !== -1) text = text.replace(",", ".");
  const value = Math.abs(Number(text));
  if (!Number.isFinite(value) || value <= 0 || value > 10_000_000) return null;
  return Math.round(value * 100) / 100;
}

function parseKind(raw: string): "INCOME" | "EXPENSE" | null {
  const text = raw.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  if (["despesa", "gasto", "saida", "d"].includes(text)) return "EXPENSE";
  if (["receita", "entrada", "ganho", "r"].includes(text)) return "INCOME";
  return null;
}

const clean = (value: string | undefined, max: number) => (value ?? "").trim().slice(0, max);

export const getSheetStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<SheetStatus> => {
    const { serviceAccount, proofCode } = await import("./google.server");
    const account = serviceAccount();
    const { data } = await context.supabase.rpc("active_workspace" as never);
    return {
      configured: account.configured,
      serviceEmail: account.email,
      proofCode: account.configured && data ? proofCode(String(data)) : "",
    };
  });

/** Só quem pode editar mexe na planilha; o limite de uso protege a cota do Google. */
async function guard(
  supabase: { rpc: (fn: never, args?: never) => PromiseLike<{ data: unknown }> },
  bucket: string,
  max: number,
) {
  const { data: canWrite } = await supabase.rpc("can_write_workspace" as never);
  if (canWrite !== true) throw new Error("Você tem acesso somente leitura nesta conta.");
  const { enforceRateLimit } = await import("@/lib/security/rate-limit.server");
  await enforceRateLimit(supabase as never, bucket, max, 3600);
}

async function checkProof(
  supabase: { rpc: (fn: never, args?: never) => PromiseLike<{ data: unknown }> },
  rows: string[][],
) {
  const { proofCode } = await import("./google.server");
  const { data: workspace } = await supabase.rpc("active_workspace" as never);
  const expected = proofCode(String(workspace));
  if ((rows[0]?.[9] ?? "").trim() !== expected) {
    throw new Error(
      `Para provar que a planilha é sua, cole este código na célula ${PROOF_CELL} da aba "${SHEET_NAME}": ${expected}`,
    );
  }
}

export const connectSheet = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ url: z.string().min(10).max(500) }).parse(data))
  .handler(async ({ data, context }) => {
    const id = spreadsheetId(data.url);
    if (!id) throw new Error("Esse não parece um link de planilha do Google.");
    await guard(context.supabase as never, "sheet-connect", 15);
    const google = await import("./google.server");

    // Nada é escrito na planilha antes de provar que ela é sua (código na célula J1).
    const titles = await google.sheetTitles(id);
    if (!titles.includes(SHEET_NAME)) {
      throw new Error(
        `Crie na planilha uma aba chamada "${SHEET_NAME}" e cole o código de verificação na célula ${PROOF_CELL}.`,
      );
    }
    const rows = await google.readRows(id, SHEET_NAME);
    await checkProof(context.supabase as never, rows);

    const header = (rows[0] ?? []).slice(0, SHEET_HEADERS.length).map((cell) => cell.trim());
    if (header.every((cell) => !cell)) {
      await google.writeCells(id, SHEET_NAME, [
        { range: `A1:${SHEET_LAST_COLUMN}1`, values: [SHEET_HEADERS] },
      ]);
    } else {
      const wrong = SHEET_HEADERS.filter((name, index) => header[index] !== name);
      if (wrong.length > 0) {
        throw new Error(
          `A aba "${SHEET_NAME}" está fora do modelo. Confira as colunas: ${wrong.join(", ")}.`,
        );
      }
    }

    const { error } = await context.supabase
      .from("sheet_connections" as never)
      .upsert({ spreadsheet_id: id, sheet_name: SHEET_NAME, last_error: null } as never, {
        onConflict: "user_id",
      });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const disconnectSheet = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { error } = await context.supabase
      .from("sheet_connections" as never)
      .delete()
      .not("id", "is", null);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const syncSheet = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<SyncResult> => {
    const { createHash } = await import("node:crypto");
    const google = await import("./google.server");
    await guard(context.supabase as never, "sheet-sync", 40);

    const { data: connection, error: connError } = await context.supabase
      .from("sheet_connections" as never)
      .select("id,spreadsheet_id,sheet_name")
      .maybeSingle();
    if (connError) throw new Error(connError.message);
    const conn = connection as unknown as {
      id: string;
      spreadsheet_id: string;
      sheet_name: string;
    } | null;
    if (!conn) throw new Error("Nenhuma planilha conectada.");

    const touch = (last_error: string | null) =>
      context.supabase
        .from("sheet_connections" as never)
        .update({ last_sync_at: new Date().toISOString(), last_error } as never)
        .eq("id", conn.id);

    try {
      const rows = await google.readRows(conn.spreadsheet_id, conn.sheet_name);
      const header = (rows[0] ?? []).map((cell) => cell.trim());
      const wrong = SHEET_HEADERS.filter((name, index) => header[index] !== name);
      if (wrong.length > 0) {
        throw new Error(`Cabeçalho fora do modelo: ${wrong.join(", ")}.`);
      }
      await checkProof(context.supabase as never, rows);

      const result: SyncResult = { imported: 0, errors: 0, skipped: 0 };
      const entries: Record<string, unknown>[] = [];
      const statusWrites: { range: string; values: string[][] }[] = [];

      for (let index = 1; index < rows.length && index <= MAX_ROWS; index++) {
        const row = rows[index] ?? [];
        const status = clean(row[7], 120);
        const rowNumber = index + 1;
        if (row.slice(0, 7).every((cell) => !cell?.trim())) continue;
        if (status && !status.startsWith("Erro")) {
          result.skipped++;
          continue;
        }

        const date = parseDate(row[0] ?? "");
        const description = clean(row[1], 120);
        const amount = parseAmount(row[2] ?? "");
        const kind = parseKind(row[3] ?? "");
        const problem = !date
          ? "Data inválida (use dd/mm/aaaa)"
          : !description
            ? "Descrição vazia"
            : !amount
              ? "Valor inválido"
              : !kind
                ? "Tipo deve ser Despesa ou Receita"
                : null;
        if (problem || !date || !amount || !kind) {
          result.errors++;
          statusWrites.push({ range: `H${rowNumber}`, values: [[`Erro: ${problem}`]] });
          continue;
        }

        const hash = createHash("sha256")
          .update([conn.spreadsheet_id, rowNumber, ...row.slice(0, 7)].join("|"))
          .digest("hex");
        entries.push({
          row_number: rowNumber,
          row_hash: hash,
          entry_date: date,
          description,
          amount,
          kind,
          category_name: clean(row[4], 80) || null,
          account_name: clean(row[5], 80) || null,
          person_name: clean(row[6], 80) || null,
        });
        statusWrites.push({ range: `H${rowNumber}`, values: [[STATUS_IN_INBOX]] });
        result.imported++;
      }

      if (entries.length > 0) {
        const { error } = await context.supabase
          .from("inbox_entries" as never)
          .upsert(entries as never, { onConflict: "user_id,row_hash", ignoreDuplicates: true });
        if (error) throw new Error(error.message);
      }
      await google.writeCells(conn.spreadsheet_id, conn.sheet_name, statusWrites);
      await touch(null);
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Falha ao sincronizar.";
      await touch(message);
      throw new Error(message);
    }
  });
