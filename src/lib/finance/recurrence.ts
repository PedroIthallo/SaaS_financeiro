import { addDays, addMonths, isoDate, parseISO } from "./dates";
import { roundMoney } from "./money";
import type { RecurringRule } from "./types";

/** Valor da regra convertido para "por mês" (semanal ×52/12, trimestral ÷3, anual ÷12). */
export function monthlyEquivalent(rule: Pick<RecurringRule, "amount" | "frequency">): number {
  const amount = Number(rule.amount);
  switch (rule.frequency) {
    case "WEEKLY":
      return roundMoney((amount * 52) / 12);
    case "QUARTERLY":
      return roundMoney(amount / 3);
    case "YEARLY":
      return roundMoney(amount / 12);
    default:
      return amount;
  }
}

const STEP_MONTHS = { MONTHLY: 1, QUARTERLY: 3, YEARLY: 12 } as const;

/**
 * Datas (aaaa-mm-dd) em que a regra ocorre entre `from` e `through`, inclusive.
 * Nunca antes do início da regra nem depois do fim, quando houver.
 */
export function occurrencesBetween(
  rule: Pick<RecurringRule, "frequency" | "day_of_month" | "start_date" | "end_date">,
  from: string,
  through: string,
): string[] {
  const dates: string[] = [];
  const start = parseISO(rule.start_date);
  const lower = from > rule.start_date ? from : rule.start_date;
  const upper = rule.end_date && rule.end_date < through ? rule.end_date : through;
  if (lower > upper) return dates;

  if (rule.frequency === "WEEKLY") {
    for (let cursor = start, guard = 0; guard < 2000; guard += 1) {
      const date = isoDate(cursor);
      if (date > upper) break;
      if (date >= lower) dates.push(date);
      cursor = addDays(cursor, 7);
    }
    return dates;
  }

  const step = STEP_MONTHS[rule.frequency];
  for (let i = 0; i < 1200; i += 1) {
    const base = addMonths(start, i * step);
    let day = base.getDate();
    if (rule.day_of_month) {
      const lastDay = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
      day = Math.min(rule.day_of_month, lastDay);
    }
    const date = isoDate(new Date(base.getFullYear(), base.getMonth(), day));
    if (date > upper) break;
    if (date >= lower) dates.push(date);
  }
  return dates;
}

/** Linha de lançamento gerada a partir de uma regra recorrente. */
export function recurringTransactionRow(rule: RecurringRule, date: string, userId: string) {
  return {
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
    paid: date <= isoDate(new Date()),
  };
}
