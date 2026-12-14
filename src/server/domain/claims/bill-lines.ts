// Itemised hospital bill lines (§6.2, §6.9). The lines come from people, never from a guess: the hospital desk at
// discharge, the customer for a reimbursement, or a processor who enters or corrects them. Every line keeps its
// source. Pure functions only (no database), so the browser editors and the unit tests share the same rules.

import type { HealthBillLine } from '../../engines/types.ts';

export type BillLineSource = 'hospital' | 'customer' | 'processor';
export type BillCategory = HealthBillLine['category'];

export const BILL_CATEGORIES: ReadonlyArray<{ value: BillCategory; en: string; hi: string; perDay?: boolean }> = [
  { value: 'room', en: 'Room rent', hi: 'कमरे का किराया', perDay: true },
  { value: 'icu', en: 'ICU charges', hi: 'आईसीयू शुल्क', perDay: true },
  { value: 'nursing', en: 'Nursing', hi: 'नर्सिंग', perDay: true },
  { value: 'surgeon', en: 'Surgeon fees', hi: 'सर्जन की फ़ीस' },
  { value: 'anaesthetist', en: 'Anaesthetist fees', hi: 'एनेस्थेटिस्ट की फ़ीस' },
  { value: 'ot', en: 'Operation theatre', hi: 'ऑपरेशन थिएटर' },
  { value: 'consultation', en: 'Doctor visits', hi: 'डॉक्टर विज़िट' },
  { value: 'medicines', en: 'Medicines', hi: 'दवाइयाँ' },
  { value: 'consumables', en: 'Consumables', hi: 'उपभोग्य सामग्री' },
  { value: 'investigations', en: 'Diagnostics and scans', hi: 'जाँच और स्कैन' },
  { value: 'implants', en: 'Implants', hi: 'इम्प्लांट' },
  { value: 'package', en: 'Package charge', hi: 'पैकेज शुल्क' },
  { value: 'non_medical', en: 'Non-medical items', hi: 'गैर-चिकित्सा सामान' },
  { value: 'other', en: 'Other charges', hi: 'अन्य शुल्क' },
];

const CATEGORY_SET = new Set<string>(BILL_CATEGORIES.map((c) => c.value));

