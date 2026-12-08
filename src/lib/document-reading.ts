// Presentation of what document intake read (§6.2): formats read values and writes the plain note a customer sees
// under each document. Client-safe: no server imports beyond pure formatters.

import { formatINR } from '@/server/core/money';
import { formatDate, type Locale } from '@/i18n/shared';

export type ReadField = {
  key: string; label: string; labelHi?: string; value: string; confidence: number; found?: boolean; required?: boolean;
  kind?: 'text' | 'name' | 'date' | 'amount' | 'id'; corrected?: boolean; confirmedBy?: string;
};
export type ReadCheck = { key: string; label: string; result: 'matches' | 'differs'; read: string; expected: string; note: string; reviewedBy?: string; reviewedAt?: string };
export type StoredExtraction = {
  engine?: string; method?: string; classifiedAs?: string; fields?: ReadField[]; checks?: ReadCheck[]; text?: string; ms?: number;
  quality?: { readable?: boolean; reason?: 'could_not_read' | 'no_text' | 'blurred' | null; meanConfidence?: number };
};

const AMOUNT_KEYS = new Set(['total', 'amount']);
const DATE_KEYS = new Set(['admission_date', 'discharge_date', 'bill_date', 'report_date', 'dob', 'valid_till', 'date']);

/** Older records carry no `found` flag: a value means it was read. */
export function wasFound(field: ReadField): boolean {
  return field.found ?? field.value !== '';
}

export function formatReadValue(field: Pick<ReadField, 'key' | 'kind' | 'value'>, locale: Locale = 'en'): string {
  if (!field.value) return '';
  const kind = field.kind ?? (AMOUNT_KEYS.has(field.key) ? 'amount' : DATE_KEYS.has(field.key) ? 'date' : 'text');
  if (kind === 'amount') {
    const rupees = Number(field.value);
    return Number.isFinite(rupees) ? formatINR(Math.round(rupees * 100), { locale }) : field.value;
  }
  if (kind === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(field.value)) return formatDate(`${field.value}T00:00:00+05:30`, locale);
  return field.value;
}

export function fieldLabel(field: ReadField, locale: Locale): string {
  return locale === 'hi' && field.labelHi ? field.labelHi : field.label;
}

const UNREADABLE: Record<'could_not_read' | 'no_text' | 'blurred', { en: string; hi: string }> = {
  could_not_read: { en: 'We could not open this file. Upload it again as a photo or a PDF.', hi: 'यह फ़ाइल खुल नहीं सकी। इसे फ़ोटो या PDF के रूप में फिर से अपलोड करें।' },
  no_text: { en: 'We could not find any writing on it. Photograph the page flat, in good light, with all four corners showing.', hi: 'इस पर कोई लिखावट नहीं मिली। पेज को सीधा, अच्छी रोशनी में, चारों कोने दिखाते हुए फ़ोटो लें।' },
  blurred: { en: 'The photo is not sharp enough to read. Take it again in good light and hold the phone still.', hi: 'फ़ोटो इतनी साफ़ नहीं है कि पढ़ी जा सके। अच्छी रोशनी में फ़ोन स्थिर रखकर दोबारा लें।' },
};

/**
 * The line a customer sees under one document: why it could not be read, what differs from the claim, or the first
 * few values we read from it. Null when there is nothing useful to say.
 */
export function customerReadingNote(extraction: StoredExtraction | null | undefined, state: string, locale: Locale): string | null {
  if (!extraction) return null;
  const hi = locale === 'hi';
  if (state === 'unreadable') {
    const reason = extraction.quality?.reason ?? 'blurred';
    return UNREADABLE[reason]?.[hi ? 'hi' : 'en'] ?? null;
  }
  const fields = (extraction.fields ?? []).filter((f) => wasFound(f) && f.value);
  const differs = (extraction.checks ?? []).filter((c) => c.result === 'differs');
  if (differs.some((c) => c.key === 'doc_type')) {
    return hi ? 'यह किसी दूसरे दस्तावेज़ जैसा दिखता है। अगर गलत फ़ाइल चुनी गई है तो सही दस्तावेज़ भी अपलोड करें।' : 'This looks like a different document. If you picked the wrong file, upload the right one as well.';
  }
  const mismatch = differs.find((c) => c.key !== 'doc_type');
  if (mismatch) {
    const field = fields.find((f) => f.key === mismatch.key);
    const label = field ? fieldLabel(field, locale) : mismatch.label;
    return hi ? `${label} आपके क्लेम से अलग है। हमारी टीम इसे जाँचेगी।` : `The ${label.toLowerCase()} on this document is different from your claim. Our team will check it.`;
  }
  if (!fields.length) return null;
  const shown = fields.slice(0, 3).map((f) => `${fieldLabel(f, locale)}: ${formatReadValue(f, locale)}`).join(' · ');
  return hi ? `हमने पढ़ा: ${shown}` : `We read: ${shown}`;
}
