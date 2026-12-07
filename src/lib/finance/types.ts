import type { Database } from "@/integrations/supabase/types";

export type Tables = Database["public"]["Tables"];

export type Profile = Tables["profiles"]["Row"];
export type Category = Tables["categories"]["Row"];
export type Account = Tables["accounts"]["Row"];
export type Card = Tables["cards"]["Row"];
export type Transaction = Tables["transactions"]["Row"];
export type RecurringRule = Tables["recurring_rules"]["Row"];
export type InstallmentPlan = Tables["installment_plans"]["Row"];
export type Investment = Tables["investments"]["Row"];
export type Goal = Tables["goals"]["Row"];
export type Budget = Tables["budgets"]["Row"];

export type TxKind = Database["public"]["Enums"]["tx_kind"];
export type TxNature = Database["public"]["Enums"]["tx_nature"];
export type AccountType = Database["public"]["Enums"]["account_type"];
export type PaymentMethod = Database["public"]["Enums"]["payment_method"];
export type RecurrenceFreq = Database["public"]["Enums"]["recurrence_freq"];
export type InvestmentType = Database["public"]["Enums"]["investment_type"];
export type GoalStatus = Database["public"]["Enums"]["goal_status"];

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  CHECKING: "Conta corrente",
  SAVINGS: "Poupança",
  WALLET: "Carteira",
  DIGITAL: "Conta digital",
  INVESTMENT: "Conta investimento",
  OTHER: "Outra",
};

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  CASH: "Dinheiro",
  DEBIT: "Débito",
  CREDIT: "Crédito",
  PIX: "Pix",
  TRANSFER: "Transferência",
  BOLETO: "Boleto",
  OTHER: "Outro",
};

export const FREQ_LABEL: Record<RecurrenceFreq, string> = {
  WEEKLY: "Semanal",
  MONTHLY: "Mensal",
  QUARTERLY: "Trimestral",
  YEARLY: "Anual",
};

export const INVESTMENT_TYPE_LABEL: Record<InvestmentType, string> = {
  RENDA_FIXA: "Renda fixa",
  ACOES: "Ações",
  FIIS: "FIIs",
  ETFS: "ETFs",
  CRIPTO: "Cripto",
  PREVIDENCIA: "Previdência",
  OUTROS: "Outros",
};

export const GOAL_STATUS_LABEL: Record<GoalStatus, string> = {
  ACTIVE: "Ativa",
  DONE: "Concluída",
  PAUSED: "Pausada",
  CANCELLED: "Cancelada",
};
