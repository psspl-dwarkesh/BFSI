// Client-safe i18n: locale type, Intl formatters (Asia/Kolkata), dictionaries and the typed `t` helper.
// Import from '@/i18n/shared' inside 'use client' components. Server code may import '@/i18n' (adds getLocale).

import { en, type SharedDictionary } from './en';
import { hi } from './hi';

export type Locale = 'en' | 'hi';
export const LOCALES: readonly Locale[] = ['en', 'hi'];
export const DEFAULT_LOCALE: Locale = 'en';
export const TIME_ZONE = 'Asia/Kolkata';
export const LOCALE_COOKIE = 'lang';
export const THEME_COOKIE = 'theme';

export const LOCALE_NAMES: Record<Locale, string> = { en: 'English', hi: 'हिन्दी' };

export function isLocale(value: unknown): value is Locale {
  return value === 'en' || value === 'hi';
}

/** BCP-47 tag for Intl. Hindi uses Devanagari digits so "dates and numerals" change with the language (§21.4). */
export function intlLocale(locale: Locale): string {
  return locale === 'hi' ? 'hi-IN-u-nu-deva' : 'en-IN';
}

export type DateInput = Date | string | number;

function toDate(input: DateInput): Date {
  return input instanceof Date ? input : new Date(input);
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();
function dtf(locale: Locale, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let f = formatterCache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(intlLocale(locale), { timeZone: TIME_ZONE, ...options });
    formatterCache.set(key, f);
  }
  return f;
}

export type DateStyle = 'short' | 'medium' | 'long' | 'weekday';

const DATE_STYLES: Record<DateStyle, Intl.DateTimeFormatOptions> = {
  short: { day: 'numeric', month: 'short' },
  medium: { day: 'numeric', month: 'short', year: 'numeric' },
  long: { day: 'numeric', month: 'long', year: 'numeric' },
  weekday: { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' },
};

/** "4 Dec 2026" (medium, default) · "4 Dec" (short) · "4 December 2026" (long). Always India time. */
export function formatDate(input: DateInput, locale: Locale = DEFAULT_LOCALE, style: DateStyle = 'medium'): string {
  const d = toDate(input);
  if (Number.isNaN(d.getTime())) return '—';
  return dtf(locale, DATE_STYLES[style]).format(d);
}

/** "14:32" — 24-hour, India time. */
export function formatTime(input: DateInput, locale: Locale = DEFAULT_LOCALE): string {
  const d = toDate(input);
  if (Number.isNaN(d.getTime())) return '—';
  return dtf(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
}

/** "4 Dec 2026, 14:32" (medium) or "4 Dec, 14:32" (short). */
export function formatDateTime(input: DateInput, locale: Locale = DEFAULT_LOCALE, style: 'short' | 'medium' = 'medium'): string {
  const d = toDate(input);
  if (Number.isNaN(d.getTime())) return '—';
  return dtf(locale, { ...DATE_STYLES[style], hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
}

/** Machine-readable value for <time dateTime>. */
export function isoString(input: DateInput): string {
  const d = toDate(input);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString();
}

const RELATIVE_UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ['year', 365 * 24 * 3600 * 1000],
  ['month', 30 * 24 * 3600 * 1000],
  ['week', 7 * 24 * 3600 * 1000],
  ['day', 24 * 3600 * 1000],
  ['hour', 3600 * 1000],
  ['minute', 60 * 1000],
];

/** "2 days ago", "in 3 hours", "yesterday". Pass `now` (ms) for deterministic server/client output. */
export function formatRelative(input: DateInput, locale: Locale = DEFAULT_LOCALE, now: number = Date.now()): string {
  const d = toDate(input);
  if (Number.isNaN(d.getTime())) return '—';
  const diff = d.getTime() - now;
  const abs = Math.abs(diff);
  if (abs < 45 * 1000) return getDictionary(locale).relative.justNow;
  const rtf = new Intl.RelativeTimeFormat(intlLocale(locale), { numeric: 'auto' });
  for (const [unit, size] of RELATIVE_UNITS) {
    if (abs >= size || unit === 'minute') {
      return rtf.format(Math.round(diff / size), unit);
    }
  }
  return rtf.format(Math.round(diff / 60000), 'minute');
}

/** Locale-aware integer (Devanagari digits in Hindi). */
/**
 * Text stored by the decision engines can be plain, a JSON string, or a JSON object with `en` and `hi`. Returns the
 * text for the reader's language (English when there is no Hindi), or null when there is none.
 */
export function storedText(raw: string | null | undefined, locale: Locale = DEFAULT_LOCALE): string | null {
  if (raw == null) return null;
  const text = raw.trim();
  if (!text) return null;
  if (text.startsWith('{') || text.startsWith('"')) {
    try {
      const value: unknown = JSON.parse(text);
      if (typeof value === 'string') return value;
      if (value && typeof value === 'object') {
        const v = value as { en?: unknown; hi?: unknown };
        const picked = locale === 'hi' && typeof v.hi === 'string' && v.hi ? v.hi : v.en;
        if (typeof picked === 'string') return picked;
      }
    } catch {
      // Plain text that happens to start with a brace or quote.
    }
  }
  return text;
}

export function formatInteger(value: number, locale: Locale = DEFAULT_LOCALE): string {
  return new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: 0 }).format(value);
}

/** Compact duration for clocks: "1d 4h", "2h 14m", "14m", "45s". */
export function formatDuration(ms: number, locale: Locale = DEFAULT_LOCALE): string {
  const dict = getDictionary(locale).clock;
  const n = (v: number) => formatInteger(v, locale);
  const totalSeconds = Math.max(0, Math.floor(Math.abs(ms) / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (days > 0) return interpolate(dict.days, { d: n(days), h: n(hours) });
  if (hours > 0) return interpolate(dict.hours, { h: n(hours), m: n(minutes) });
  if (minutes > 0) return interpolate(dict.minutes, { m: n(minutes) });
  return interpolate(dict.seconds, { s: n(seconds) });
}

// ------------------------------------------------------------------
// Dictionaries and typed translation
// ------------------------------------------------------------------

export const dictionaries: Record<Locale, SharedDictionary> = { en, hi };
export type { SharedDictionary };

export function getDictionary(locale: Locale = DEFAULT_LOCALE): SharedDictionary {
  return dictionaries[locale] ?? en;
}

/** Dot-paths to every string leaf of a dictionary, e.g. 'shell.home' | 'claimStatus.paid'. */
export type MessageKeys<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : MessageKeys<T[K], `${P}${K}.`>;
}[keyof T & string];

export type SharedMessageKey = MessageKeys<SharedDictionary>;
export type TranslationVars = Record<string, string | number>;

export function interpolate(template: string, vars?: TranslationVars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match,
  );
}

export type Translator<D> = ((key: MessageKeys<D>, vars?: TranslationVars) => string) & { dict: D };

/**
 * Typed translator over any dictionary object (shared or page-specific):
 *   const t = createT(getDictionary(locale));  t('clock.left', { time: '2h 14m' })
 * Unknown keys fail type-checking; at runtime a missing key returns the key itself.
 */
export function createT<D extends object>(dict: D): Translator<D> {
  const t = ((key: string, vars?: TranslationVars) => {
    let node: unknown = dict;
    for (const part of key.split('.')) {
      if (node && typeof node === 'object' && part in (node as Record<string, unknown>)) {
        node = (node as Record<string, unknown>)[part];
      } else {
        return key;
      }
    }
    return typeof node === 'string' ? interpolate(node, vars) : key;
  }) as Translator<D>;
  t.dict = dict;
  return t;
}

export { en, hi };
