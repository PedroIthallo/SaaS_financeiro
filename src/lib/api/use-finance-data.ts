import { useMemo } from "react";

import {
  budgetStatus,
  cardUsage,
  filterPeriod,
  futureInstallments,
  goalProgress,
  investmentMetrics,
  netWorth,
  projectBalance,
  savingsPlan,
  spendByCategory,
  summarizeCashflow,
  totalAvailable,
  totalSaved,
} from "@/lib/finance/calculations";
import { buildAlerts } from "@/lib/finance/alerts";
import { isoDate, lastMonths, monthPeriod, previousMonthPeriod } from "@/lib/finance/dates";
import { roundMoney, safeRate, sumMoney } from "@/lib/finance/money";
import {
  useAccounts,
  useBudgets,
  useCards,
  useCategories,
  useGoals,
  useInvestments,
  useProfile,
  useRecurringRules,
  useTransactions,
} from "./queries";

/** Aggregates every finance query into the derived metrics used by the UI. */
export function useFinanceData(reference: Date) {
  const profile = useProfile();
  const categories = useCategories();
  const accounts = useAccounts();
  const cards = useCards();
  const transactions = useTransactions();
  const recurring = useRecurringRules();
  const investments = useInvestments();
  const goals = useGoals();
  const budgets = useBudgets();

  const loading =
    transactions.isLoading || accounts.isLoading || categories.isLoading || cards.isLoading;

  const derived = useMemo(() => {
    const period = monthPeriod(reference);
    const previous = previousMonthPeriod(reference);
    const txAll = transactions.data ?? [];
    const txMonth = filterPeriod(txAll, period);
    const txPrev = filterPeriod(txAll, previous);
    const cats = categories.data ?? [];
    const accs = accounts.data ?? [];
    const cardList = cards.data ?? [];
    const invs = investments.data ?? [];

    const summary = summarizeCashflow(txMonth);
    const previousSummary = summarizeCashflow(txPrev);
    const monthBudgets = (budgets.data ?? []).filter(
      (b) => b.month.slice(0, 7) === period.from.slice(0, 7),
    );

    const usages = cardList.map((card) => cardUsage(card, txAll, period));
    const budgetList = budgetStatus(monthBudgets, txMonth, cats);
    const goalList = (goals.data ?? []).map(goalProgress);
    const worth = netWorth({
      accounts: accs,
      transactions: txAll,
      investments: invs,
      cards: cardList,
      period,
    });

    const recurringMonthly = sumMoney(
      (recurring.data ?? [])
        .filter((rule) => !rule.paused && rule.kind === "EXPENSE")
        .map((rule) => rule.amount as unknown as number),
    );
    const upcomingInstallments = futureInstallments(txAll, isoDate(reference));
    const projection = projectBalance({
      currentBalance: totalAvailable(accs, txAll),
      recurringExpenses: recurringMonthly,
      installments: upcomingInstallments,
    });

    const targetRate = Number(profile.data?.savings_target_rate ?? 20);
    const plan = savingsPlan(summary.income, targetRate, summary.balance);

    const history = lastMonths(reference, 6).map((month) => {
      const p = monthPeriod(month);
      const rows = filterPeriod(txAll, p);
      const s = summarizeCashflow(rows);
      return {
        month,
        label: p.from.slice(0, 7),
        income: s.income,
        expense: s.expense,
        balance: s.balance,
        savingsRate: s.savingsRate,
      };
    });

    const expenseChangeRate = previousSummary.expense
      ? safeRate(roundMoney(summary.expense - previousSummary.expense), previousSummary.expense)
      : 0;

    const alerts = buildAlerts({
      budgets: budgetList,
      cards: usages,
      goals: goalList,
      projection,
      savingsRate: summary.savingsRate,
      targetRate,
      expenseChangeRate,
      today: reference,
    });

    return {
      period,
      previousPeriod: previous,
      transactions: txAll,
      monthTransactions: txMonth,
      summary,
      previousSummary,
      expenseChangeRate,
      incomeChangeRate: previousSummary.income
        ? safeRate(roundMoney(summary.income - previousSummary.income), previousSummary.income)
        : 0,
      categorySpend: spendByCategory(txMonth, cats),
      cardUsages: usages,
      budgetStatuses: budgetList,
      goalProgresses: goalList,
      investmentMetrics: investmentMetrics(invs),
      netWorth: worth,
      available: totalAvailable(accs, txAll),
      saved: totalSaved(accs, txAll),
      projection,
      savingsPlan: plan,
      targetRate,
      history,
      alerts,
      upcomingInstallments,
      recurringMonthly,
    };
  }, [
    reference,
    transactions.data,
    categories.data,
    accounts.data,
    cards.data,
    investments.data,
    goals.data,
    budgets.data,
    recurring.data,
    profile.data,
  ]);

  return {
    loading,
    profile: profile.data ?? null,
    categories: categories.data ?? [],
    accounts: accounts.data ?? [],
    cards: cards.data ?? [],
    investments: investments.data ?? [],
    goals: goals.data ?? [],
    budgets: budgets.data ?? [],
    recurringRules: recurring.data ?? [],
    ...derived,
  };
}
