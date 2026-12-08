import type { Account } from "./types";

/** Nome completo da conta: cofres aparecem como "Nubank › Viagem". */
export function accountLabel(account: Account, all: Account[]): string {
  const parent = account.parent_account_id
    ? all.find((a) => a.id === account.parent_account_id)
    : undefined;
  return parent ? `${parent.name} › ${account.name}` : account.name;
}

export interface AccountGroup {
  account: Account;
  /** Cofres (cofrinhos, caixinhas) dentro da conta. */
  vaults: Account[];
}

/** Agrupa as contas: cada conta de origem com os seus cofres; cofres órfãos viram contas. */
export function groupAccounts(accounts: Account[]): AccountGroup[] {
  const ids = new Set(accounts.map((a) => a.id));
  const isVault = (a: Account) => a.parent_account_id !== null && ids.has(a.parent_account_id);
  return accounts
    .filter((a) => !isVault(a))
    .map((account) => ({
      account,
      vaults: accounts.filter((a) => a.parent_account_id === account.id),
    }));
}

/** Sugestões de instituição para o cadastro de contas. */
export const INSTITUTION_SUGGESTIONS = [
  "Nubank",
  "Mercado Pago",
  "Inter",
  "Itaú",
  "Bradesco",
  "Santander",
  "Banco do Brasil",
  "Caixa",
  "C6 Bank",
  "PicPay",
  "PagBank",
  "Neon",
  "BTG Pactual",
  "XP",
  "Will Bank",
  "Sicoob",
];

/** Rendimento mensal estimado (juros compostos) a partir de uma taxa anual em %. */
export function monthlyYield(
  balance: number,
  annualRatePercent: number | null | undefined,
): number {
  if (!annualRatePercent || annualRatePercent <= 0 || balance <= 0) return 0;
  const monthly = Math.pow(1 + annualRatePercent / 100, 1 / 12) - 1;
  return Math.round(balance * monthly * 100) / 100;
}
