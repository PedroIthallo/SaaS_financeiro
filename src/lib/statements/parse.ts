/** Leitura de extratos bancários (OFX e CSV) no próprio navegador: o arquivo não é enviado a ninguém. */

export interface StatementRow {
  /** yyyy-mm-dd */
  date: string;
  description: string;
  /** Com sinal: negativo = saiu da conta, positivo = entrou. */
  amount: number;
  /** Identificador do banco (OFX), quando existe. */
  externalId?: string;
}

export class StatementError extends Error {}

const MAX_ROWS = 2000;

function decode(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder("windows-1252").decode(buffer);
  }
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function validDate(y: number, m: number, d: number): string | null {
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) {
    return null;
  }
  if (y < 2000 || y > 2100) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

export function parseDateText(raw: string): string | null {
  const text = raw.trim();
  let m = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  if (m) return validDate(Number(m[3]), Number(m[2]), Number(m[1]));
  m = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2})$/);
  if (m) return validDate(2000 + Number(m[3]), Number(m[2]), Number(m[1]));
  m = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return validDate(Number(m[1]), Number(m[2]), Number(m[3]));
  m = text.match(/^(\d{4})(\d{2})(\d{2})/);
  if (m) return validDate(Number(m[1]), Number(m[2]), Number(m[3]));
  return null;
}

/** "1.234,56", "-45.90", "R$ 12,00", "(30,00)", "30,00-" → número com sinal. */
export function parseMoney(raw: string): number | null {
  let text = raw.trim();
  if (!text) return null;
  let negative = false;
  if (/^\(.*\)$/.test(text)) {
    negative = true;
    text = text.slice(1, -1);
  }
  if (/-\s*$/.test(text)) negative = true;
  if (/^\s*-/.test(text)) negative = true;
  text = text.replace(/[^\d.,]/g, "");
  if (!text) return null;
  const lastComma = text.lastIndexOf(",");
  const lastDot = text.lastIndexOf(".");
  if (lastComma > lastDot) text = text.replace(/\./g, "").replace(",", ".");
  else if (lastDot > lastComma && lastComma !== -1) text = text.replace(/,/g, "");
  else if (lastComma !== -1) text = text.replace(",", ".");
  const value = Number(text);
  if (!Number.isFinite(value) || value > 100_000_000) return null;
  return negative ? -value : value;
}

const clean = (value: string) => value.replace(/\s+/g, " ").trim().slice(0, 140);

// ---------------------------------------------------------------- OFX
function ofxTag(block: string, tag: string): string {
  const match = block.match(new RegExp(`<${tag}>([^<\\r\\n]*)`, "i"));
  return match?.[1]?.trim() ?? "";
}

export function parseOfx(text: string): StatementRow[] {
  const rows: StatementRow[] = [];
  const blocks =
    text.match(/<STMTTRN>[\s\S]*?(?=<\/STMTTRN>|<STMTTRN>|<\/BANKTRANLIST>|$)/gi) ?? [];
  for (const block of blocks) {
    const date = parseDateText(ofxTag(block, "DTPOSTED"));
    const amount = parseMoney(ofxTag(block, "TRNAMT"));
    const description = clean(ofxTag(block, "MEMO") || ofxTag(block, "NAME"));
    if (!date || amount === null || amount === 0 || !description) continue;
    const id = ofxTag(block, "FITID");
    rows.push({ date, description, amount, ...(id ? { externalId: id } : {}) });
  }
  return rows;
}

// ---------------------------------------------------------------- CSV
function splitCsv(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim())) rows.push(row);
  return rows;
}

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();

const DATE_HEADERS = ["data", "date", "dt", "data lancamento", "data da compra", "data mov"];
const DESC_HEADERS = [
  "descricao",
  "historico",
  "lancamento",
  "estabelecimento",
  "title",
  "memo",
  "detalhes",
  "description",
  "nome",
];
const AMOUNT_HEADERS = ["valor", "amount", "value", "valor (r$)", "quantia"];
const CREDIT_HEADERS = ["credito", "entrada", "creditos", "credit"];
const DEBIT_HEADERS = ["debito", "saida", "debitos", "debit"];

function findCol(headers: string[], names: string[]) {
  const exact = headers.findIndex((h) => names.includes(h));
  if (exact >= 0) return exact;
  return headers.findIndex((h) => names.some((n) => h.includes(n)));
}

export function parseCsv(text: string): StatementRow[] {
  const sample = text.split(/\r?\n/).slice(0, 5).join("\n");
  const counts = [";", ",", "\t"].map((d) => sample.split(d).length - 1);
  const delimiter = [";", ",", "\t"][counts.indexOf(Math.max(...counts))] ?? ";";
  const table = splitCsv(text, delimiter);

  // O cabeçalho é a primeira linha que tem coluna de data e de valor/crédito/débito.
  let headerIndex = -1;
  let cols = { date: -1, desc: -1, amount: -1, credit: -1, debit: -1 };
  for (let i = 0; i < Math.min(table.length, 15); i++) {
    const headers = table[i]!.map(norm);
    const found = {
      date: findCol(headers, DATE_HEADERS),
      desc: findCol(headers, DESC_HEADERS),
      amount: findCol(headers, AMOUNT_HEADERS),
      credit: findCol(headers, CREDIT_HEADERS),
      debit: findCol(headers, DEBIT_HEADERS),
    };
    if (found.date >= 0 && found.desc >= 0 && (found.amount >= 0 || found.debit >= 0)) {
      headerIndex = i;
      cols = found;
      break;
    }
  }
  if (headerIndex < 0) {
    throw new StatementError(
      "Não encontrei as colunas de data, descrição e valor. Confira se o arquivo é um extrato em CSV.",
    );
  }

  const rows: StatementRow[] = [];
  for (const line of table.slice(headerIndex + 1)) {
    const date = parseDateText(line[cols.date] ?? "");
    const description = clean(line[cols.desc] ?? "");
    let amount: number | null = null;
    if (cols.amount >= 0) amount = parseMoney(line[cols.amount] ?? "");
    if (amount === null && (cols.credit >= 0 || cols.debit >= 0)) {
      const credit = cols.credit >= 0 ? parseMoney(line[cols.credit] ?? "") : null;
      const debit = cols.debit >= 0 ? parseMoney(line[cols.debit] ?? "") : null;
      if (credit) amount = Math.abs(credit);
      else if (debit) amount = -Math.abs(debit);
    }
    if (!date || !description || amount === null || amount === 0) continue;
    rows.push({ date, description, amount });
  }
  return rows;
}

// ---------------------------------------------------------------- entrada
export type StatementFileKind = "ofx" | "csv" | "pdf";

export function fileKind(file: File): StatementFileKind | null {
  const name = file.name.toLowerCase();
  if (name.endsWith(".ofx") || name.endsWith(".qfx")) return "ofx";
  if (name.endsWith(".csv") || name.endsWith(".txt")) return "csv";
  if (name.endsWith(".pdf") || file.type === "application/pdf") return "pdf";
  return null;
}

export async function parseStatementFile(file: File): Promise<StatementRow[]> {
  if (file.size > 5 * 1024 * 1024) throw new StatementError("O arquivo passa de 5 MB.");
  const kind = fileKind(file);
  if (kind !== "ofx" && kind !== "csv") throw new StatementError("Formato não suportado aqui.");
  const text = decode(await file.arrayBuffer());
  const rows = kind === "ofx" ? parseOfx(text) : parseCsv(text);
  if (rows.length === 0) {
    throw new StatementError("Não encontrei lançamentos nesse arquivo.");
  }
  return rows.slice(0, MAX_ROWS);
}
