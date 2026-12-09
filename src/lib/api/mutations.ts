import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { addMonths, isoDate, parseISO } from "@/lib/finance/dates";
import { occurrencesBetween, recurringTransactionRow } from "@/lib/finance/recurrence";
import { isInstallmentSettled } from "@/lib/finance/installments";
import { fromCents, splitInstallments, toCents } from "@/lib/finance/money";
import type { Tables } from "@/lib/finance/types";

type TableName = keyof Tables;

async function currentUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("Sessão expirada. Entre novamente.");
  return data.user.id;
}

function friendlyError(error: Error): string {
  return /row-level security/i.test(error.message)
    ? "Você tem acesso somente leitura nesta conta."
    : error.message;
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
    onError: (error: Error) => toast.error(friendlyError(error)),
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
    onError: (error: Error) => toast.error(friendlyError(error)),
  });
}

export interface InstallmentPlanInput {
  description: string;
  total_amount: number;
  /** Valor fixo de cada parcela; quando ausente, o total é dividido igualmente. */
  installment_value?: number | null;
  installments_count: number;
  first_due_date: string;
  category_id: string | null;
  account_id: string | null;
  card_id: string | null;
  /** Responsável (conta familiar). */
  person_id?: string | null;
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
      const { installment_value: fixedValue, ...planFields } = input;
      const { data: plan, error } = await supabase
        .from("installment_plans")
        .insert({ ...planFields, user_id: userId })
        .select("id")
        .single();
      if (error) throw new Error(error.message);

      const amounts = fixedValue
        ? Array.from({ length: input.installments_count }, () => fixedValue)
        : splitInstallments(input.total_amount, input.installments_count);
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
        paid: isoDate(addMonths(firstDue, index)) <= isoDate(new Date()),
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
    onError: (error: Error) => toast.error(friendlyError(error)),
  });
}

export interface UpdateInstallmentPlanInput {
  id: string;
  description: string;
  category_id: string | null;
  card_id: string | null;
  /** Novo valor das parcelas ainda não pagas. */
  installment_value: number;
  installments_count: number;
  person_id?: string | null;
}

/**
 * Edits an installment plan. Paid installments are kept as they are (only
 * label, category and card follow the plan); the unpaid ones are recreated with
 * the new value and count, so the schedule always matches the plan.
 */
export function useUpdateInstallmentPlan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: UpdateInstallmentPlanInput) => {
      const userId = await currentUserId();
      const count = Math.trunc(input.installments_count);
      if (count < 1 || count > 360) throw new Error("Informe um número de parcelas válido.");
      if (!(input.installment_value > 0)) throw new Error("Informe o valor da parcela.");

      const { data: plan, error: planError } = await supabase
        .from("installment_plans")
        .select("id,first_due_date")
        .eq("id", input.id)
        .single();
      if (planError) throw new Error(planError.message);

      const { data: txs, error: txError } = await supabase
        .from("transactions")
        .select("id,paid,date,amount,installment_number")
        .eq("installment_plan_id", input.id);
      if (txError) throw new Error(txError.message);

      const todayIso = isoDate(new Date());
      const paid = (txs ?? []).filter((t) => isInstallmentSettled(t, todayIso));
      const unpaid = (txs ?? []).filter((t) => !isInstallmentSettled(t, todayIso));
      const paidNumbers = new Set(paid.map((t) => t.installment_number ?? 0));
      const highestPaid = Math.max(0, ...paidNumbers);
      if (count < highestPaid) {
        throw new Error(
          `Já existem parcelas pagas até a ${highestPaid}ª. Use ao menos ${highestPaid}.`,
        );
      }

      const method = input.card_id ? ("CREDIT" as const) : ("BOLETO" as const);

      if (unpaid.length > 0) {
        const { error } = await supabase
          .from("transactions")
          .delete()
          .in(
            "id",
            unpaid.map((t) => t.id),
          );
        if (error) throw new Error(error.message);
      }

      const firstDue = parseISO(plan.first_due_date);
      const rows = [];
      for (let number = 1; number <= count; number += 1) {
        if (paidNumbers.has(number)) continue;
        rows.push({
          user_id: userId,
          kind: "EXPENSE" as const,
          nature: "ONE_TIME" as const,
          description: `${input.description} (${number}/${count})`,
          amount: input.installment_value,
          date: isoDate(addMonths(firstDue, number - 1)),
          category_id: input.category_id,
          card_id: input.card_id,
          payment_method: method,
          installment_plan_id: input.id,
          installment_number: number,
          installments_total: count,
          paid: false,
        });
      }
      if (rows.length > 0) {
        const { error } = await supabase.from("transactions").insert(rows);
        if (error) throw new Error(error.message);
      }

      await Promise.all(
        paid.map(async (t) => {
          const { error } = await supabase
            .from("transactions")
            .update({
              description: `${input.description} (${t.installment_number}/${count})`,
              category_id: input.category_id,
              card_id: input.card_id,
              payment_method: method,
              installments_total: count,
              paid: true,
            })
            .eq("id", t.id);
          if (error) throw new Error(error.message);
        }),
      );

      const paidCents = paid.reduce((sum, t) => sum + toCents(t.amount), 0);
      const total = fromCents(paidCents + toCents(input.installment_value) * rows.length);
      const { error } = await supabase
        .from("installment_plans")
        .update({
          description: input.description,
          category_id: input.category_id,
          card_id: input.card_id,
          installments_count: count,
          total_amount: total,
          ...(input.person_id ? { person_id: input.person_id } : {}),
        })
        .eq("id", input.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["installment_plans"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      toast.success("Parcelamento atualizado");
    },
    onError: (error: Error) => toast.error(friendlyError(error)),
  });
}

/** Inserts recurring-rule occurrences, ignoring the ones already generated. */
export async function insertRecurringRows(
  rows: Array<ReturnType<typeof recurringTransactionRow>>,
): Promise<void> {
  if (rows.length === 0) return;
  const { error } = await supabase
    .from("transactions")
    .upsert(rows as never, { onConflict: "recurring_rule_id,date", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
}

/**
 * Materializes the occurrences of a recurring rule for the next N months
 * (from today on), skipping dates that already have a generated transaction.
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

      const today = new Date();
      const dates = occurrencesBetween(
        rule,
        isoDate(today),
        isoDate(addMonths(today, months)),
      ).filter((date) => !existingDates.has(date));
      await insertRecurringRows(dates.map((date) => recurringTransactionRow(rule, date, userId)));
      return dates.length;
    },
    onSuccess: (count) => {
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      toast.success(count ? `${count} lançamentos gerados` : "Nada novo a gerar");
    },
    onError: (error: Error) => toast.error(friendlyError(error)),
  });
}

/**
 * Applies a rule edit to the transactions it already generated: description,
 * type, category and account for all of them; the amount only from today on,
 * so past months keep what was actually recorded.
 */
export async function syncRuleTransactions(rule: {
  id: string;
  description: string;
  kind: "INCOME" | "EXPENSE" | "TRANSFER";
  amount: number;
  category_id: string | null;
  account_id: string | null;
}): Promise<void> {
  const common = {
    description: rule.description,
    kind: rule.kind,
    category_id: rule.category_id,
    account_id: rule.account_id,
  };
  const { error } = await supabase
    .from("transactions")
    .update(common)
    .eq("recurring_rule_id", rule.id);
  if (error) throw new Error(error.message);
  const { error: amountError } = await supabase
    .from("transactions")
    .update({ amount: rule.amount })
    .eq("recurring_rule_id", rule.id)
    .gt("date", isoDate(new Date()));
  if (amountError) throw new Error(amountError.message);
}
