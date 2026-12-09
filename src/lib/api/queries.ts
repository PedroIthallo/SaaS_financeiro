import { useQuery, type UseQueryResult } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { byPerson, usePersonView } from "./people";
import type {
  Account,
  Budget,
  Card,
  Category,
  Goal,
  InstallmentPlan,
  Investment,
  Profile,
  RecurringRule,
  Transaction,
} from "@/lib/finance/types";

export const qk = {
  profile: ["profile"] as const,
  categories: ["categories"] as const,
  accounts: ["accounts"] as const,
  cards: ["cards"] as const,
  transactions: ["transactions"] as const,
  recurring: ["recurring"] as const,
  plans: ["installment_plans"] as const,
  investments: ["investments"] as const,
  goals: ["goals"] as const,
  budgets: ["budgets"] as const,
};

const PAGE_SIZE = 1000;

/** Lê a tabela inteira em páginas (o servidor limita cada resposta a 1000 linhas). */
async function selectAll<T>(table: string, order: { column: string; ascending?: boolean }) {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from(table as never)
      .select("*")
      .order(order.column, { ascending: order.ascending ?? true })
      .order("id")
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    const page = (data ?? []) as T[];
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  return rows;
}

export function useProfile(): UseQueryResult<Profile | null> {
  return useQuery({
    queryKey: qk.profile,
    queryFn: async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return null;
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", auth.user.id)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    },
  });
}

export function useCategories() {
  return useQuery({
    queryKey: qk.categories,
    queryFn: () => selectAll<Category>("categories", { column: "name" }),
  });
}

export function useAccounts() {
  const view = usePersonView();
  return useQuery({
    queryKey: qk.accounts,
    select: (rows: Account[]) => byPerson(rows, view),
    queryFn: () => selectAll<Account>("accounts", { column: "created_at" }),
  });
}

export function useCards() {
  const view = usePersonView();
  return useQuery({
    queryKey: qk.cards,
    select: (rows: Card[]) => byPerson(rows, view),
    queryFn: () => selectAll<Card>("cards", { column: "created_at" }),
  });
}

export function useTransactions(scope: "view" | "all" = "view") {
  const view = usePersonView();
  return useQuery({
    queryKey: qk.transactions,
    select: (rows: Transaction[]) => byPerson(rows, scope === "all" ? "all" : view),
    queryFn: () => selectAll<Transaction>("transactions", { column: "date", ascending: false }),
  });
}

export function useRecurringRules(scope: "view" | "all" = "view") {
  const view = usePersonView();
  return useQuery({
    queryKey: qk.recurring,
    select: (rows: RecurringRule[]) => byPerson(rows, scope === "all" ? "all" : view),
    queryFn: () => selectAll<RecurringRule>("recurring_rules", { column: "created_at" }),
  });
}

export function useInstallmentPlans() {
  const view = usePersonView();
  return useQuery({
    queryKey: qk.plans,
    select: (rows: InstallmentPlan[]) => byPerson(rows, view),
    queryFn: () =>
      selectAll<InstallmentPlan>("installment_plans", {
        column: "first_due_date",
        ascending: false,
      }),
  });
}

export function useInvestments() {
  const view = usePersonView();
  return useQuery({
    queryKey: qk.investments,
    select: (rows: Investment[]) => byPerson(rows, view),
    queryFn: () => selectAll<Investment>("investments", { column: "created_at" }),
  });
}

export function useGoals() {
  const view = usePersonView();
  return useQuery({
    queryKey: qk.goals,
    select: (rows: Goal[]) => byPerson(rows, view),
    queryFn: () => selectAll<Goal>("goals", { column: "created_at" }),
  });
}

export function useBudgets() {
  return useQuery({
    queryKey: qk.budgets,
    queryFn: () => selectAll<Budget>("budgets", { column: "month", ascending: false }),
  });
}
