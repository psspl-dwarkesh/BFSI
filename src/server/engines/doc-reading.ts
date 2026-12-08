// Field reading for automated document intake (§6.2 CLM-02, §6.3 CLM-03). Pure and deterministic: takes the text an OCR
// engine read (adapters/ocr.ts) and finds the fields each document type carries, with a confidence per field, then
// checks them against what the claim already says. Values come only from the document; the claim's own values are
// used to compare, never to fill a gap. A field the document does not show is reported as not found.

export type OcrLine = { text: string; confidence: number; box: [number, number, number, number] | null; page: number };
export type OcrReading = {
  engine: string;
  method: 'image_ocr' | 'pdf_text' | 'pdf_ocr' | 'plain_text' | 'none';
  text: string;
  lines: OcrLine[];
  meanConfidence: number;
  pages: number;
  ms: number;
  error?: string;
};

export type ExtractedField = {
  key: string; label: string; labelHi: string; value: string; confidence: number; box: [number, number, number, number];
  found: boolean; required: boolean; kind: FieldKind; page?: number;
  corrected?: boolean; original?: string; confirmedBy?: string;
};
export type ExtractionCheck = { key: string; label: string; result: 'matches' | 'differs'; read: string; expected: string; note: string };
export type Extraction = {
  engine: string;
  method: OcrReading['method'];
  docType: string;
  classifiedAs: string;
  fields: ExtractedField[];
  checks: ExtractionCheck[];
  quality: { readable: boolean; reason: QualityReason | null; meanConfidence: number; textChars: number; blur: boolean; glare: boolean; cutOff: boolean };
  text: string;
  pages: number;
  ms: number;
};
export type QualityReason = 'could_not_read' | 'no_text' | 'blurred';
type FieldKind = 'text' | 'name' | 'date' | 'amount' | 'id';

type Spec = { key: string; label: string; labelHi: string; kind: FieldKind; required?: boolean };
const f = (key: string, label: string, labelHi: string, kind: FieldKind, required = false): Spec => ({ key, label, labelHi, kind, required });

export const DOC_FIELD_SPECS: Record<string, Spec[]> = {
  discharge_summary: [
    f('patient_name', 'Patient name', 'मरीज़ का नाम', 'name', true), f('admission_date', 'Admission date', 'भर्ती की तारीख', 'date', true),
    f('discharge_date', 'Discharge date', 'डिस्चार्ज की तारीख', 'date', true), f('diagnosis', 'Diagnosis', 'निदान', 'text', true),
    f('treating_doctor', 'Treating doctor', 'इलाज करने वाले डॉक्टर', 'name'),
  ],
  final_bill: [
    f('bill_no', 'Bill number', 'बिल नंबर', 'id'), f('bill_date', 'Bill date', 'बिल की तारीख', 'date'),
    f('total', 'Bill total', 'बिल की कुल राशि', 'amount', true), f('gstin', 'Hospital GSTIN', 'अस्पताल का GSTIN', 'id'),
  ],
  pharmacy_bills: [f('total', 'Pharmacy total', 'दवा बिल की कुल राशि', 'amount', true), f('bill_date', 'Bill date', 'बिल की तारीख', 'date')],
  investigation_reports: [f('test_name', 'Test', 'जाँच', 'text'), f('report_date', 'Report date', 'रिपोर्ट की तारीख', 'date')],
  payment_receipt: [f('receipt_no', 'Receipt number', 'रसीद नंबर', 'id'), f('amount', 'Amount paid', 'चुकाई गई राशि', 'amount', true)],
  prescription: [f('doctor', 'Doctor', 'डॉक्टर', 'name'), f('date', 'Date', 'तारीख', 'date')],
  id_proof: [f('name', 'Name', 'नाम', 'name', true), f('dob', 'Date of birth', 'जन्म तिथि', 'date')],
  rc: [f('reg_no', 'Registration number', 'रजिस्ट्रेशन नंबर', 'id', true), f('owner', 'Registered owner', 'रजिस्टर्ड मालिक', 'name'), f('chassis', 'Chassis (last 5)', 'चेसिस (अंतिम 5)', 'id')],
  driving_licence: [f('dl_no', 'Licence number', 'लाइसेंस नंबर', 'id', true), f('valid_till', 'Valid till', 'वैध तक', 'date', true), f('class', 'Vehicle class', 'वाहन श्रेणी', 'text')],
  damage_photos: [f('reg_no', 'Plate read', 'नंबर प्लेट', 'id')],
  repair_estimate: [f('total', 'Estimate total', 'अनुमान की कुल राशि', 'amount', true), f('garage', 'Garage', 'गैराज', 'text')],
  final_invoice: [f('invoice_no', 'Invoice number', 'इनवॉइस नंबर', 'id', true), f('total', 'Invoice total', 'इनवॉइस की कुल राशि', 'amount', true), f('irn', 'e-Invoice IRN', 'ई-इनवॉइस IRN', 'id')],
  fir: [f('fir_no', 'FIR number', 'FIR नंबर', 'id', true), f('station', 'Police station', 'पुलिस थाना', 'text')],
  death_certificate: [f('name', 'Name of deceased', 'मृतक का नाम', 'name', true), f('date', 'Date of death', 'मृत्यु की तारीख', 'date', true)],
  bank_proof: [f('holder', 'Account holder', 'खाताधारक', 'name'), f('ifsc', 'IFSC', 'IFSC', 'id', true)],
};