/** The words for a bill category code, in the reader's language. Unknown codes are shown as words, not codes. */
export function billCategoryLabel(code: string | null | undefined, locale: 'en' | 'hi' = 'en'): string {
  if (!code) return '';
  const c = BILL_CATEGORIES.find((x) => x.value === code);
  if (c) return locale === 'hi' ? c.hi : c.en;
  const words = code.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
export const MAX_BILL_LINES = 60;

export function isBillCategory(value: string): value is BillCategory {
  return CATEGORY_SET.has(value);
}

/** One line as a person typed it. Amount is the line total in paise. */
export type BillLineInput = { category: string; description: string; days?: number | null; quantity?: number | null; amountPaise: number };

export type EnteredBillLine = {
  lineNo: number;
  category: BillCategory;
  description: string;
  days: number | null;
  quantity: number;
  amountPaise: number;
  source: BillLineSource;
};

/** Stored at claims.draft_data.billLines. Revision counts every save; confirmation is a processor's. */
export type BillBreakup = {
  lines: EnteredBillLine[];
  billTotalPaise: number;
  revision: number;
  enteredBy: string;
  enteredByName: string;
  enteredByRole: BillLineSource;
  enteredAt: string;
  confirmedBy: string | null;
  confirmedByName: string | null;
  confirmedAt: string | null;
};

/** `errors` in English and `errorsHi` in Hindi, in the same order. */
export type BillCheck = { ok: boolean; totalPaise: number; differencePaise: number; errors: string[]; errorsHi: string[] };

/** Checks typed lines: each line well formed, and the lines add up to the bill total exactly. */
export function checkBillLines(lines: BillLineInput[], billTotalPaise: number): BillCheck {
  const errors: string[] = [];
  const errorsHi: string[] = [];
  const fail = (en: string, hi: string) => {
    errors.push(en);
    errorsHi.push(hi);
  };
  if (!Number.isInteger(billTotalPaise) || billTotalPaise <= 0) fail('Enter the final bill total.', 'अंतिम बिल की कुल राशि भरें।');
  if (!lines.length) fail('Add at least one bill line.', 'बिल की कम से कम एक पंक्ति जोड़ें।');
  if (lines.length > MAX_BILL_LINES) {
    fail(`A bill can have up to ${MAX_BILL_LINES} lines. Group small items together.`, `एक बिल में अधिकतम ${MAX_BILL_LINES} पंक्तियाँ हो सकती हैं। छोटे खर्चों को एक साथ लिखें।`);
  }
  lines.forEach((l, i) => {
    const n = i + 1;
    if (!isBillCategory(l.category)) fail(`Line ${n}: choose a category.`, `पंक्ति ${n}: श्रेणी चुनें।`);
    const d = l.description.trim();
    if (d.length < 2 || d.length > 160) fail(`Line ${n}: describe the charge in 2 to 160 characters.`, `पंक्ति ${n}: खर्च का विवरण 2 से 160 अक्षरों में लिखें।`);
    if (!Number.isInteger(l.amountPaise) || l.amountPaise <= 0) fail(`Line ${n}: enter an amount above zero.`, `पंक्ति ${n}: शून्य से अधिक राशि भरें।`);
    if (l.days != null && (!Number.isInteger(l.days) || l.days < 1 || l.days > 365)) fail(`Line ${n}: days must be between 1 and 365.`, `पंक्ति ${n}: दिन 1 से 365 के बीच होने चाहिए।`);
    if (l.quantity != null && (!Number.isFinite(l.quantity) || l.quantity <= 0 || l.quantity > 10_000)) {
      fail(`Line ${n}: quantity must be above zero.`, `पंक्ति ${n}: मात्रा शून्य से अधिक होनी चाहिए।`);
    }
  });
  const totalPaise = lines.reduce((s, l) => s + (Number.isFinite(l.amountPaise) ? l.amountPaise : 0), 0);
  const differencePaise = totalPaise - billTotalPaise;
  if (!errors.length && differencePaise !== 0) fail('The lines must add up to the final bill total.', 'सभी पंक्तियों का जोड़ अंतिम बिल की कुल राशि के बराबर होना चाहिए।');
  return { ok: errors.length === 0, totalPaise, differencePaise, errors, errorsHi };
}

/** Normalises typed lines into stored lines with numbering and a source. */
export function toEnteredLines(lines: BillLineInput[], source: BillLineSource): EnteredBillLine[] {
  return lines.map((l, i) => ({
    lineNo: i + 1,
    category: (isBillCategory(l.category) ? l.category : 'other'),
    description: l.description.trim(),
    days: l.days ?? null,
    quantity: l.quantity ?? l.days ?? 1,
    amountPaise: l.amountPaise,
    source,
  }));
}

function sameLine(a: Pick<EnteredBillLine, 'category' | 'description' | 'days' | 'quantity' | 'amountPaise'>, b: Pick<EnteredBillLine, 'category' | 'description' | 'days' | 'quantity' | 'amountPaise'>) {
  return a.category === b.category && a.description === b.description && (a.days ?? null) === (b.days ?? null) && a.quantity === b.quantity && a.amountPaise === b.amountPaise;
}

export type BillLineChange =
  | { kind: 'added'; lineNo: number; after: EnteredBillLine }
  | { kind: 'removed'; lineNo: number; before: EnteredBillLine }
  | { kind: 'changed'; lineNo: number; before: EnteredBillLine; after: EnteredBillLine };

/**
 * A processor's save over earlier lines. Lines kept exactly as they were keep their original source; edited or new
 * lines become the processor's. Returns the line-level changes for the audit trail.
 */
export function mergeProcessorLines(previous: EnteredBillLine[], next: BillLineInput[]): { lines: EnteredBillLine[]; changes: BillLineChange[] } {
  const typed = toEnteredLines(next, 'processor');
  const unused = [...previous];
  const lines = typed.map((l) => {
    const idx = unused.findIndex((p) => sameLine(p, l));
    if (idx >= 0) {
      const [kept] = unused.splice(idx, 1);
      return { ...l, source: kept.source };
    }
    return l;
  });
  const changes: BillLineChange[] = [];
  const fresh = lines.filter((l) => l.source === 'processor' && !previous.some((p) => p.source === 'processor' && sameLine(p, l)));
  // Pair each removed earlier line with a fresh line of the same number where possible: that reads as an edit.
  for (const before of unused) {
    const after = fresh.find((f) => f.lineNo === before.lineNo);
    if (after) {
      changes.push({ kind: 'changed', lineNo: before.lineNo, before, after });
      fresh.splice(fresh.indexOf(after), 1);
    } else {
      changes.push({ kind: 'removed', lineNo: before.lineNo, before });
    }
  }
  for (const after of fresh) changes.push({ kind: 'added', lineNo: after.lineNo, after });
  changes.sort((a, b) => a.lineNo - b.lineNo);
  return { lines, changes };
}

/** Reads the stored breakup from a claim's draft data, ignoring anything malformed. */
export function readBreakup(draft: Record<string, unknown> | null | undefined): BillBreakup | null {
  const raw = draft?.billLines as Partial<BillBreakup> | undefined;
  if (!raw || !Array.isArray(raw.lines)) return null;
  const lines = raw.lines.filter((l): l is EnteredBillLine =>
    Boolean(l) && typeof l.amountPaise === 'number' && typeof l.description === 'string' && isBillCategory(String(l.category))
      && (l.source === 'hospital' || l.source === 'customer' || l.source === 'processor'));
  return {
    lines,
    billTotalPaise: Number(raw.billTotalPaise ?? 0),
    revision: Number(raw.revision ?? 1),
    enteredBy: String(raw.enteredBy ?? ''),
    enteredByName: String(raw.enteredByName ?? ''),
    enteredByRole: (raw.enteredByRole ?? 'customer') as BillLineSource,
    enteredAt: String(raw.enteredAt ?? ''),
    confirmedBy: raw.confirmedBy ?? null,
    confirmedByName: raw.confirmedByName ?? null,
    confirmedAt: raw.confirmedAt ?? null,
  };
}

export function linesTotal(lines: Array<{ amountPaise: number }>): number {
  return lines.reduce((s, l) => s + l.amountPaise, 0);
}

export type BillMismatch = { code: 'LINES_VS_CLAIMED' | 'LINES_VS_FINAL_BILL'; text: string; differencePaise: number };

const rupeeText = (paise: number) => `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(Math.abs(paise) / 100)}`;

/** Flags a lines total that differs from the claimed amount or from the final bill total (as read or entered). */
export function billMismatches(totalLinesPaise: number, refs: { claimedPaise?: number | null; finalBillPaise?: number | null }): BillMismatch[] {
  const out: BillMismatch[] = [];
  if (refs.claimedPaise != null && refs.claimedPaise > 0 && refs.claimedPaise !== totalLinesPaise) {
    const d = totalLinesPaise - refs.claimedPaise;
    out.push({ code: 'LINES_VS_CLAIMED', differencePaise: d, text: `Bill lines total is ${rupeeText(d)} ${d > 0 ? 'more' : 'less'} than the claimed amount` });
  }
  if (refs.finalBillPaise != null && refs.finalBillPaise > 0 && refs.finalBillPaise !== totalLinesPaise) {
    const d = totalLinesPaise - refs.finalBillPaise;
    out.push({ code: 'LINES_VS_FINAL_BILL', differencePaise: d, text: `Bill lines total is ${rupeeText(d)} ${d > 0 ? 'more' : 'less'} than the final bill total` });
  }
  return out;
}

/**
 * Straight-through needs bill lines from the hospital or confirmed by a processor. No lines means no automatic
 * approval: a person enters them from the final bill. Customer lines are welcome but a processor confirms them.
 */
export function stpBillCondition(breakup: BillBreakup | null): { ok: boolean; code: 'NO_BILL_LINES' | 'CUSTOMER_LINES_UNCONFIRMED' | null; reason: string | null } {
  if (!breakup || !breakup.lines.length) {
    return { ok: false, code: 'NO_BILL_LINES', reason: 'No itemised bill lines yet. A processor needs to enter them from the final bill' };
  }
  if (breakup.confirmedBy) return { ok: true, code: null, reason: null };
  if (breakup.lines.every((l) => l.source === 'hospital' || l.source === 'processor')) return { ok: true, code: null, reason: null };
  return { ok: false, code: 'CUSTOMER_LINES_UNCONFIRMED', reason: 'Bill lines entered by the customer need a processor to confirm them against the final bill' };
}

/** Lines for the bill engine. People typed them, so there is no extraction confidence to flag. */
export function toEngineLines(breakup: BillBreakup): HealthBillLine[] {
  return breakup.lines.map((l) => ({
    lineNo: l.lineNo, category: l.category, description: l.description,
    days: l.days ?? undefined, quantity: l.quantity, claimedPaise: l.amountPaise, confidence: 1,
  }));
}

/** Parses the editor's JSON payload (rupee amounts as typed) into typed lines. Returns null when unreadable. */
export function parseLinesPayload(json: string): BillLineInput[] | null {
  let raw: unknown;
  try { raw = JSON.parse(json); } catch { return null; }
  if (!Array.isArray(raw)) return null;
  const out: BillLineInput[] = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') return null;
    const o = r as Record<string, unknown>;
    const amount = rupeesToPaise(o.amount);
    const days = o.days === '' || o.days == null ? null : Number(o.days);
    const quantity = o.quantity === '' || o.quantity == null ? null : Number(o.quantity);
    out.push({ category: String(o.category ?? ''), description: String(o.description ?? ''), days, quantity, amountPaise: amount ?? Number.NaN });
  }
  return out;
}

/** "1,85,000.50" or 185000.5 → 18500050 paise. Null when not a plain non-negative amount with at most two decimals. */
export function rupeesToPaise(value: unknown): number | null {
  const s = typeof value === 'number' ? String(value) : typeof value === 'string' ? value.replace(/[,\s₹]/g, '') : '';
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [whole, frac = ''] = s.split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}
