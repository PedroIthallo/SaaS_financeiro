/** Modelo oficial da planilha. Usado na tela (modelo) e no servidor (validação do cabeçalho). */
export const SHEET_NAME = "Lançamentos";

export const SHEET_COLUMNS = [
  { key: "date", header: "Data", note: "dd/mm/aaaa", example: "09/12/2026" },
  { key: "description", header: "Descrição", note: "texto curto", example: "Mercado" },
  { key: "amount", header: "Valor", note: "ex.: 45,90", example: "45,90" },
  { key: "kind", header: "Tipo", note: "Despesa ou Receita", example: "Despesa" },
  {
    key: "category",
    header: "Categoria",
    note: "igual à do app (opcional)",
    example: "Alimentação",
  },
  {
    key: "account",
    header: "Conta ou cartão",
    note: "igual ao do app (opcional)",
    example: "Nubank",
  },
  { key: "person", header: "Pessoa", note: "quem gastou (opcional)", example: "Maria" },
  { key: "status", header: "Status", note: "NÃO preencher: o app escreve", example: "" },
] as const;

export const SHEET_HEADERS: string[] = SHEET_COLUMNS.map((c) => c.header);
export const SHEET_LAST_COLUMN = "H";
export const STATUS_IN_INBOX = "Na caixa de entrada";

/** Célula onde o dono da planilha cola o código de verificação (prova de que a planilha é dele). */
export const PROOF_CELL = "J1";
