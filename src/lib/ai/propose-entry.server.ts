import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { Database } from "@/integrations/supabase/types";

type Client = SupabaseClient<Database>;

export const proposalInput = z.object({
  kind: z.enum(["INCOME", "EXPENSE", "TRANSFER"]).describe("Receita, despesa ou transferência."),
  description: z.string().min(1).describe("Descrição curta, ex.: 'Mercado Extra'."),
  amount: z.number().positive().describe("Valor em reais, positivo, ex.: 45.9."),
  date: z
    .string()
    .nullable()
    .describe(
      'Data "aaaa-mm-dd". Use null para hoje. Resolva "ontem", "dia 5" etc. pela data de hoje.',
    ),
  category: z
    .string()
    .nullable()
    .describe(
      "Nome da categoria ou subcategoria do usuário que melhor se encaixa. null em transferências.",
    ),
  account: z
    .string()
    .nullable()
    .describe("Nome da conta (origem, nas transferências). null se não souber."),
  to_account: z.string().nullable().describe("Conta de destino, apenas para transferências."),
  card: z.string().nullable().describe("Nome do cartão, se foi no crédito. null caso contrário."),
  payment_method: z
    .enum(["CASH", "DEBIT", "CREDIT", "PIX", "TRANSFER", "BOLETO", "OTHER"])
    .describe("Forma de pagamento. CREDIT quando for no cartão de crédito."),
  notes: z.string().nullable().describe("Observação opcional."),
});

export type ProposalInput = z.infer<typeof proposalInput>;

function norm(value: string) {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

function findByName<T extends { name: string }>(rows: T[], wanted: string | null): T | null {
  if (!wanted) return null;
  const target = norm(wanted);
  if (!target) return null;
  return (
    rows.find((row) => norm(row.name) === target) ??
    rows.find((row) => norm(row.name).includes(target) || target.includes(norm(row.name))) ??
    null
  );
}

const isoDate = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Resolves names given by the model to the user's own categories, accounts and
 * cards (RLS applies) and returns a proposal. Nothing is written here: the app
 * shows the proposal and only saves after the user confirms.
 */
export async function buildProposal(supabase: Client, input: ProposalInput, today: string) {
  const [categories, accounts, cards] = await Promise.all([
    supabase.from("categories").select("id,name,kind,parent_id,archived"),
    supabase.from("accounts").select("id,name,archived"),
    supabase.from("cards").select("id,name,archived"),
  ]);
  if (categories.error || accounts.error || cards.error) {
    throw new Error("Não consegui ler suas categorias e contas.");
  }

  const cat = findByName(
    (categories.data ?? []).filter((c) => !c.archived && c.kind === input.kind),
    input.category,
  );
  const account = findByName(
    (accounts.data ?? []).filter((a) => !a.archived),
    input.account,
  );
  const toAccount =
    input.kind === "TRANSFER"
      ? findByName(
          (accounts.data ?? []).filter((a) => !a.archived),
          input.to_account,
        )
      : null;
  const card = findByName(
    (cards.data ?? []).filter((c) => !c.archived),
    input.card,
  );

  const parent = cat?.parent_id
    ? (categories.data ?? []).find((c) => c.id === cat.parent_id)
    : null;

  const warnings: string[] = [];
  if (input.kind !== "TRANSFER" && !cat) warnings.push("Categoria não identificada.");
  if (input.kind === "TRANSFER" && (!account || !toAccount)) {
    warnings.push("Informe as contas de origem e destino da transferência.");
  }
  if (input.card && !card) warnings.push(`Cartão "${input.card}" não encontrado.`);

  return {
    proposal: {
      kind: input.kind,
      description: input.description.trim(),
      amount: Math.round(input.amount * 100) / 100,
      date: input.date && isoDate.test(input.date) ? input.date : today,
      category_id: cat?.id ?? null,
      category_label: cat ? (parent ? `${parent.name} › ${cat.name}` : cat.name) : null,
      account_id: account?.id ?? null,
      account_label: account?.name ?? null,
      to_account_id: toAccount?.id ?? null,
      to_account_label: toAccount?.name ?? null,
      card_id: card?.id ?? null,
      card_label: card?.name ?? null,
      payment_method: card ? ("CREDIT" as const) : input.payment_method,
      notes: input.notes?.trim() || null,
    },
    warnings,
    opcoes: {
      categorias: (categories.data ?? [])
        .filter((c) => !c.archived && c.kind === input.kind)
        .map((c) => c.name),
      contas: (accounts.data ?? []).filter((a) => !a.archived).map((a) => a.name),
      cartoes: (cards.data ?? []).filter((c) => !c.archived).map((c) => c.name),
    },
  };
}
