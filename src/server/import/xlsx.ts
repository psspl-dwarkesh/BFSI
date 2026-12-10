// Reads and writes the plain .xlsx workbooks the people import uses, with no third-party package.
//
// An .xlsx file is a zip archive of XML parts. The central directory at the end of the archive lists every part;
// each part is stored or deflated (raw DEFLATE, which Node's zlib reads). The workbook names its sheets, a
// relationships part points each sheet at its XML, shared strings hold the text and the sheet holds the cells.
// Only what a table of values needs is read: the first worksheet, its cell values (a formula's cached value) and
// shared or inline text. Styles, merged cells and number formats are ignored, so a date typed into Excel arrives
// as its serial number and the import's date reader handles that.
//
// Plain module with no Next.js imports: the tests load it under Node.

import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';

export type SheetRow = { rowNo: number; cells: string[] };

export class SpreadsheetError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

const SIG_LOCAL = 0x04034b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_END = 0x06054b50;

/** Guards against archives that expand to far more than a table of rows can need. */
const MAX_ENTRIES = 2_000;
const MAX_PART_BYTES = 16 * 1024 * 1024;
const MAX_TOTAL_BYTES = 40 * 1024 * 1024;
const MAX_COLUMNS = 60;

type ZipEntry = { name: string; method: number; flags: number; compressedSize: number; size: number; localOffset: number };

function view(bytes: Uint8Array): Buffer {
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

/** The central directory of a zip archive. Throws SpreadsheetError for anything that is not a readable zip. */
export function listZip(bytes: Uint8Array): ZipEntry[] {
  const buf = view(bytes);
  if (buf.length < 22) throw new SpreadsheetError('not_zip', 'The file is not a valid .xlsx workbook.');
  let end = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i -= 1) {
    if (buf.readUInt32LE(i) === SIG_END) { end = i; break; }
  }
  if (end < 0) throw new SpreadsheetError('not_zip', 'The file is not a valid .xlsx workbook.');
  const count = buf.readUInt16LE(end + 10);
  const dirOffset = buf.readUInt32LE(end + 16);
  if (count === 0xffff || dirOffset === 0xffffffff) throw new SpreadsheetError('zip64', 'The workbook is too large. Split it into smaller files.');
  if (count > MAX_ENTRIES) throw new SpreadsheetError('too_many_parts', 'The workbook has too many parts to read.');
  const entries: ZipEntry[] = [];
  let p = dirOffset;
  for (let n = 0; n < count; n += 1) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== SIG_CENTRAL) throw new SpreadsheetError('corrupt', 'The workbook is damaged. Save it again and retry.');
    const nameLength = buf.readUInt16LE(p + 28);
    const extraLength = buf.readUInt16LE(p + 30);
    const commentLength = buf.readUInt16LE(p + 32);
    entries.push({
      flags: buf.readUInt16LE(p + 8),
      method: buf.readUInt16LE(p + 10),
      compressedSize: buf.readUInt32LE(p + 20),
      size: buf.readUInt32LE(p + 24),
      localOffset: buf.readUInt32LE(p + 42),
      name: buf.toString('utf8', p + 46, p + 46 + nameLength),
    });
    p += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

/** The uncompressed bytes of one part. */
export function readZipEntry(bytes: Uint8Array, entry: ZipEntry): Buffer {
  const buf = view(bytes);
  if (entry.flags & 0x1) throw new SpreadsheetError('encrypted', 'The workbook is password protected. Remove the password and retry.');
  if (entry.size > MAX_PART_BYTES) throw new SpreadsheetError('too_large', 'The workbook is too large. Split it into smaller files.');
  const at = entry.localOffset;
  if (at + 30 > buf.length || buf.readUInt32LE(at) !== SIG_LOCAL) throw new SpreadsheetError('corrupt', 'The workbook is damaged. Save it again and retry.');
  const start = at + 30 + buf.readUInt16LE(at + 26) + buf.readUInt16LE(at + 28);
  const end = start + entry.compressedSize;
  if (end > buf.length) throw new SpreadsheetError('corrupt', 'The workbook is damaged. Save it again and retry.');
  const data = buf.subarray(start, end);
  if (entry.method === 0) return Buffer.from(data);
  if (entry.method !== 8) throw new SpreadsheetError('unsupported', 'The workbook uses a compression this import cannot read. Save it again from Excel and retry.');
  try {
    return inflateRawSync(data, { maxOutputLength: MAX_PART_BYTES });
  } catch {
    throw new SpreadsheetError('corrupt', 'The workbook is damaged. Save it again and retry.');
  }
}

// ---------------------------------------------------------------- XML helpers

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

export function decodeXml(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (whole, code: string) => {
    if (code[0] === '#') {
      const n = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
    }
    return ENTITIES[code.toLowerCase()] ?? whole;
  });
}

