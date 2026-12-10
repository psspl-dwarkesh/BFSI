// One entry point for an uploaded table: an Excel workbook (.xlsx) or a CSV file, told apart by their bytes rather
// than by the name the browser sends. CSV follows RFC 4180 (quoted fields, doubled quotes, line breaks inside
// quotes) and also reads the semicolon and tab separated files some Excel locales save. Old binary .xls files are
// refused with a plain way forward.
//
// Plain module with no Next.js imports: the tests load it under Node.

import { readXlsx, SpreadsheetError, type SheetRow } from './xlsx.ts';

export { SpreadsheetError, type SheetRow } from './xlsx.ts';

export type SpreadsheetFormat = 'xlsx' | 'csv';

function startsWith(bytes: Uint8Array, sig: number[]): boolean {
  return sig.every((b, i) => bytes[i] === b);
}

/** Decodes CSV bytes: UTF-8 (with or without a byte order mark) or UTF-16 with a byte order mark. */
export function decodeText(bytes: Uint8Array): string {
  if (startsWith(bytes, [0xff, 0xfe])) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  if (startsWith(bytes, [0xfe, 0xff])) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  const text = new TextDecoder('utf-8').decode(bytes);
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/** The separator the header line uses: comma unless semicolons or tabs clearly dominate. */
function detectSeparator(text: string): string {
  let inQuotes = false;
  const counts: Record<string, number> = { ',': 0, ';': 0, '\t': 0 };
  for (const ch of text) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && (ch === '\n' || ch === '\r')) break;
    else if (!inQuotes && ch in counts) counts[ch] += 1;
  }
  if (counts[';'] > counts[','] && counts[';'] >= counts['\t']) return ';';
  if (counts['\t'] > counts[',']) return '\t';
  return ',';
}

/** Records of a CSV text, numbered from 1 like spreadsheet rows; empty records are dropped. */
export function parseCsv(text: string, opts: { maxRows?: number } = {}): SheetRow[] {
  const sep = detectSeparator(text);
  const rows: SheetRow[] = [];
  let record = 1;
  let cells: string[] = [];
  let field = '';
  let quoted = false;
  let wasQuoted = false;
  const endField = () => { cells.push(wasQuoted ? field : field.trim()); field = ''; wasQuoted = false; };
  const endRecord = () => {
    endField();
    while (cells.length && cells[cells.length - 1].trim() === '') cells.pop();
    if (cells.length) {
      rows.push({ rowNo: record, cells: cells.map((c) => c.trim()) });
      if (opts.maxRows !== undefined && rows.length > opts.maxRows + 1) {
        throw new SpreadsheetError('too_many_rows', `The file has more than ${opts.maxRows} rows. Split it into smaller files.`);
      }
    }
    cells = [];
    record += 1;
  };
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 1; } else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"' && field.trim() === '') { quoted = true; wasQuoted = true; field = ''; continue; }
    if (ch === sep) { endField(); continue; }
    if (ch === '\r') { if (text[i + 1] === '\n') i += 1; endRecord(); continue; }
    if (ch === '\n') { endRecord(); continue; }
    field += ch;
  }
  if (quoted) throw new SpreadsheetError('csv_quote', 'A quoted value in the file is never closed. Check the file and retry.');
  if (field !== '' || cells.length) endRecord();
  return rows;
}

/** A CSV text with a byte order mark, so Excel opens Hindi names correctly. */
export function writeCsv(rows: string[][]): string {
  const cell = (v: string) => (/[",\r\n]|^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return `﻿${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
}

/**
 * Reads an uploaded table. Throws SpreadsheetError with a message a person can act on when the file is not a
 * workbook or CSV, or has more than `maxRows` rows after the header.
 */
export function readSpreadsheet(bytes: Uint8Array, opts: { maxRows?: number } = {}): { format: SpreadsheetFormat; rows: SheetRow[] } {
  if (!bytes.length) throw new SpreadsheetError('empty', 'The file is empty.');
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) return { format: 'xlsx', rows: readXlsx(bytes, opts) };
  if (startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0])) {
    throw new SpreadsheetError('xls', 'This is an older Excel file (.xls). In Excel choose Save As, then Excel Workbook (.xlsx) or CSV, and upload that.');
  }
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46])) throw new SpreadsheetError('pdf', 'This is a PDF. Upload the Excel workbook (.xlsx) or a CSV file.');
  const text = decodeText(bytes);
  // Binary content decodes with NUL characters or replacement marks: not a CSV.
  if (text.includes('\u0000') || (text.match(/�/g)?.length ?? 0) > 3) {
    throw new SpreadsheetError('binary', 'The file is not an Excel workbook (.xlsx) or a CSV file.');
  }
  return { format: 'csv', rows: parseCsv(text, opts) };
}
