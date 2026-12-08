import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";

type Client = SupabaseClient<Database>;

function isNewApiKey(value: string) {
  return value.startsWith("sb_publishable_") || value.startsWith("sb_secret_");
}

/** Supabase client acting as the signed-in user (RLS applies). */
export function createUserClient(token: string): Client {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("Backend não configurado.");

  return createClient<Database>(url, key, {
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (isNewApiKey(key) && headers.get("Authorization") === `Bearer ${key}`) {
          headers.delete("Authorization");
        }
        headers.set("apikey", key);
        headers.set("Authorization", `Bearer ${token}`);
        return fetch(input, { ...init, headers });
      },
    },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

const money = (value: number | string | null | undefined) =>
  Number((Number(value ?? 0) || 0).toFixed(2));

function monthRange(month: string) {
  const [yearPart, monthPart] = month.split("-");
  const year = Number(yearPart);
  const monthIndex = Number(monthPart);
  const from = new Date(Date.UTC(year, monthIndex - 1, 1));
  const to = new Date(Date.UTC(year, monthIndex, 0));
  return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
}

export function currentMonth(): string {
  return new Date().toISOString().slice(0, 7);
}

/**
 * Reads the user's finance data for a month and returns a compact,
 * already-converted-to-reais snapshot for the assistant.
 */
export async function buildFinanceSnapshot(supabase: Client, month: string) {
  const { from, to } = monthRange(month);

  const [categories, accounts, cards, goals, budgets, investments, recurring, monthTx, allTx] =
    await Promise.all([
      supabase.from("categories").select("id,name,kind,parent_id"),
      supabase
        .from("accounts")
        .select("id,name,type,institution,initial_balance,is_savings,archived"),
      supabase
        .from("cards")
        .select("id,name,institution,credit_limit,closing_day,due_day,archived"),
      supabase.from("goals").select("id,name,target_amount,current_amount,deadline,status"),
      supabase.from("budgets").select("category_id,limit_amount,month").eq("month", `${month}-01`),
      supabase.from("investments").select("id,name,type,quantity,avg_price,current_price"),
      supabase
        .from("recurring_rules")
        .select("id,description,kind,amount,frequency,day_of_month,paused"),
      supabase
        .from("transactions")
        .select(
          "id,date,description,amount,kind,nature,paid,payment_method,category_id,account_id,card_id,recurring_rule_id,installment_plan_id",
        )
        .gte("date", from)
        .lte("date", to)
        .order("date", { ascending: true }),
      supabase
        .from("transactions")
        .select(
          "amount,kind,account_id,to_account_id,card_id,date,paid,recurring_rule_id,installment_plan_id",
        ),
    ]);

  const todayIso = new Date().toISOString().slice(0, 10);
  // Mesma regra de src/lib/finance/calculations.ts (isRealized).
  const counts = (t: {
    date: string;
    paid: boolean;
    recurring_rule_id: string | null;
    installment_plan_id: string | null;
  }) =>
    t.installment_plan_id
      ? !t.paid && t.date.slice(0, 7) === todayIso.slice(0, 7)
      : t.date <= todayIso && (!t.recurring_rule_id || t.paid);
  const catName = new Map((categories.data ?? []).map((c) => [c.id, c.name]));
  const accName = new Map((accounts.data ?? []).map((a) => [a.id, a.name]));

  const tx = monthTx.data ?? [];
  const income = tx.filter((t) => t.kind === "INCOME").reduce((s, t) => s + Number(t.amount), 0);
  const expense = tx.filter((t) => t.kind === "EXPENSE").reduce((s, t) => s + Number(t.amount), 0);

  const byCategory = new Map<string, number>();
  for (const t of tx) {
    if (t.kind !== "EXPENSE") continue;
    const key = t.category_id ? (catName.get(t.category_id) ?? "Sem categoria") : "Sem categoria";
    byCategory.set(key, (byCategory.get(key) ?? 0) + Number(t.amount));
  }

  // Saldo por conta = saldo inicial + entradas - saídas - transferências enviadas.
  const balances = (accounts.data ?? []).map((account) => {
    let balance = Number(account.initial_balance);
    for (const t of allTx.data ?? []) {
      if (t.card_id || !counts(t)) continue;
      if (t.account_id === account.id) {
        if (t.kind === "INCOME") balance += Number(t.amount);
        else balance -= Number(t.amount);
      } else if (t.to_account_id === account.id && t.kind === "TRANSFER") {
        balance += Number(t.amount);
      }
    }
    return {
      conta: account.name,
      tipo: account.type,
      reservado: account.is_savings,
      saldo: money(balance),
    };
  });

  // Receitas/despesas sem conta vinculada (ex.: recorrências) também compõem o saldo.
  let unlinked = 0;
  for (const t of allTx.data ?? []) {
    if (t.account_id || !counts(t)) continue;
    if (t.kind === "INCOME") unlinked += Number(t.amount);
    else if (t.kind === "EXPENSE" && !t.card_id) unlinked -= Number(t.amount);
  }
  if (unlinked !== 0) {
    balances.push({
      conta: "Sem conta vinculada",
      tipo: "OTHER" as const,
      reservado: false,
      saldo: money(unlinked),
    });
  }

  return {
    mes: month,
    hoje: new Date().toISOString().slice(0, 10),
    resumo: {
      receitas: money(income),
      despesas: money(expense),
      saldo_do_mes: money(income - expense),
      taxa_de_economia_pct: income ? Number((((income - expense) / income) * 100).toFixed(1)) : 0,
      total_em_contas: money(balances.reduce((s, b) => s + b.saldo, 0)),
    },
    contas: balances,
    cartoes: (cards.data ?? [])
      .filter((c) => !c.archived)
      .map((c) => ({
        cartao: c.name,
        limite: money(c.credit_limit),
        fechamento: c.closing_day,
        vencimento: c.due_day,
        gasto_no_mes: money(
          tx.filter((t) => t.card_id === c.id).reduce((s, t) => s + Number(t.amount), 0),
        ),
      })),
    gastos_por_categoria: [...byCategory.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([categoria, valor]) => ({ categoria, valor: money(valor) })),
    orcamentos: (budgets.data ?? []).map((b) => ({
      categoria: catName.get(b.category_id) ?? "—",
      limite: money(b.limit_amount),
      gasto: money(
        tx
          .filter((t) => t.kind === "EXPENSE" && t.category_id === b.category_id)
          .reduce((s, t) => s + Number(t.amount), 0),
      ),
    })),
    metas: (goals.data ?? []).map((g) => ({
      meta: g.name,
      alvo: money(g.target_amount),
      acumulado: money(g.current_amount),
      prazo: g.deadline,
      situacao: g.status,
    })),
    investimentos: (investments.data ?? []).map((i) => ({
      ativo: i.name,
      tipo: i.type,
      quantidade: Number(i.quantity),
      preco_medio: money(i.avg_price),
      preco_atual: money(i.current_price),
    })),
    recorrentes: (recurring.data ?? []).map((r) => ({
      descricao: r.description,
      tipo: r.kind,
      valor: money(r.amount),
      frequencia: r.frequency,
      dia: r.day_of_month,
      pausada: r.paused,
    })),
    lancamentos_do_mes: tx.map((t) => ({
      data: t.date,
      descricao: t.description,
      valor: money(t.amount),
      tipo: t.kind,
      natureza: t.nature,
      pago: t.paid,
      forma: t.payment_method,
      categoria: t.category_id ? (catName.get(t.category_id) ?? null) : null,
      conta: t.account_id ? (accName.get(t.account_id) ?? null) : null,
    })),
  };
}
