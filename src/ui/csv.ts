// CSV building with spreadsheet-formula neutralisation. A cell that would be read as a formula
// (starts with = + - @, tab or carriage return, even after leading whitespace) is prefixed with a
// single quote so a spreadsheet shows it as text. Cells are quoted and doubled where needed, rows
// end with CRLF, and the file starts with a UTF-8 BOM so Excel reads non-ASCII correctly.

const FORMULA_LEAD = /^[=+\-@\t\r]/;

export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let s = String(value);
  if (FORMULA_LEAD.test(s.replace(/^\s+/, ''))) s = `'${s}`;
  if (/[",\r\n]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export type CsvRow = ReadonlyArray<unknown>;

/** Build a CSV string from a header row and body rows. An optional note is appended as a final row. */
export function toCsv(headers: CsvRow, rows: ReadonlyArray<CsvRow>, note?: string): string {
  const lines = [headers.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))];
  if (note) lines.push('', csvCell(note));
  return `﻿${lines.join('\r\n')}\r\n`;
}