/** Photo evidence: the picture itself is the evidence, so no text is not a reason to ask again. */
export function isPhotoEvidence(docType: string): boolean {
  return docType === 'damage_photos' || docType === 'other' || docType.startsWith('evidence');
}

// ------------------------------------------------------------------------------------------------ small parsers

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };

function iso(y: number, m: number, d: number): string | null {
  if (y < 100) y += 2000;
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCMonth() !== m - 1) return null;
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Every date in a piece of text, in order, as YYYY-MM-DD. Numeric dates are read day first (Indian format). */
export function findDates(text: string): string[] {
  const out: Array<{ at: number; value: string }> = [];
  for (const m of text.matchAll(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g)) {
    const v = iso(Number(m[1]), Number(m[2]), Number(m[3]));
    if (v) out.push({ at: m.index ?? 0, value: v });
  }
  for (const m of text.matchAll(/\b(\d{1,2})\s*[/.\-]\s*(\d{1,2})\s*[/.\-]\s*(\d{4}|\d{2})\b/g)) {
    const v = iso(Number(m[3]), Number(m[2]), Number(m[1]));
    if (v) out.push({ at: m.index ?? 0, value: v });
  }
  for (const m of text.matchAll(/\b(\d{1,2})(?:st|nd|rd|th)?[\s\-.,/]*(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?[\s\-.,/]*(\d{4}|\d{2})\b/gi)) {
    const v = iso(Number(m[3]), MONTHS[m[2].toLowerCase()], Number(m[1]));
    if (v) out.push({ at: m.index ?? 0, value: v });
  }
  for (const m of text.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/gi)) {
    const v = iso(Number(m[3]), MONTHS[m[1].toLowerCase()], Number(m[2]));
    if (v) out.push({ at: m.index ?? 0, value: v });
  }
  return out.sort((a, b) => a.at - b.at).map((d) => d.value);
}

