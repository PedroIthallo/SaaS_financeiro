/**
 * Money helpers. Values travel as NUMERIC(14,2) from the database and are
 * handled in JavaScript through cent-based integer arithmetic to avoid
 * floating point drift on sums, splits and percentages.
 */

export function toCents(value: number | string | null | undefined): number {
  const n = typeof value === "string" ? Number(value) : (value ?? 0);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

export function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

/** Sums monetary values without floating point drift. */
export function sumMoney(values: Array<number | string | null | undefined>): number {
  return fromCents(values.reduce<number>((acc, v) => acc + toCents(v), 0));
}

export function roundMoney(value: number): number {
  return fromCents(toCents(value));
}

/**
 * Splits a total into n installments distributing remainder cents to the
 * first installments, so the sum always matches the total exactly.
 */
export function splitInstallments(total: number, count: number): number[] {
  const cents = toCents(total);
  const base = Math.floor(cents / count);
  const rest = cents - base * count;
  return Array.from({ length: count }, (_, i) => fromCents(base + (i < rest ? 1 : 0)));
}

export function formatCurrency(
  value: number | string | null | undefined,
  currency = "BRL",
): string {
  const n = typeof value === "string" ? Number(value) : (value ?? 0);
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
  }).format(Number.isFinite(n) ? n : 0);
}

export function formatCompact(value: number): string {
  return new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 }).format(
    value,
  );
}

export function formatPercent(value: number, digits = 1): string {
  return `${new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Number.isFinite(value) ? value : 0)}%`;
}

export function safeRate(part: number, total: number): number {
  if (!total) return 0;
  return (part / total) * 100;
}

export function parseAmountInput(input: string): number {
  const normalized = input.replace(/\s/g, "").replace(/\./g, "").replace(",", ".");
  const n = Number(normalized);
  return Number.isFinite(n) ? roundMoney(n) : 0;
}
