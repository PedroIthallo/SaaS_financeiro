import type { Category, Transaction } from "@/lib/finance/types";
import type { StatementRow } from "./parse";

export const norm = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const NOISE = new Set([
  "compra",
  "no",
  "na",
  "de",
  "do",
  "da",
  "debito",
  "credito",
  "cartao",
  "pix",
  "pagamento",
  "pag",
  "transferencia",
  "transf",
  "enviada",
  "enviado",
  "recebida",
  "recebido",
  "com",
  "em",
  "ted",
  "doc",
  "via",
]);

/** Chave do estabelecimento: as primeiras palavras relevantes, sem números nem termos genéricos. */
export function merchantKey(description: string): string {
  return norm(description)
    .split(" ")
    .filter((word) => word.length > 1 && !/\d/.test(word) && !NOISE.has(word))
    .slice(0, 3)
    .join(" ");
}

type Rule = { test: RegExp; categories: string[]; kind: "EXPENSE" | "INCOME" };

const RULES: Rule[] = [
  {
    kind: "EXPENSE",
    test: /\b(delivery|ifood|rappi|uber eats|ze delivery)\b/,
    categories: ["Delivery", "Alimentação"],
  },
  {
    kind: "EXPENSE",
    test: /\b(mercado|supermercado|atacadao|assai|carrefour|pao de acucar|hortifruti|sacolao|dia supermercado|extra)\b/,
    categories: ["Mercado", "Alimentação"],
  },
  {
    kind: "EXPENSE",
    test: /\b(restaurante|lanchonete|padaria|pizzaria|burger|mcdonald|subway|cafeteria|cafe|bar e)\b/,
    categories: ["Restaurante", "Alimentação"],
  },
  {
    kind: "EXPENSE",
    test: /\b(uber|99 ?app|99pop|cabify|taxi|99)\b/,
    categories: ["Aplicativos", "Transporte"],
  },
  {
    kind: "EXPENSE",
    test: /\b(posto|shell|ipiranga|combustivel|gasolina|etanol|br mania)\b/,
    categories: ["Combustível", "Gasolina", "Automóvel"],
  },
  {
    kind: "EXPENSE",
    test: /\b(onibus|metro|bilhete unico|sptrans|cptm|bilhete)\b/,
    categories: ["Transporte público", "Transporte"],
  },
  {
    kind: "EXPENSE",
    test: /\b(netflix|spotify|disney|hbo|prime video|youtube|globoplay|deezer|apple com|google one|max)\b/,
    categories: ["Streaming", "Assinaturas", "Lazer"],
  },
  {
    kind: "EXPENSE",
    test: /\b(farmacia|drogaria|drogasil|droga raia|pacheco|panvel)\b/,
    categories: ["Farmácia", "Saúde"],
  },
  {
    kind: "EXPENSE",
    test: /\b(unimed|amil|sulamerica|plano de saude|hapvida)\b/,
    categories: ["Plano de saúde", "Saúde"],
  },
  { kind: "EXPENSE", test: /\b(academia|smart ?fit|bluefit)\b/, categories: ["Academia", "Saúde"] },
  {
    kind: "EXPENSE",
    test: /\b(energia|enel|cpfl|cemig|light|equatorial|neoenergia|celesc|copel)\b/,
    categories: ["Energia", "Moradia"],
  },
  {
    kind: "EXPENSE",
    test: /\b(agua|sabesp|copasa|sanepar|cedae|saneago)\b/,
    categories: ["Água", "Moradia"],
  },
  {
    kind: "EXPENSE",
    test: /\b(internet|fibra|vivo fibra|claro|tim|oi fibra)\b/,
    categories: ["Internet", "Moradia"],
  },
  { kind: "EXPENSE", test: /\baluguel\b/, categories: ["Aluguel", "Moradia"] },
  { kind: "EXPENSE", test: /\bcondominio\b/, categories: ["Condomínio", "Moradia"] },
  { kind: "EXPENSE", test: /\biptu\b/, categories: ["IPTU", "Impostos"] },
  { kind: "EXPENSE", test: /\bipva\b/, categories: ["IPVA", "Impostos"] },
  {
    kind: "EXPENSE",
    test: /\b(irpf|imposto de renda|darf)\b/,
    categories: ["Imposto de renda", "Impostos"],
  },
  {
    kind: "EXPENSE",
    test: /\b(amazon|mercado livre|mercadolivre|shopee|magalu|magazine luiza|americanas|aliexpress|shein|kabum)\b/,
    categories: ["Compras"],
  },
  {
    kind: "EXPENSE",
    test: /\b(escola|faculdade|curso|udemy|alura|mensalidade escolar)\b/,
    categories: ["Cursos", "Educação"],
  },
  {
    kind: "EXPENSE",
    test: /\b(cdb|tesouro direto|rdb|corretora|aplicacao|investimento|nuinvest|xp inv)\b/,
    categories: ["Aportes", "Investimentos"],
  },
  {
    kind: "EXPENSE",
    test: /\b(tarifa|iof|anuidade|juros|encargos)\b/,
    categories: ["Serviços", "Outros"],
  },
  {
    kind: "INCOME",
    test: /\b(salario|folha|proventos|pagamento de salario)\b/,
    categories: ["Salário"],
  },
  { kind: "INCOME", test: /\b(dividendo|jcp|juros sobre capital)\b/, categories: ["Dividendos"] },
  {
    kind: "INCOME",
    test: /\b(rendimento|rend pago|rendimentos|poupanca|cdb)\b/,
    categories: ["Rendimentos"],
  },
];

