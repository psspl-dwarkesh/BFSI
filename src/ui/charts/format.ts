import { formatINR, formatNumber } from '@/server/core/money';
import { formatDuration, formatInteger, type Locale } from '@/i18n/shared';

/** number: 1,284 · percent: 42.5% · inr: value is paise → ₹ · minutes: value in minutes → "2h 14m". */
export type ChartValueFormat = 'number' | 'percent' | 'inr' | 'minutes';

export function formatChartValue(value: number, format: ChartValueFormat = 'number', locale: Locale = 'en'): string {
  switch (format) {
    case 'percent':
      return `${formatNumber(value, locale, 1)}%`;
    case 'inr':
      return formatINR(value, { locale });
    case 'minutes':
      return formatDuration(value * 60_000, locale);
    default:
      return formatInteger(value, locale);
  }
}

export function percentText(part: number, whole: number, locale: Locale = 'en'): string {
  if (whole <= 0) return '—';
  return `${formatNumber((part / whole) * 100, locale, part / whole < 0.1 ? 1 : 0)}%`;
}
