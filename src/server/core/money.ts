// Money is integer paise everywhere (CLAUDE.md rule 3). Formatting uses ₹ with Indian digit grouping.

export type Locale = 'en' | 'hi';

const intlLocale = (locale: Locale) => (locale === 'hi' ? 'hi-IN-u-nu-deva' : 'en-IN');

export function formatINR(paise: number | bigint | string | null | undefined, opts: { locale?: Locale; paise?: boolean } = {}): string {
  if (paise === null || paise === undefined || paise === '') return '—';
  const value = Number(paise) / 100;
  const showPaise = opts.paise ?? !Number.isInteger(value);
  return new Intl.NumberFormat(intlLocale(opts.locale ?? 'en'), {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showPaise ? 2 : 0,
    maximumFractionDigits: showPaise ? 2 : 0,
  }).format(value);
}

export function formatNumber(value: number, locale: Locale = 'en', fractionDigits = 0): string {
  return new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: fractionDigits, minimumFractionDigits: 0 }).format(value);
}

export function rupees(value: number): number {
  return Math.round(value * 100);
}

export function percentOf(paise: number, percent: number): number {
  return Math.round((paise * percent) / 100);
}

export function sumPaise(values: Array<number | null | undefined>): number {
  return values.reduce<number>((total, v) => total + (v ?? 0), 0);
}

/** Parses "1,00,000", "₹ 2500.50" or "2500" into paise. Returns null for anything else. */
export function parseRupeesToPaise(input: string): number | null {
  const cleaned = input.replace(/[₹,\s]/g, '');
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(cleaned)) return null;
  return Math.round(Number(cleaned) * 100);
}