export interface Suggestion {
  categoryId: string | null;
  source: "history" | "rule" | null;
}

export function suggestCategories(
  rows: { description: string; kind: "INCOME" | "EXPENSE" }[],
  categories: Category[],
  history: Transaction[],
): Suggestion[] {
  const byName = new Map<string, Category>();
  for (const category of categories) {
    // Se houver nome repetido (ex.: "Manutenção"), fica a primeira.
    const key = `${category.kind}:${norm(category.name)}`;
    if (!byName.has(key)) byName.set(key, category);
  }

  // Histórico: o que o usuário já classificou para o mesmo estabelecimento.
  const votes = new Map<string, Map<string, number>>();
  for (const tx of history) {
    if (!tx.category_id || tx.kind === "TRANSFER") continue;
    const key = `${tx.kind}:${merchantKey(tx.description)}`;
    if (key.endsWith(":")) continue;
    const bucket = votes.get(key) ?? new Map<string, number>();
    bucket.set(tx.category_id, (bucket.get(tx.category_id) ?? 0) + 1);
    votes.set(key, bucket);
  }
  const known = new Set(categories.map((c) => c.id));

  return rows.map((row) => {
    const mk = merchantKey(row.description);
    if (mk) {
      const bucket = votes.get(`${row.kind}:${mk}`);
      if (bucket) {
        const best = [...bucket.entries()].sort((a, b) => b[1] - a[1])[0];
        if (best && known.has(best[0])) return { categoryId: best[0], source: "history" as const };
      }
    }
    const text = norm(row.description);
    for (const rule of RULES) {
      if (rule.kind !== row.kind || !rule.test.test(text)) continue;
      for (const name of rule.categories) {
        const category = byName.get(`${row.kind}:${norm(name)}`);
        if (category) return { categoryId: category.id, source: "rule" as const };
      }
    }
    return { categoryId: null, source: null };
  });
}

/** Marca lançamentos do extrato que já parecem existir (mesmo valor, mesmo tipo e data a ±2 dias). */
export function findDuplicates(
  rows: StatementRow[],
  existing: Transaction[],
  scope: { accountId: string | null; cardId: string | null },
): boolean[] {
  const day = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);
  const pool = existing.filter((tx) => {
    if (tx.kind === "TRANSFER") return false;
    if (scope.cardId) return tx.card_id === scope.cardId;
    if (scope.accountId) return tx.account_id === scope.accountId || tx.account_id === null;
    return true;
  });
  const index = new Map<string, number[]>();
  for (const tx of pool) {
    const key = `${tx.kind}:${Math.round(Number(tx.amount) * 100)}`;
    const list = index.get(key) ?? [];
    list.push(day(tx.date));
    index.set(key, list);
  }
  return rows.map((row) => {
    const kind = row.amount < 0 ? "EXPENSE" : "INCOME";
    const days = index.get(`${kind}:${Math.round(Math.abs(row.amount) * 100)}`) ?? [];
    const d = day(row.date);
    return days.some((other) => Math.abs(other - d) <= 2);
  });
}
