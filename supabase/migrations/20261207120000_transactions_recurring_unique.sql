-- Uma ocorrência por regra recorrente e data (evita lançamentos duplicados na geração automática).
CREATE UNIQUE INDEX IF NOT EXISTS transactions_recurring_date_uniq
  ON public.transactions (recurring_rule_id, date);