/** Element names without their namespace prefix (`<x:c>` becomes `<c>`), so every writer's output reads the same. */
function unprefix(xml: string): string {
  return xml.replace(/<(\/?)[A-Za-z_][\w.-]*:(?=[A-Za-z_])/g, '<$1');
}

function attributes(source: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of source.matchAll(/([\w.:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) out[m[1]] = decodeXml(m[2] ?? m[3] ?? '');
  return out;
}

/** All text runs inside an element body, without phonetic hints. */
function textOf(body: string): string {
  const clean = body.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '');
  let out = '';
  for (const m of clean.matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)) out += decodeXml(m[1] ?? '');
  return out;
}

/** "B12" → 1 (zero-based column). */
export function columnIndex(ref: string): number {
  const letters = /^[A-Z]+/i.exec(ref)?.[0]?.toUpperCase() ?? '';
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** Excel keeps up to 15 significant digits; whole numbers come back without a decimal or exponent. */
function numberText(raw: string): string {
  const v = raw.trim();
  if (/^-?\d+$/.test(v)) return v;
  const n = Number(v);
  if (!Number.isFinite(n)) return v;
  const whole = Math.round(n);
  if (Math.abs(n - whole) < 1e-7 && Number.isSafeInteger(whole)) return String(whole);
  return String(n);
}

// ---------------------------------------------------------------- workbook

function firstSheetPath(parts: Map<string, ZipEntry>, bytes: Uint8Array): string {
  const text = (name: string) => {
    const e = parts.get(name);
    return e ? readZipEntry(bytes, e).toString('utf8') : null;
  };
  const workbook = text('xl/workbook.xml');
  const rels = text('xl/_rels/workbook.xml.rels');
  if (workbook && rels) {
    const sheet = /<sheet\b([^>]*)\/?>/.exec(unprefix(workbook));
    if (sheet) {
      const a = attributes(sheet[1]);
      const rid = Object.entries(a).find(([k]) => k === 'id' || k.endsWith(':id'))?.[1];
      for (const m of unprefix(rels).matchAll(/<Relationship\b([^>]*)\/?>/g)) {
        const r = attributes(m[1]);
        if (r.Id !== rid || !r.Target) continue;
        const target = r.Target.startsWith('/') ? r.Target.slice(1) : `xl/${r.Target.replace(/^\.\//, '')}`;
        if (parts.has(target)) return target;
      }
    }
  }
  const sheets = [...parts.keys()].filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n))
    .sort((a, b) => Number(/(\d+)\.xml$/.exec(a)![1]) - Number(/(\d+)\.xml$/.exec(b)![1]));
  if (!sheets.length) throw new SpreadsheetError('no_sheet', 'The workbook has no worksheet.');
  return sheets[0];
}

function sharedStrings(xml: string | null): string[] {
  if (!xml) return [];
  const out: string[] = [];
  for (const m of unprefix(xml).matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)) out.push(textOf(m[1] ?? ''));
  return out;
}

/**
 * The non-empty rows of the first worksheet, each with its spreadsheet row number. Throws SpreadsheetError when the
 * file is not a workbook or holds more than `maxRows` non-empty rows.
 */
