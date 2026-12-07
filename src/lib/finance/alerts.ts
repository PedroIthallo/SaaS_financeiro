import { differenceInCalendarDays, parseISO } from "date-fns";

import type { BudgetStatus, CardUsage, GoalProgress, Projection } from "./calculations";
import { formatCurrency, formatPercent } from "./money";

export type AlertLevel = "danger" | "warning" | "success";

export interface FinanceAlert {
  id: string;
  level: AlertLevel;
  title: string;
  detail: string;
}

export function buildAlerts(params: {
  budgets: BudgetStatus[];
  cards: CardUsage[];
  goals: GoalProgress[];
  projection: Projection;
  savingsRate: number;
  targetRate: number;
  expenseChangeRate: number;
  today: Date;
}): FinanceAlert[] {
  const alerts: FinanceAlert[] = [];

  for (const budget of params.budgets) {
    if (budget.exceeded) {
      alerts.push({
        id: `budget-${budget.budget.id}`,
        level: "danger",
        title: `Orçamento de ${budget.categoryName} excedido`,
        detail: `Limite ${formatCurrency(budget.limit)} • gasto ${formatCurrency(budget.spent)}`,
      });
    } else if (budget.usageRate >= 85) {
      alerts.push({
        id: `budget-near-${budget.budget.id}`,
        level: "warning",
        title: `${budget.categoryName} perto do limite`,
        detail: `${formatPercent(budget.usageRate)} do orçamento consumido`,
      });
    }
  }

  for (const usage of params.cards) {
    if (usage.usageRate >= 80) {
      alerts.push({
        id: `card-${usage.card.id}`,
        level: "warning",
        title: `Cartão ${usage.card.name} com limite comprometido`,
        detail: `${formatPercent(usage.usageRate)} utilizado • disponível ${formatCurrency(usage.available)}`,
      });
    }
    const dueDay = usage.card.due_day;
    const today = params.today.getDate();
    if (dueDay - today <= 5 && dueDay - today >= 0 && usage.invoice > 0) {
      alerts.push({
        id: `card-due-${usage.card.id}`,
        level: "warning",
        title: `Fatura do ${usage.card.name} vence dia ${dueDay}`,
        detail: `Valor atual ${formatCurrency(usage.invoice)}`,
      });
    }
  }

  for (const goal of params.goals) {
    if (!goal.goal.deadline || goal.goal.status !== "ACTIVE") continue;
    const days = differenceInCalendarDays(parseISO(goal.goal.deadline), params.today);
    if (days < 0 && goal.progress < 100) {
      alerts.push({
        id: `goal-late-${goal.goal.id}`,
        level: "danger",
        title: `Meta "${goal.goal.name}" atrasada`,
        detail: `Faltam ${formatCurrency(goal.missing)}`,
      });
    } else if (goal.progress >= 100) {
      alerts.push({
        id: `goal-done-${goal.goal.id}`,
        level: "success",
        title: `Meta "${goal.goal.name}" atingida`,
        detail: "Parabéns, objetivo concluído.",
      });
    }
  }

  if (params.projection.negative) {
    alerts.push({
      id: "projection",
      level: "danger",
      title: "Saldo projetado negativo",
      detail: `Considerando o que está previsto até o fim do mês: ${formatCurrency(params.projection.projectedBalance)}`,
    });
  }

  if (params.expenseChangeRate >= 15) {
    alerts.push({
      id: "expense-growth",
      level: "warning",
      title: "Aumento significativo de gastos",
      detail: `Despesas ${formatPercent(params.expenseChangeRate)} acima do mês anterior`,
    });
  }

  if (params.savingsRate < params.targetRate) {
    alerts.push({
      id: "savings-rate",
      level: "warning",
      title: "Taxa de economia abaixo da meta",
      detail: `Atual ${formatPercent(params.savingsRate)} • meta ${formatPercent(params.targetRate)}`,
    });
  } else {
    alerts.push({
      id: "savings-rate-ok",
      level: "success",
      title: "Meta de economia em dia",
      detail: `Taxa atual ${formatPercent(params.savingsRate)}`,
    });
  }

  return alerts;
}
