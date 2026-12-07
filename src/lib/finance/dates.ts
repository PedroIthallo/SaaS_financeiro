import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  endOfMonth,
  format,
  parseISO,
  startOfMonth,
  subMonths,
} from "date-fns";
import { ptBR } from "date-fns/locale";

export type Period = { from: string; to: string };

export function isoDate(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

export function monthKey(date: Date): string {
  return format(date, "yyyy-MM");
}

export function monthPeriod(reference: Date): Period {
  return { from: isoDate(startOfMonth(reference)), to: isoDate(endOfMonth(reference)) };
}

export function previousMonthPeriod(reference: Date): Period {
  return monthPeriod(subMonths(reference, 1));
}

export function monthLabel(date: Date): string {
  return format(date, "MMMM 'de' yyyy", { locale: ptBR });
}

export function shortMonthLabel(date: Date): string {
  return format(date, "MMM/yy", { locale: ptBR });
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const date = typeof value === "string" ? parseISO(value) : value;
  return format(date, "dd/MM/yyyy");
}

export function lastMonths(reference: Date, count: number): Date[] {
  return Array.from({ length: count }, (_, i) => startOfMonth(subMonths(reference, count - 1 - i)));
}

export function withDayOfMonth(reference: Date, day: number): Date {
  const last = endOfMonth(reference).getDate();
  const target = new Date(reference.getFullYear(), reference.getMonth(), Math.min(day, last));
  return target;
}

export function nextOccurrence(
  from: Date,
  frequency: "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY",
): Date {
  switch (frequency) {
    case "WEEKLY":
      return addWeeks(from, 1);
    case "QUARTERLY":
      return addMonths(from, 3);
    case "YEARLY":
      return addYears(from, 1);
    default:
      return addMonths(from, 1);
  }
}

export { addDays, addMonths, endOfMonth, parseISO, startOfMonth, subMonths };
