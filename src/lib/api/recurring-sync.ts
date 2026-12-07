import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import { supabase } from "@/integrations/supabase/client";
import { addDays, addMonths, endOfMonth, isoDate, parseISO } from "@/lib/finance/dates";
import { occurrencesBetween, recurringTransactionRow } from "@/lib/finance/recurrence";
import { insertRecurringRows } from "./mutations";
import { qk, useRecurringRules, useTransactions } from "./queries";

/** Até quantos meses para trás uma regra antiga é preenchida na primeira geração. */
const BACKFILL_MONTHS = 24;

/**
 * Mantém os lançamentos das regras recorrentes em dia: gera sozinho as
 * ocorrências que faltam até o fim do mês atual, para que saldo, orçamento,
 * relatórios e o assistente enxerguem as recorrências como qualquer lançamento.
 * - Regra sem nenhum lançamento: preenche desde o início dela (no máximo 24 meses).
 * - Regra que já tem lançamentos: continua a partir do último, sem recriar os
 *   que você apagou no meio do caminho.
 */
export function useRecurringAutoSync() {
  const queryClient = useQueryClient();
  const rules = useRecurringRules();
  const transactions = useTransactions();
  const running = useRef(false);

  useEffect(() => {
    if (!rules.data || !transactions.data || running.current) return;

    const today = new Date();
    const through = isoDate(endOfMonth(today));
    const earliest = isoDate(addMonths(today, -BACKFILL_MONTHS));

    const lastByRule = new Map<string, string>();
    for (const tx of transactions.data) {
      if (!tx.recurring_rule_id) continue;
      const last = lastByRule.get(tx.recurring_rule_id);
      if (!last || tx.date > last) lastByRule.set(tx.recurring_rule_id, tx.date);
    }

    const missing = rules.data
      .filter((rule) => !rule.paused)
      .flatMap((rule) => {
        const last = lastByRule.get(rule.id);
        const from = last ? isoDate(addDays(parseISO(last), 1)) : earliest;
        return occurrencesBetween(rule, from, through).map((date) => ({ rule, date }));
      });
    if (missing.length === 0) return;

    running.current = true;
    void (async () => {
      try {
        const { data } = await supabase.auth.getUser();
        if (!data.user) return;
        const userId = data.user.id;
        await insertRecurringRows(
          missing.map(({ rule, date }) => recurringTransactionRow(rule, date, userId)),
        );
        await queryClient.invalidateQueries({ queryKey: qk.transactions });
      } catch (error) {
        console.error("[recorrentes] não consegui gerar os lançamentos", error);
      } finally {
        running.current = false;
      }
    })();
  }, [rules.data, transactions.data, queryClient]);
}
