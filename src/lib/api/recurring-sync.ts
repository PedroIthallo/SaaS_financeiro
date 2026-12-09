import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import { supabase } from "@/integrations/supabase/client";
import { addDays, endOfMonth, isoDate, parseISO } from "@/lib/finance/dates";
import { occurrencesBetween, recurringTransactionRow } from "@/lib/finance/recurrence";
import { insertRecurringRows } from "./mutations";
import { qk, useRecurringRules, useTransactions } from "./queries";

/**
 * Mantém os lançamentos das regras recorrentes em dia: gera sozinho as
 * ocorrências que faltam até o fim do mês atual, para que saldo, orçamento,
 * relatórios e o assistente enxerguem as recorrências como qualquer lançamento.
 * - Regra sem nenhum lançamento: começa no 1º dia do mês atual (sem criar meses passados).
 * - Os lançamentos nascem como "previstos" e só entram no saldo quando você confirma.
 * - Regra que já tem lançamentos: continua a partir do último, sem recriar os
 *   que você apagou no meio do caminho.
 */
export function useRecurringAutoSync() {
  const queryClient = useQueryClient();
  const rules = useRecurringRules("all");
  const transactions = useTransactions("all");
  const running = useRef(false);

  useEffect(() => {
    if (!rules.data || !transactions.data || running.current) return;

    const today = new Date();
    const through = isoDate(endOfMonth(today));
    const earliest = isoDate(new Date(today.getFullYear(), today.getMonth(), 1));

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
