import { differenceInCalendarDays } from "date-fns";

import { parseISO } from "./dates";
import { roundMoney } from "./money";

const DAYS_PER_MONTH = 30.4375;

export type GoalPlan =
  | { kind: "reached" }
  | { kind: "no-deadline" }
  | { kind: "overdue"; missing: number; daysLate: number }
  | {
      kind: "plan";
      missing: number;
      daysLeft: number;
      /** Meses restantes (fracionado). */
      months: number;
      perMonth: number;
      perWeek: number;
      perDay: number;
    };

/** Quanto guardar por mês/semana/dia para atingir a meta até o prazo. */
export function planGoal(
  target: number,
  current: number,
  deadlineIso: string | null,
  todayIso: string,
): GoalPlan {
  const missing = roundMoney(Math.max(target - current, 0));
  if (missing <= 0) return { kind: "reached" };
  if (!deadlineIso) return { kind: "no-deadline" };

  const daysLeft = differenceInCalendarDays(parseISO(deadlineIso), parseISO(todayIso));
  if (daysLeft <= 0) return { kind: "overdue", missing, daysLate: Math.abs(daysLeft) };

  const months = Math.max(daysLeft / DAYS_PER_MONTH, 1);
  return {
    kind: "plan",
    missing,
    daysLeft,
    months,
    perMonth: roundMoney(missing / months),
    perWeek: roundMoney(missing / Math.max(daysLeft / 7, 1)),
    perDay: roundMoney(missing / daysLeft),
  };
}
