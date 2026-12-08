import { isWithinInterval, parseISO } from "date-fns";

import { roundMoney, safeRate, sumMoney } from "./money";
import type { Account, Budget, Card, Category, Goal, Investment, Transaction } from "./types";
import { isoDate, type Period } from "./dates";

export function inPeriod(tx: { date: string }, period: Period): boolean {
  return isWithinInterval(parseISO(tx.date), {
    start: parseISO(period.from),
    end: parseISO(period.to),
  });
}

export function filterPeriod<T extends { date: string }>(rows: T[], period: Period): T[] {
  return rows.filter((row) => inPeriod(row, period));
}

export interface CashflowSummary {
  income: number;
  expense: number;
  fixedExpense: number;
  oneTimeExpense: number;
  balance: number;
  savingsRate: number;
}

export function summarizeCashflow(transactions: Transaction[]): CashflowSummary {
  const income = sumMoney(
    transactions.filter((t) => t.kind === "INCOME").map((t) => t.amount as unknown as number),
  );
  const expenses = transactions.filter((t) => t.kind === "EXPENSE");
  const expense = sumMoney(expenses.map((t) => t.amount as unknown as number));
  const fixedExpense = sumMoney(
    expenses.filter((t) => t.nature === "FIXED").map((t) => t.amount as unknown as number),
  );
  const balance = roundMoney(income - expense);
  return {
    income,
    expense,
    fixedExpense,
    oneTimeExpense: roundMoney(expense - fixedExpense),
    balance,
    savingsRate: safeRate(balance, income),
  };
}

const todayIso = () => isoDate(new Date());

/**
 * Quando um lançamento já mexeu (ou está mexendo) no saldo:
 * - recorrência: só depois de confirmada (paid);
 * - parcela: parcela paga não entra no saldo; só entra a ainda não paga do
 *   mês vigente (as dos próximos meses ficam de fora até chegar o mês);
 * - demais: a partir da data do lançamento.
 */
export function isRealized(tx: Transaction, asOf: string = todayIso()): boolean {
  if (tx.installment_plan_id) {
    return !tx.paid && tx.date.slice(0, 7) === asOf.slice(0, 7);
  }
  return tx.date <= asOf && (!tx.recurring_rule_id || Boolean(tx.paid));
}

/**
 * Balance of an account = initial balance + incomes - expenses +/- transfers.
 * Only transactions dated up to `asOf` (default: today) count: scheduled ones
 * (future installments, recurring rules) do not change today's balance.
 */
export function accountBalance(
  account: Account,
  transactions: Transaction[],
  asOf: string = todayIso(),
): number {
  const initial = Number(account.initial_balance);
  const delta = transactions.reduce((acc, tx) => {
    if (!isRealized(tx, asOf)) return acc;
    const amount = Number(tx.amount);
    if (tx.kind === "INCOME" && tx.account_id === account.id) return acc + amount;
    if (tx.kind === "EXPENSE" && tx.account_id === account.id && !tx.card_id) return acc - amount;
    if (tx.kind === "TRANSFER") {
      if (tx.account_id === account.id) return acc - amount;
      if (tx.to_account_id === account.id) return acc + amount;
    }
    return acc;
  }, 0);
  return roundMoney(initial + delta);
}

/**
 * Net of transactions not linked to any account (income in, non-card expenses
 * out) up to `asOf`. They are part of the available money, so recurring rules
 * and entries without an account still show up in the balances.
 */
export function unlinkedBalance(transactions: Transaction[], asOf: string = todayIso()): number {
  return sumMoney(
    transactions
      .filter((tx) => !tx.account_id && isRealized(tx, asOf))
      .map((tx) => {
        const amount = Number(tx.amount);
        if (tx.kind === "INCOME") return amount;
        if (tx.kind === "EXPENSE" && !tx.card_id) return -amount;
        return 0;
      }),
  );
}

export function totalAvailable(accounts: Account[], transactions: Transaction[]): number {
  return roundMoney(
    sumMoney(accounts.filter((a) => !a.is_savings).map((a) => accountBalance(a, transactions))) +
      unlinkedBalance(transactions),
  );
}