export function readXlsx(bytes: Uint8Array, opts: { maxRows?: number } = {}): SheetRow[] {
  const entries = listZip(bytes);
  const parts = new Map(entries.map((e) => [e.name, e]));
  if (!parts.has('[Content_Types].xml') || ![...parts.keys()].some((n) => n.startsWith('xl/'))) {
    throw new SpreadsheetError('not_xlsx', 'The file is not an Excel workbook (.xlsx).');
  }
  const total = entries.reduce((n, e) => n + e.size, 0);
  if (total > MAX_TOTAL_BYTES) throw new SpreadsheetError('too_large', 'The workbook is too large. Split it into smaller files.');

  const stringsEntry = parts.get('xl/sharedStrings.xml');
  const strings = sharedStrings(stringsEntry ? readZipEntry(bytes, stringsEntry).toString('utf8') : null);
  const sheetEntry = parts.get(firstSheetPath(parts, bytes))!;
  const sheet = unprefix(readZipEntry(bytes, sheetEntry).toString('utf8'));
  const data = /<sheetData\b[^>]*?(?:\/>|>([\s\S]*?)<\/sheetData>)/.exec(sheet)?.[1] ?? '';

  const rows: SheetRow[] = [];
  let lastRow = 0;
  for (const rm of data.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const rowAttrs = attributes(rm[1]);
    const rowNo = Number(rowAttrs.r) > 0 ? Number(rowAttrs.r) : lastRow + 1;
    lastRow = rowNo;
    const cells: string[] = [];
    let nextCol = 0;
    for (const cm of (rm[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const a = attributes(cm[1]);
      const col = a.r ? columnIndex(a.r) : nextCol;
      nextCol = col + 1;
      if (col < 0 || col >= MAX_COLUMNS) continue;
      const body = cm[2] ?? '';
      const v = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body)?.[1];
      let value = '';
      switch (a.t) {
        case 's': value = v === undefined ? '' : (strings[Number(v)] ?? ''); break;
        case 'inlineStr': value = textOf(/<is\b[^>]*>([\s\S]*?)<\/is>/.exec(body)?.[1] ?? ''); break;
        case 'str': case 'd': value = decodeXml(v ?? ''); break;
        case 'b': value = v === '1' ? 'TRUE' : v === '0' ? 'FALSE' : ''; break;
        case 'e': value = ''; break;
        default: value = v === undefined ? '' : numberText(decodeXml(v));
      }
      while (cells.length < col) cells.push('');
      cells[col] = value.trim();
    }
    while (cells.length && cells[cells.length - 1] === '') cells.pop();
    if (!cells.length) continue;
    rows.push({ rowNo, cells });
    if (opts.maxRows !== undefined && rows.length > opts.maxRows + 1) {
      throw new SpreadsheetError('too_many_rows', `The file has more than ${opts.maxRows} rows. Split it into smaller files.`);
    }
  }
  return rows;
}

// ---------------------------------------------------------------- writing (the downloadable template)

function escapeXml(text: string): string {
  // XML 1.0 has no place for most control characters: drop them.
  const printable = [...text].filter((ch) => { const c = ch.charCodeAt(0); return c >= 0x20 || c === 0x09 || c === 0x0a || c === 0x0d; }).join('');
  return printable.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}

function columnName(index: number): string {
  let n = index + 1;
  let out = '';
  while (n > 0) { const r = (n - 1) % 26; out = String.fromCharCode(65 + r) + out; n = Math.floor((n - 1) / 26); }
  return out;
}

/** A zip archive of the given parts, each deflated, names in UTF-8. */
export function writeZip(files: Array<{ name: string; data: Buffer | string }>): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  // A fixed timestamp (1 January 2026) keeps the archive identical for identical content.
  const dosDate = ((2026 - 1980) << 9) | (1 << 5) | 1;
  for (const f of files) {
    const raw = typeof f.data === 'string' ? Buffer.from(f.data, 'utf8') : f.data;
    const packed = deflateRawSync(raw);
    const name = Buffer.from(f.name, 'utf8');
    const crc = crc32(raw) >>> 0;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(SIG_LOCAL, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(8, 8);
    local.writeUInt16LE(0, 10); local.writeUInt16LE(dosDate, 12); local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(packed.length, 18); local.writeUInt32LE(raw.length, 22); local.writeUInt16LE(name.length, 26); local.writeUInt16LE(0, 28);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(SIG_CENTRAL, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10); central.writeUInt16LE(0, 12); central.writeUInt16LE(dosDate, 14); central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(packed.length, 20); central.writeUInt32LE(raw.length, 24); central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, name, packed);
    centrals.push(central, name);
    offset += local.length + name.length + packed.length;
  }
  const dir = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(SIG_END, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, dir, end]);
}

/**
 * A one-sheet workbook. Every cell is text (so mobiles and dates keep the form they were typed in), the first row is
 * bold and frozen, and columns are wide enough to read.
 */
export function writeXlsx(rows: string[][], opts: { sheetName?: string; columnWidths?: number[] } = {}): Buffer {
  const sheetName = escapeXml((opts.sheetName ?? 'Sheet1').slice(0, 31));
  const width = Math.max(1, ...rows.map((r) => r.length));
  const cols = Array.from({ length: width }, (_, i) =>
    `<col min="${i + 1}" max="${i + 1}" width="${opts.columnWidths?.[i] ?? 18}" customWidth="1" style="2"/>`).join('');
  const body = rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) =>
    `<c r="${columnName(ci)}${ri + 1}" t="inlineStr" s="${ri === 0 ? 1 : 2}"><is><t xml:space="preserve">${escapeXml(v)}</t></is></c>`).join('')}</row>`).join('');
  const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  return writeZip([
    { name: '[Content_Types].xml', data: `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>` },
    { name: '_rels/.rels', data: `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: 'xl/workbook.xml', data: `${XML}<workbook xmlns="${NS}" xmlns:r="${REL}"><sheets><sheet name="${sheetName}" sheetId="1" r:id="rId1"/></sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${REL}/styles" Target="styles.xml"/></Relationships>` },
    { name: 'xl/styles.xml', data: `${XML}<styleSheet xmlns="${NS}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="49" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>` },
    { name: 'xl/worksheets/sheet1.xml', data: `${XML}<worksheet xmlns="${NS}" xmlns:r="${REL}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${body}</sheetData></worksheet>` },
  ]);
}
