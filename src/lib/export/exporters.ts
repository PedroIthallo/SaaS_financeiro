/** Client-side exporters for report data (CSV, JSON, Excel and print/PDF). */

export type Row = Record<string, string | number | null | undefined>;

export interface Sheet {
  name: string;
  rows: Row[];
}

function download(content: BlobPart, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function escapeCsv(value: unknown): string {
  let text = value == null ? "" : String(value);
  // Neutraliza fórmulas (=, +, -, @) para que o Excel/Planilhas não as execute ao abrir o CSV.
  if (/^[=+\-@\t\r]/.test(text) && Number.isNaN(Number(text))) text = `'${text}`;
  return /[";\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function rowsToCsv(rows: Row[]): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]!);
  const lines = [headers.join(";")];
  for (const row of rows) {
    lines.push(headers.map((h) => escapeCsv(row[h])).join(";"));
  }
  return `\ufeff${lines.join("\n")}`;
}

export function exportCsv(rows: Row[], filename: string) {
  download(rowsToCsv(rows), `${filename}.csv`, "text/csv;charset=utf-8");
}

export function exportJson(data: unknown, filename: string) {
  download(JSON.stringify(data, null, 2), `${filename}.json`, "application/json");
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function sheetToTable(sheet: Sheet): string {
  if (sheet.rows.length === 0) return `<table><tr><td>Sem dados</td></tr></table>`;
  const headers = Object.keys(sheet.rows[0]!);
  const head = headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("");
  const body = sheet.rows
    .map((row) => `<tr>${headers.map((h) => `<td>${escapeHtml(row[h])}</td>`).join("")}</tr>`)
    .join("");
  return `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

/**
 * Multi-sheet Excel workbook using the SpreadsheetML/HTML workbook format,
 * which Excel, Numbers and LibreOffice all open with named tabs.
 */
export function exportExcel(sheets: Sheet[], filename: string) {
  const worksheets = sheets
    .map(
      (sheet) => `
      <x:ExcelWorksheet>
        <x:Name>${escapeHtml(sheet.name)}</x:Name>
        <x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions>
      </x:ExcelWorksheet>`,
    )
    .join("");

  const body = sheets
    .map((sheet) => `<div>${sheetToTable(sheet)}</div>`)
    .join('<br style="page-break-before:always" />');

  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
  <head><meta charset="utf-8" />
  <!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets>${worksheets}</x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
  <style>table{border-collapse:collapse}td,th{border:1px solid #999;padding:4px;font-family:Arial}</style>
  </head><body>${body}</body></html>`;

  download(html, `${filename}.xls`, "application/vnd.ms-excel");
}

/** PDF generation uses the browser print pipeline ("Salvar como PDF"). */
export function printReport() {
  window.print();
}