export function totalSaved(accounts: Account[], transactions: Transaction[]): number {
  return sumMoney(accounts.filter((a) => a.is_savings).map((a) => accountBalance(a, transactions)));
}

export interface CardUsage {
  card: Card;
  invoice: number;
  used: number;
  available: number;
  usageRate: number;
}

export function cardUsage(card: Card, transactions: Transaction[], period: Period): CardUsage {
  const cardTx = transactions.filter((t) => t.card_id === card.id && t.kind === "EXPENSE");
  const invoice = sumMoney(filterPeriod(cardTx, period).map((t) => t.amount as unknown as number));
  const used = sumMoney(cardTx.filter((t) => !t.paid).map((t) => t.amount as unknown as number));
  const limit = Number(card.credit_limit);
  const committed = Math.max(invoice, used);
  return {
    card,
    invoice,
    used: committed,
    available: roundMoney(limit - committed),
    usageRate: safeRate(committed, limit),
  };
}

export interface CategorySpend {
  categoryId: string | null;
  name: string;
  total: number;
  share: number;
}

export function spendByCategory(
  transactions: Transaction[],
  categories: Category[],
): CategorySpend[] {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const rootName = (id: string | null): { id: string | null; name: string } => {
    if (!id) return { id: null, name: "Sem categoria" };
    const cat = byId.get(id);
    if (!cat) return { id: null, name: "Sem categoria" };
    if (cat.parent_id) {
      const parent = byId.get(cat.parent_id);
      if (parent) return { id: parent.id, name: parent.name };
    }
    return { id: cat.id, name: cat.name };
  };

  const totals = new Map<string, { name: string; total: number; id: string | null }>();
  for (const tx of transactions.filter((t) => t.kind === "EXPENSE")) {
    const root = rootName(tx.category_id);
    const key = root.id ?? "none";
    const current = totals.get(key) ?? { name: root.name, total: 0, id: root.id };
    current.total = roundMoney(current.total + Number(tx.amount));
    totals.set(key, current);
  }
  const grand = sumMoney([...totals.values()].map((t) => t.total));
  return [...totals.values()]
    .map((entry) => ({
      categoryId: entry.id,
      name: entry.name,
      total: entry.total,
      share: safeRate(entry.total, grand),
    }))
    .sort((a, b) => b.total - a.total);
}

export interface InvestmentMetrics {
  invested: number;
  currentValue: number;
  profit: number;
  profitRate: number;
}

export function investmentMetrics(investments: Investment[]): InvestmentMetrics {
  const invested = sumMoney(investments.map((i) => Number(i.quantity) * Number(i.avg_price)));
  const currentValue = sumMoney(
    investments.map((i) => Number(i.quantity) * Number(i.current_price || i.avg_price)),
  );
  const profit = roundMoney(currentValue - invested);
  return { invested, currentValue, profit, profitRate: safeRate(profit, invested) };
}

export interface BudgetStatus {
  budget: Budget;
  categoryName: string;
  limit: number;
  spent: number;
  remaining: number;
  usageRate: number;
  exceeded: boolean;
}

export function budgetStatus(
  budgets: Budget[],
  transactions: Transaction[],
  categories: Category[],
): BudgetStatus[] {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const childrenOf = (id: string) => categories.filter((c) => c.parent_id === id).map((c) => c.id);

  return budgets
    .map((budget) => {
      const ids = new Set<string>([budget.category_id, ...childrenOf(budget.category_id)]);
      const spent = sumMoney(
        transactions
          .filter((t) => t.kind === "EXPENSE" && t.category_id && ids.has(t.category_id))
          .map((t) => t.amount as unknown as number),
      );
      const limit = Number(budget.limit_amount);
      return {
        budget,
        categoryName: byId.get(budget.category_id)?.name ?? "Categoria",
        limit,
        spent,
        remaining: roundMoney(limit - spent),
        usageRate: safeRate(spent, limit),
        exceeded: spent > limit,
      };
    })
    .sort((a, b) => b.usageRate - a.usageRate);
}