/** Removes dates so their digits are never read as money. */
function stripDates(text: string): string {
  return text
    .replace(/\b\d{4}-\d{1,2}-\d{1,2}\b/g, ' ')
    .replace(/\b\d{1,2}\s*[/.\-]\s*\d{1,2}\s*[/.\-]\s*(?:\d{4}|\d{2})\b/g, ' ')
    .replace(/\b\d{1,2}(?:st|nd|rd|th)?[\s\-.,/]*(?:jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?[\s\-.,/]*(?:\d{4}|\d{2})\b/gi, ' ');
}

/** Every rupee amount in a piece of text, in order, as numbers. Indian grouping (1,23,456.00) and plain digits. */
export function findAmounts(text: string): number[] {
  const out: number[] = [];
  const cleaned = stripDates(text).replace(/(\d)\s+(?=[,.]\d)/g, '$1').replace(/(\d[,.])\s+(?=\d)/g, '$1');
  for (const m of cleaned.matchAll(/(?<![\dA-Za-z/\-])(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+\.\d{1,2}|\d{2,9})(?![\d/\-%])/g)) {
    const value = Number(m[1].replace(/,/g, ''));
    if (Number.isFinite(value) && value > 0) out.push(value);
  }
  return out;
}

const LABEL_TAILS = new Set(['no', 'no.', 'number', 'date', 'name', 'id', 'code', 'type', 'of']);

/** Cuts a value where the next "Label:" on the same line starts ("SMH/451 Date: 14/11" → "SMH/451"). */
export function cutAtNextLabel(rest: string): string {
  const colon = rest.search(/[:：]/);
  if (colon <= 0) return rest;
  const before = rest.slice(0, colon);
  const words = [...before.matchAll(/\S+/g)];
  if (!words.length) return rest;
  let first = words.length - 1;
  if (!/[A-Za-z]/.test(words[first][0])) return rest; // "10:30" is a time, not a label
  // "IP No:", "Bill Date:" are two-word labels; "SMH/451 Date:" is a value followed by a one-word label.
  if (first > 0 && LABEL_TAILS.has(words[first][0].toLowerCase()) && /^[A-Za-z][A-Za-z.'/]*$/.test(words[first - 1][0])) first -= 1;
  return rest.slice(0, words[first].index ?? 0).trim();
}

/** The text after a label on the same line, cut where the next "Label:" starts. Falls back to the next line. */
function afterLabel(lines: OcrLine[], label: RegExp): { value: string; line: OcrLine } | null {
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const m = label.exec(line.text);
    if (!m) continue;
    const rest = cutAtNextLabel(line.text.slice((m.index ?? 0) + m[0].length).replace(/^\s*(?:no\.?|number)?\s*[:：.\-–#]*\s*/i, '')).trim();
    if (rest) return { value: rest, line };
    const next = lines[i + 1];
    if (next && next.page === line.page) return { value: next.text.trim(), line: next };
  }
  return null;
}

function firstMatch(lines: OcrLine[], pattern: RegExp): { value: string; line: OcrLine; match: RegExpMatchArray } | null {
  for (const line of lines) {
    const m = line.text.match(pattern);
    if (m) return { value: m[0], line, match: m };
  }
  return null;
}

function cleanName(value: string): string {
  return value.replace(/\b(age|sex|gender|uhid|ip\s*no|mrn|reg)\b.*$/i, '').replace(/[^A-Za-z.\s'-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
}

function cleanText(value: string): string {
  return value.replace(/\s+/g, ' ').replace(/^[\s:.\-–]+|[\s:.\-–]+$/g, '').slice(0, 120);
}

export function normaliseRegNo(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function prettyRegNo(raw: string): string {
  const v = normaliseRegNo(raw);
  const bh = /^(\d{2})(BH)(\d{4})([A-Z]{1,2})$/.exec(v);
  if (bh) return `${bh[1]} ${bh[2]} ${bh[3]} ${bh[4]}`;
  const m = /^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{4})$/.exec(v);
  return m ? [m[1], m[2], m[3], m[4]].filter(Boolean).join(' ') : v;
}

// ------------------------------------------------------------------------------------------------ field finders

type Hit = { value: string; line: OcrLine | null; strict: boolean };

/** A bare "Date:" label. It never claims a line that names a more specific date (admission, discharge, birth...). */
const ANY_DATE = /\bdate\b/i;
const SPECIFIC_DATE = /\b(?:admission|admitted|discharge|discharged|birth|dob|d\.?\s*o\.?\s*[abd]\b|expiry|valid|validity|death|died)\b/i;

const DATE_LABELS: Record<string, RegExp[]> = {
  admission_date: [/\b(?:date\s*of\s*admission|admission\s*date|admitted\s*on|d\.?\s*o\.?\s*a\b\.?)/i],
  discharge_date: [/\b(?:date\s*of\s*discharge|discharge\s*date|discharged\s*on|d\.?\s*o\.?\s*d\b\.?)/i],
  bill_date: [/\b(?:bill|invoice)\s*date\b/i, ANY_DATE],
  report_date: [/\b(?:report(?:ed)?\s*(?:date|on)|date\s*of\s*report|collected\s*on)\b/i, ANY_DATE],
  dob: [/\b(?:date\s*of\s*birth|birth\s*date|d\.?\s*o\.?\s*b\b\.?|dob)\b/i],
  valid_till: [/\b(?:valid\s*(?:till|upto|up\s*to)|validity(?:\s*\((?:nt|tr)\))?|date\s*of\s*expiry|expiry\s*date)\b/i],
  date: [/\b(?:date\s*of\s*death|died\s*on)\b/i, ANY_DATE],
};

function findDate(lines: OcrLine[], key: string, fallbackFirst: boolean): Hit | null {
  for (const label of DATE_LABELS[key] ?? []) {
    for (let i = 0; i < lines.length; i += 1) {
      const m = label.exec(lines[i].text);
      if (!m) continue;
      if (label === ANY_DATE && SPECIFIC_DATE.test(lines[i].text)) continue;
      const same = findDates(lines[i].text.slice(m.index ?? 0))[0];
      if (same) return { value: same, line: lines[i], strict: true };
      const next = lines[i + 1] ? findDates(lines[i + 1].text)[0] : undefined;
      if (next) return { value: next, line: lines[i + 1], strict: true };
    }
  }
  if (!fallbackFirst) return null;
  for (const line of lines) {
    if (SPECIFIC_DATE.test(line.text)) continue;
    const d = findDates(line.text)[0];
    if (d) return { value: d, line, strict: false };
  }
  // A bill showing only admission and discharge dates is dated at discharge: take the latest date, as a guess.
  if (key !== 'bill_date') return null;
  let latest: Hit | null = null;
  for (const line of lines) for (const d of findDates(line.text)) if (!latest || d > latest.value) latest = { value: d, line, strict: false };
  return latest;
}

const TOTAL_STRONG = /\b(?:net\s*(?:amount|payable|total|bill)|amount\s*payable|grand\s*total|total\s*payable|balance\s*payable|total\s*amount\s*payable|bill\s*amount)\b/i;
const TOTAL_WEAK = /\b(?:total(?:\s*amount)?|invoice\s*(?:total|amount|value)|estimate\s*(?:total|amount)|total\s*estimate|amount)\b/i;
const NOT_TOTAL = /\b(?:sub\s*-?\s*total|discount|advance|deposit|paid\s*by\s*patient|gst\s*@|cgst|sgst|igst|round\s*off|in\s*words)\b/i;

function amountOnOrAfter(lines: OcrLine[], i: number): { amount: number; line: OcrLine } | null {
  const own = findAmounts(lines[i].text);
  if (own.length) return { amount: own[own.length - 1], line: lines[i] };
  const next = lines[i + 1];
  if (next && next.page === lines[i].page) {
    const amounts = findAmounts(next.text);
    if (amounts.length) return { amount: amounts[amounts.length - 1], line: next };
  }
  return null;
}

function findTotal(lines: OcrLine[], extra: RegExp | null): Hit | null {
  const pick = (label: RegExp, preferLast: boolean) => {
    const hits: Array<{ amount: number; line: OcrLine }> = [];
    lines.forEach((line, i) => {
      if (!label.test(line.text) || NOT_TOTAL.test(line.text)) return;
      const hit = amountOnOrAfter(lines, i);
      if (hit) hits.push(hit);
    });
    if (!hits.length) return null;
    return preferLast ? hits[hits.length - 1] : hits.reduce((a, b) => (b.amount > a.amount ? b : a));
  };
  const best = (extra ? pick(extra, true) : null) ?? pick(TOTAL_STRONG, true) ?? pick(TOTAL_WEAK, false);
  return best ? { value: best.amount.toFixed(2), line: best.line, strict: true } : null;
}

const ID_TOKEN = /[A-Z0-9][A-Z0-9/\-]{2,30}/i;

function labeledId(lines: OcrLine[], label: RegExp): Hit | null {
  const hit = afterLabel(lines, label);
  const token = hit?.value.match(ID_TOKEN)?.[0];
  return token && /\d/.test(token) ? { value: token.replace(/[.\-/]+$/, ''), line: hit!.line, strict: true } : null;
}

function labeledText(lines: OcrLine[], label: RegExp, clean: (v: string) => string = cleanText): Hit | null {
  const hit = afterLabel(lines, label);
  const value = hit ? clean(hit.value) : '';
  return value.replace(/[^A-Za-z]/g, '').length >= 2 ? { value, line: hit!.line, strict: false } : null;
}

const PLATE = /\b([A-Z]{2})\s?-?\s?(\d{1,2})\s?-?\s?([A-Z]{1,3})\s?-?\s?(\d{4})\b|\b(\d{2})\s?-?\s?BH\s?-?\s?(\d{4})\s?-?\s?([A-Z]{1,2})\b/;
const GSTIN = /\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/;
const IFSC = /\b[A-Z]{4}0[A-Z0-9]{6}\b/;
const DL = /\b([A-Z]{2})[\s\-]?(\d{2})[\s\-]?((?:19|20)\d{2})[\s\-]?(\d{7})\b/;
const IRN = /\b[a-f0-9]{64}\b/i;
const VEHICLE_CLASS_SOURCE = String.raw`\b(LMV(?:-NT|-TR)?|MCWG|MCWOG|MC\s?EX50CC|HGMV|HMV|HPMV|MGV|TRANS)\b`;
const vehicleClasses = (text: string) => [...text.toUpperCase().matchAll(new RegExp(VEHICLE_CLASS_SOURCE, 'g'))].map((m) => m[1].replace(/\s/g, ''));

function upperLines(lines: OcrLine[]): OcrLine[] {
  return lines.map((l) => ({ ...l, text: l.text.toUpperCase() }));
}

function findField(key: string, docType: string, lines: OcrLine[]): Hit | null {
  switch (key) {
    case 'patient_name':
      return labeledText(lines, /\b(?:patient(?:'s)?\s*name|name\s*of\s*(?:the\s*)?patient|patient)\b/i, cleanName)
        ?? labeledText(lines, /\bname\b/i, cleanName);
    case 'name':
      return docType === 'death_certificate'
        ? labeledText(lines, /\bname\s*of\s*(?:the\s*)?deceased\b/i, cleanName) ?? labeledText(lines, /\bname\b/i, cleanName)
        : labeledText(lines, /\bname\b/i, cleanName);
    case 'holder':
      return labeledText(lines, /\b(?:account\s*holder(?:'s)?\s*name|a\/c\s*holder(?:\s*name)?|account\s*name|holder\s*name|customer\s*name)\b/i, cleanName)
        ?? labeledText(lines, /\bname\b/i, cleanName);
    case 'owner':
      return labeledText(lines, /\b(?:registered\s*owner|owner(?:'s)?\s*name|name\s*of\s*(?:the\s*)?owner|owner)\b/i, cleanName);
    case 'treating_doctor':
    case 'doctor': {
      const labeled = labeledText(lines, /\b(?:treating\s*doctor|consultant(?:\s*in\s*charge)?|attending\s*(?:doctor|physician)|doctor)\b/i, cleanName);
      if (labeled) return labeled;
      const dr = firstMatch(lines, /\bDr\.?\s+([A-Z][A-Za-z.]+(?:\s+[A-Z][A-Za-z.]+){0,3})/);
      return dr ? { value: `Dr. ${dr.match[1].trim()}`, line: dr.line, strict: false } : null;
    }
    case 'diagnosis':
      return labeledText(lines, /\b(?:final\s*diagnosis|provisional\s*diagnosis|diagnosis)\b/i);
    case 'test_name': {
      const labeled = labeledText(lines, /\b(?:test\s*name|investigation|test)\b/i);
      if (labeled) return labeled;
      const title = firstMatch(lines, /\b[A-Z][A-Z\s()-]{6,60}\bREPORT\b/);
      return title ? { value: cleanText(title.value), line: title.line, strict: false } : null;
    }
    case 'station':
      return labeledText(lines, /\b(?:police\s*station|p\.\s*s\.)/i);
    case 'garage': {
      const top = lines.slice(0, 4).find((l) => /\b(garage|motors?|automobiles?|auto(?:mobile)?s?|workshop|service\s*(?:centre|center|station)|cars)\b/i.test(l.text));
      if (top) return { value: cleanText(top.text), line: top, strict: false };
      return labeledText(lines, /\b(?:garage|workshop|dealer)(?:\s*name)?\b/i);
    }
    case 'class': {
      const labeled = afterLabel(lines, /\b(?:class\s*of\s*vehicle|vehicle\s*class|cov)\b/i);
      const pool = labeled ? [labeled.line] : lines;
      const found = [...new Set(pool.flatMap((l) => vehicleClasses(l.text)))];
      if (found.length) return { value: found.join(', '), line: labeled?.line ?? pool.find((l) => vehicleClasses(l.text).length > 0) ?? null, strict: true };
      return null;
    }
    case 'bill_no':
      return labeledId(lines, /\b(?:bill|invoice|receipt|ip\s*bill)\s*(?:no|number|#)\b\.?/i);
    case 'invoice_no':
      return labeledId(lines, /\b(?:invoice|inv)\s*(?:no|number|#)\b\.?/i) ?? labeledId(lines, /\bbill\s*(?:no|number)\b\.?/i);
    case 'receipt_no':
      return labeledId(lines, /\breceipt\s*(?:no|number|#)\b\.?/i);
    case 'fir_no':
      return labeledId(lines, /\bF\.?\s*I\.?\s*R\.?(?:\s*(?:no|number))?\b\.?/i);
    case 'chassis': {
      const hit = afterLabel(upperLines(lines), /\b(?:CHASSIS|VIN|CH\.)\s*(?:NO|NUMBER)?\b\.?/);
      const token = hit?.value.replace(/\s/g, '').match(/[A-Z0-9]{8,17}/)?.[0];
      return token ? { value: token.slice(-5), line: hit!.line, strict: true } : null;
    }
    case 'reg_no': {
      const hit = firstMatch(upperLines(lines), PLATE);
      return hit ? { value: prettyRegNo(hit.value), line: hit.line, strict: true } : null;
    }
    case 'gstin': {
      const hit = firstMatch(upperLines(lines).map((l) => ({ ...l, text: l.text.replace(/\s/g, '') })), GSTIN);
      return hit ? { value: hit.value, line: hit.line, strict: true } : null;
    }
    case 'ifsc': {
      const hit = firstMatch(upperLines(lines), IFSC);
      return hit ? { value: hit.value, line: hit.line, strict: true } : null;
    }
    case 'dl_no': {
      const hit = firstMatch(upperLines(lines), DL);
      return hit ? { value: `${hit.match[1]}${hit.match[2]} ${hit.match[3]}${hit.match[4]}`, line: hit.line, strict: true } : null;
    }
    case 'irn': {
      const hit = firstMatch(lines, IRN);
      return hit ? { value: hit.value.toLowerCase(), line: hit.line, strict: true } : null;
    }
    case 'total':
      return findTotal(lines, docType === 'repair_estimate' ? /\b(?:estimate\s*(?:total|amount)|total\s*estimate|grand\s*total|net\s*amount)\b/i
        : docType === 'final_invoice' ? /\b(?:invoice\s*(?:total|value|amount)|grand\s*total|total\s*invoice\s*value|net\s*amount)\b/i : null);
    case 'amount':
      return findTotal(lines, /\b(?:amount\s*(?:paid|received)|received\s*(?:a\s*)?(?:sum|amount)\s*of|sum\s*of)\b/i);
    case 'admission_date': case 'discharge_date': case 'dob': case 'valid_till':
      return findDate(lines, key, false);
    case 'bill_date': case 'report_date': case 'date':
      return findDate(lines, key, true);
    default:
      return null;
  }
}

// ------------------------------------------------------------------------------------------------ classification

const DOC_KEYWORDS: Record<string, string[]> = {
  discharge_summary: ['discharge summary', 'date of discharge', 'course in hospital', 'condition at discharge', 'final diagnosis', 'advice on discharge'],
  final_bill: ['final bill', 'ip bill', 'inpatient bill', 'hospital bill', 'room charges', 'net amount payable', 'bed charges'],
  pharmacy_bills: ['pharmacy', 'chemist', 'medical store', 'batch', 'mrp', 'drug lic'],
  investigation_reports: ['reference range', 'specimen', 'sample collected', 'haemoglobin', 'hemoglobin', 'pathology', 'radiology', 'biological ref'],
  payment_receipt: ['receipt', 'received with thanks', 'amount received', 'payment received'],
  id_proof: ['aadhaar', 'government of india', 'income tax department', 'permanent account number', 'passport', 'election commission'],
  rc: ['registration certificate', 'chassis', 'engine no', 'registered owner', 'date of registration', 'maker', "maker's name"],
  driving_licence: ['driving licence', 'driving license', 'licence no', 'license no', 'mcwg', 'lmv'],
  repair_estimate: ['estimate', 'labour', 'denting', 'painting', 'quotation', 'proforma'],
  final_invoice: ['tax invoice', 'irn', 'hsn', 'cgst', 'sgst', 'igst'],
  fir: ['first information report', 'police station', 'fir no', 'f.i.r'],
  death_certificate: ['death certificate', 'date of death', 'place of death', 'deceased', 'births and deaths'],
  bank_proof: ['ifsc', 'cancelled', 'cheque', 'passbook', 'bank statement', 'micr'],
};

export const DOC_TYPE_LABELS: Record<string, string> = {
  discharge_summary: 'discharge summary', final_bill: 'final hospital bill', pharmacy_bills: 'pharmacy bill', investigation_reports: 'test report',
  payment_receipt: 'payment receipt', id_proof: 'ID proof', rc: 'registration certificate', driving_licence: 'driving licence', repair_estimate: 'repair estimate',
  final_invoice: 'repair invoice', fir: 'FIR', death_certificate: 'death certificate', bank_proof: 'bank proof', prescription: 'prescription', damage_photos: 'damage photo',
};

/** The document type the text looks like, with how many of its keywords appear. */
export function classifyText(text: string): { type: string | null; score: number; scores: Record<string, number> } {
  const lower = text.toLowerCase();
  const scores: Record<string, number> = {};
  for (const [type, words] of Object.entries(DOC_KEYWORDS)) scores[type] = words.filter((w) => lower.includes(w)).length;
  const [type, score] = Object.entries(scores).sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  return { type: score > 0 ? type : null, score, scores };
}

// ------------------------------------------------------------------------------------------------ comparison

function editDistanceAtMostOne(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; let j = 0; let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i += 1; j += 1; continue; }
    edits += 1;
    if (edits > 1) return false;
    if (a.length > b.length) i += 1; else if (b.length > a.length) j += 1; else { i += 1; j += 1; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

/** 0..100: shared name words, allowing one misread letter in longer words (OCR reads "Iyer" as "lyer"). */
export function nameAgreement(read: string, expected: string): number {
  const words = (s: string) => s.toLowerCase().replace(/\b(mr|mrs|ms|miss|dr|shri|smt|kumari|late)\.?\b/g, ' ').replace(/[^a-z ]/g, ' ').split(/\s+/).filter((w) => w.length > 1);
  const x = words(read);
  const y = words(expected);
  if (!x.length || !y.length) return 0;
  const used = new Set<number>();
  let common = 0;
  for (const w of x) {
    const k = y.findIndex((v, idx) => !used.has(idx) && (v === w || (Math.min(v.length, w.length) >= 4 && editDistanceAtMostOne(v, w))));
    if (k >= 0) { used.add(k); common += 1; }
  }
  return Math.round((2 * common * 100) / (x.length + y.length));
}

const CHECKED: Record<string, { label: string; compare: 'name' | 'date' | 'amount' | 'reg' }> = {
  patient_name: { label: 'Patient name', compare: 'name' },
  name: { label: 'Name', compare: 'name' },
  holder: { label: 'Account holder', compare: 'name' },
  owner: { label: 'Registered owner', compare: 'name' },
  admission_date: { label: 'Admission date', compare: 'date' },
  discharge_date: { label: 'Discharge date', compare: 'date' },
  dob: { label: 'Date of birth', compare: 'date' },
  reg_no: { label: 'Registration number', compare: 'reg' },
};

function rupees(value: number): string {
  return `Rs. ${value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function compareField(docType: string, field: ExtractedField, expected: string | undefined): ExtractionCheck | null {
  if (!field.found || !expected) return null;
  if (field.key === 'total' && docType === 'final_bill') {
    const read = Number(field.value);
    const claimed = Number(expected);
    if (!(read > 0) || !(claimed > 0)) return null;
    const same = Math.abs(read - claimed) <= Math.max(1, claimed * 0.01);
    return { key: field.key, label: 'Bill total', result: same ? 'matches' : 'differs', read: field.value, expected,
      note: same ? 'Bill total matches the amount claimed' : `Bill total ${rupees(read)} is different from the amount claimed, ${rupees(claimed)}` };
  }
  const rule = CHECKED[field.key];
  if (!rule) return null;
  let same: boolean;
  if (rule.compare === 'name') same = nameAgreement(field.value, expected) >= 60;
  else if (rule.compare === 'reg') same = normaliseRegNo(field.value) === normaliseRegNo(expected);
  else same = field.value === expected.slice(0, 10);
  return { key: field.key, label: rule.label, result: same ? 'matches' : 'differs', read: field.value, expected,
    note: same ? `${rule.label} matches the claim` : `${rule.label} on the document (${field.value}) is different from the claim (${expected})` };
}

// ------------------------------------------------------------------------------------------------ the reader

const MIN_TEXT_CHARS = 25;
const MIN_MEAN_CONFIDENCE = 0.5;
const FREE_TEXT_FACTOR = 0.92;

export function assessQuality(docType: string, reading: OcrReading): Extraction['quality'] {
  const textChars = reading.text.replace(/[^A-Za-z0-9]/g, '').length;
  const base = { meanConfidence: reading.meanConfidence, textChars, glare: false, cutOff: false };
  if (reading.method === 'none') return { ...base, readable: false, reason: 'could_not_read', blur: false };
  if (isPhotoEvidence(docType)) return { ...base, readable: true, reason: null, blur: false };
  if (textChars < MIN_TEXT_CHARS) return { ...base, readable: false, reason: 'no_text', blur: false };
  if (reading.meanConfidence < MIN_MEAN_CONFIDENCE) return { ...base, readable: false, reason: 'blurred', blur: true };
  return { ...base, readable: true, reason: null, blur: false };
}

/**
 * Finds the fields of one document type in what the OCR read, scores each one and compares it with the claim.
 * `known` holds what the claim already says (names, dates, the claimed amount in rupees, the registration number).
 * `confidencePenalty` lowers every field's confidence (the low-confidence failure toggle).
 */
export function readFields(docType: string, reading: OcrReading, known: Record<string, string>, opts: { confidencePenalty?: number } = {}): Extraction {
  const specs = DOC_FIELD_SPECS[docType] ?? [];
  const lines = reading.lines.filter((l) => l.text.trim());
  const quality = assessQuality(docType, reading);
  const penalty = opts.confidencePenalty ?? 0;
  const fields: ExtractedField[] = [];
  for (const spec of specs) {
    const hit = reading.method === 'none' ? null : findField(spec.key, docType, lines);
    if (!hit) {
      if (spec.required && !isPhotoEvidence(docType)) fields.push({ key: spec.key, label: spec.label, labelHi: spec.labelHi, value: '', confidence: 0, box: [0, 0, 0, 0], found: false, required: true, kind: spec.kind });
      continue;
    }
    const lineConfidence = hit.line?.confidence ?? reading.meanConfidence;
    const confidence = Math.max(0, Math.min(0.99, lineConfidence * (hit.strict ? 1 : FREE_TEXT_FACTOR) - penalty));
    fields.push({
      key: spec.key, label: spec.label, labelHi: spec.labelHi, value: hit.value, confidence: Math.round(confidence * 100) / 100,
      box: hit.line?.box ?? [0, 0, 0, 0], found: true, required: Boolean(spec.required), kind: spec.kind, ...(hit.line ? { page: hit.line.page } : {}),
    });
  }

  const checks: ExtractionCheck[] = [];
  for (const field of fields) {
    const check = compareField(docType, field, known[field.key]);
    if (!check) continue;
    checks.push(check);
    // Agreement with the claim is independent evidence the value was read right.
    if (check.result === 'matches' && penalty === 0) field.confidence = Math.max(field.confidence, 0.9);
  }

  const cls = classifyText(reading.text);
  const ownScore = cls.scores[docType] ?? 0;
  const looksElse = quality.readable && !isPhotoEvidence(docType) && cls.type && cls.type !== docType && cls.score >= 3 && ownScore <= 1;
  if (looksElse) {
    checks.push({ key: 'doc_type', label: 'Document type', result: 'differs', read: cls.type!, expected: docType,
      note: `This looks like a ${DOC_TYPE_LABELS[cls.type!] ?? cls.type} rather than a ${DOC_TYPE_LABELS[docType] ?? docType}` });
  }

  return {
    engine: reading.engine, method: reading.method, docType, classifiedAs: looksElse ? cls.type! : docType,
    fields, checks, quality, text: reading.text.slice(0, 6000), pages: reading.pages, ms: reading.ms,
  };
}

/** The lowest field confidence, or null when nothing was read (photo evidence). */
export function minFieldConfidence(extraction: Pick<Extraction, 'fields'> | null | undefined): number | null {
  const values = extraction?.fields?.map((x) => x.confidence) ?? [];
  return values.length ? Math.min(...values) : null;
}
