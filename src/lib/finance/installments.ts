import { roundMoney, toCents } from "./money";

export interface InstallmentAnalysis {
  /** Valor de cada parcela (quando conhecido). */
  installmentValue: number | null;
  /** Total que será efetivamente pago. */
  totalPaid: number;
  /** Juros em reais (total pago − valor à vista), quando os dois valores foram informados. */
  interest: number | null;
  /** Juros sobre o valor à vista, em %. */
  interestPct: number | null;
  /** Taxa de juros mensal equivalente, em %. */
  monthlyRatePct: number | null;
}

/** Taxa mensal i tal que cashPrice = parcela × (1 − (1+i)^−n) / i (bisseção). */
export function monthlyRate(cashPrice: number, installment: number, count: number): number | null {
  if (cashPrice <= 0 || installment <= 0 || count < 2) return null;
  if (installment * count <= cashPrice) return 0;
  const pv = (rate: number) => installment * ((1 - Math.pow(1 + rate, -count)) / rate);
  let low = 1e-9;
  let high = 1;
  if (pv(high) > cashPrice) return null;
  for (let step = 0; step < 100; step += 1) {
    const mid = (low + high) / 2;
    if (pv(mid) > cashPrice) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

/**
 * Combina valor da parcela e/ou valor total.
 * - só parcela: total = parcela × n;
 * - só total: parcela = total ÷ n, sem juros;
 * - os dois: total é o valor à vista e o excedente de parcela × n é juros.
 */
export function analyzeInstallments(input: {
  installment: number;
  total: number;
  count: number;
}): InstallmentAnalysis | null {
  const count = Math.max(Math.trunc(input.count) || 0, 0);
  if (count < 1) return null;
  const hasInstallment = input.installment > 0;
  const hasTotal = input.total > 0;
  if (!hasInstallment && !hasTotal) return null;

  if (hasInstallment && !hasTotal) {
    return {
      installmentValue: input.installment,
      totalPaid: roundMoney(input.installment * count),
      interest: null,
      interestPct: null,
      monthlyRatePct: null,
    };
  }
  if (!hasInstallment && hasTotal) {
    return {
      installmentValue: roundMoney(input.total / count),
      totalPaid: input.total,
      interest: null,
      interestPct: null,
      monthlyRatePct: null,
    };
  }

  const totalPaid = roundMoney(input.installment * count);
  const interest = roundMoney(totalPaid - input.total);
  const rate = interest > 0 ? monthlyRate(input.total, input.installment, count) : 0;
  return {
    installmentValue: input.installment,
    totalPaid,
    interest,
    interestPct: toCents(input.total) > 0 ? (interest / input.total) * 100 : null,
    monthlyRatePct: rate === null ? null : rate * 100,
  };
}

/** Parcela quitada: marcada como paga ou com vencimento até hoje (aaaa-mm-dd). */
export function isInstallmentSettled(
  tx: { paid: boolean; date: string },
  todayIso: string,
): boolean {
  return tx.paid || tx.date <= todayIso;
}
