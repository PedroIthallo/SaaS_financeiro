import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { addMonths, isoDate, parseISO } from "@/lib/finance/dates";
import { splitInstallments } from "@/lib/finance/money";
import type { Tables } from "@/lib/finance/types";

type TableName = keyof Tables;

async function currentUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("Sessão expirada. Entre novamente.");
  return data.user.id;
}

/** Generic upsert (insert when no id, update otherwise) scoped to the signed-in user. */
export function useUpsertRow<T extends TableName>(
  table: T,
  invalidate: readonly (readonly unknown[])[],
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (values: Record<string, unknown> & { id?: string }) => {
      const userId = await currentUserId();
      const { id, ...payload } = values;
      if (id) {
        const { error } = await supabase
          .from(table as never)
          .update(payload as never)
          .eq("id", id);
        if (error) throw new Error(error.message);
        return id;
      }
      const { data, error } = await supabase
        .from(table as never)
        .insert({ ...payload, user_id: userId } as never)
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      return (data as { id: string }).id;
    },
    onSuccess: () => {
      for (const key of invalidate) queryClient.invalidateQueries({ queryKey: key });
      toast.success("Registro salvo");
    },
    onError: (error: Error) => toast.error(error.message),
  });
}

export function useDeleteRow<T extends TableName>(
  table: T,
  invalidate: readonly (readonly unknown[])[],
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from(table as never)
        .delete()
        .eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      for (const key of invalidate) queryClient.invalidateQueries({ queryKey: key });
      toast.success("Registro excluído");
    },
    onError: (error: Error) => toast.error(error.message),
  });
}

export interface InstallmentPlanInput {
  description: string;
  total_amount: number;
  installments_count: number;
  first_due_date: string;
  category_id: string | null;
  account_id: string | null;
  card_id: string | null;
}

/**
 * Creates an installment plan and generates one expense transaction per
 * installment (1/12, 2/12 ...), with cents distributed so the sum matches.
 */
export function useCreateInstallmentPlan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: InstallmentPlanInput) => {
      const userId = await currentUserId();
      const { data: plan, error } = await supabase
        .from("installment_plans")
        .insert({ ...input, user_id: userId })
        .select("id")
        .single();
      if (error) throw new Error(error.message);

      const amounts = splitInstallments(input.total_amount, input.installments_count);
      const firstDue = parseISO(input.first_due_date);
      const rows = amounts.map((amount, index) => ({
        user_id: userId,
        kind: "EXPENSE" as const,
        nature: "ONE_TIME" as const,
        description: `${input.description} (${index + 1}/${input.installments_count})`,
        amount,
        date: isoDate(addMonths(firstDue, index)),
        category_id: input.category_id,
        account_id: input.account_id,
        card_id: input.card_id,
        payment_method: input.card_id ? ("CREDIT" as const) : ("BOLETO" as const),
        installment_plan_id: plan.id,
        installment_number: index + 1,
        installments_total: input.installments_count,
        paid: index === 0,
      }));
      const { error: txError } = await supabase.from("transactions").insert(rows);
      if (txError) throw new Error(txError.message);
      return plan.id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["installment_plans"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      toast.success("Parcelamento criado");
    },
    onError: (error: Error) => toast.error(error.message),
  });
}

/**
 * Materializes the occurrences of a recurring rule for the next N months,
 * skipping months that already have a generated transaction.
 */
export function useGenerateRecurring() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ ruleId, months }: { ruleId: string; months: number }) => {
      const userId = await currentUserId();
      const { data: rule, error } = await supabase
        .from("recurring_rules")
        .select("*")
        .eq("id", ruleId)
        .single();
      if (error) throw new Error(error.message);
      if (rule.paused) throw new Error("Recorrência pausada.");

      const { data: existing } = await supabase
        .from("transactions")
        .select("date")
        .eq("recurring_rule_id", ruleId);
      const existingDates = new Set((existing ?? []).map((t) => t.date));

      const stepMonths =
        rule.frequency === "MONTHLY"
          ? 1
          : rule.frequency === "QUARTERLY"
            ? 3
            : rule.frequency === "YEARLY"
              ? 12
              : 0;

      const base = parseISO(rule.start_date);
      const rows = [];
      for (let i = 0; i < months; i += 1) {
        const occurrence =
          stepMonths === 0
            ? new Date(base.getTime() + i * 7 * 24 * 60 * 60 * 1000)
            : addMonths(base, i * stepMonths);
        if (rule.day_of_month && stepMonths > 0) {
          const last = new Date(
            occurrence.getFullYear(),
            occurrence.getMonth() + 1,
            0,
          ).getDate();
          occurrence.setDate(Math.min(rule.day_of_month, last));
        }
        const date = isoDate(occurrence);
        if (rule.end_date && date > rule.end_date) break;
        if (existingDates.has(date)) continue;
        rows.push({
          user_id: userId,
          kind: rule.kind,
          nature: "FIXED" as const,
          description: rule.description,
          amount: rule.amount,
          date,
          category_id: rule.category_id,
          account_id: rule.account_id,
          card_id: rule.card_id,
          payment_method: rule.card_id ? ("CREDIT" as const) : ("PIX" as const),
          recurring_rule_id: rule.id,
          paid: false,
        });
      }
      if (rows.length === 0) return 0;
      const { error: insertError } = await supabase.from("transactions").insert(rows);
      if (insertError) throw new Error(insertError.message);
      return rows.length;
    },
    onSuccess: (count) => {
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      toast.success(count ? `${count} lançamentos gerados` : "Nada novo a gerar");
    },
    onError: (error: Error) => toast.error(error.message),
  });
}