export interface GoalProgress {
  goal: Goal;
  progress: number;
  missing: number;
}

export function goalProgress(goal: Goal): GoalProgress {
  const target = Number(goal.target_amount);
  const current = Number(goal.current_amount);
  return {
    goal,
    progress: Math.min(safeRate(current, target), 100),
    missing: roundMoney(Math.max(target - current, 0)),
  };
}

export interface NetWorth {
  available: number;
  saved: number;
  invested: number;
  cardDebt: number;
  total: number;
}

export function netWorth(params: {
  accounts: Account[];
  transactions: Transaction[];
  investments: Investment[];
  cards: Card[];
  period: Period;
}): NetWorth {
  const available = totalAvailable(params.accounts, params.transactions);
  const saved = totalSaved(params.accounts, params.transactions);
  const invested = investmentMetrics(params.investments).currentValue;
  const cardDebt = sumMoney(
    params.cards.map((card) => cardUsage(card, params.transactions, params.period).invoice),
  );
  return {
    available,
    saved,
    invested,
    cardDebt,
    total: roundMoney(available + saved + invested - cardDebt),
  };
}

/** Future installments still to be paid (after the given date). */
export function futureInstallments(transactions: Transaction[], from: string): number {
  return sumMoney(
    transactions
      .filter((t) => t.installment_plan_id && t.date > from && t.kind === "EXPENSE")
      .map((t) => t.amount as unknown as number),
  );
}

export interface Projection {
  currentBalance: number;
  /** Receitas ainda previstas até o fim do período. */
  scheduledIncome: number;
  /** Despesas de regras recorrentes ainda previstas até o fim do período. */
  recurringExpenses: number;
  /** Parcelas que vencem até o fim do período. */
  installments: number;
  /** Demais despesas já lançadas com data futura no período. */
  otherExpenses: number;
  projectedBalance: number;
  negative: boolean;
}

/**
 * Projected balance at the end of the period: today's balance plus the income
 * and minus the expenses already scheduled (recurring rules, installments and
 * future-dated entries) after `from` and up to `to`. Card purchases are left out
 * because they leave the account only when the invoice is paid.
 */
export function projectBalance(params: {
  currentBalance: number;
  transactions: Transaction[];
  from: string;
  to: string;
}): Projection {
  // Previstos: o que ainda vai acontecer + recorrências do mês ainda não confirmadas.
  const monthStart = `${params.to.slice(0, 7)}-01`;
  const upcoming = params.transactions.filter(
    (t) =>
      t.date <= params.to &&
      !(t.installment_plan_id && t.paid) &&
      (t.date > params.from ||
        ((t.recurring_rule_id || t.installment_plan_id) &&
          !t.paid &&
          t.date >= monthStart &&
          t.date <= params.from)),
  );
  const sum = (rows: Transaction[]) => sumMoney(rows.map((t) => t.amount as unknown as number));
  const expenses = upcoming.filter((t) => t.kind === "EXPENSE" && !t.card_id);

  const scheduledIncome = sum(upcoming.filter((t) => t.kind === "INCOME"));
  const recurringExpenses = sum(expenses.filter((t) => t.recurring_rule_id));
  const installments = sum(expenses.filter((t) => !t.recurring_rule_id && t.installment_plan_id));
  const otherExpenses = sum(expenses.filter((t) => !t.recurring_rule_id && !t.installment_plan_id));
  const projectedBalance = roundMoney(
    params.currentBalance + scheduledIncome - recurringExpenses - installments - otherExpenses,
  );
  return {
    currentBalance: params.currentBalance,
    scheduledIncome,
    recurringExpenses,
    installments,
    otherExpenses,
    projectedBalance,
    negative: projectedBalance < 0,
  };
}

export function savingsPlan(income: number, targetRate: number, achieved: number) {
  const target = roundMoney((income * targetRate) / 100);
  return {
    target,
    achieved: roundMoney(achieved),
    progress: Math.min(safeRate(achieved, target), 100),
  };
}
