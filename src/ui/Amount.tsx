import { formatINR } from '@/server/core/money';
import type { Locale } from '@/i18n/shared';
import { cx } from './cx';

export interface AmountProps {
  /** Integer paise (number, bigint or numeric string). null/undefined renders an em dash. */
  paise: number | bigint | string | null | undefined;
  /**
   * default: body text · payable: --money-positive · deduction: --money-deduction (never red) · muted: secondary text.
   */
  variant?: 'default' | 'payable' | 'deduction' | 'muted';
  locale?: Locale;
  /** Force paise display (₹18,400.50). By default paise show only when non-zero. */
  showPaise?: boolean;
  /** Prefix a sign: minus (U+2212) for deductions, plus for credits. */
  sign?: 'none' | 'minus' | 'plus';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /** Semibold weight. */
  strong?: boolean;
  /** Visually hidden words read before the amount, e.g. "deducted". */
  srPrefix?: string;
  className?: string;
}

/** Money: ₹ with Indian digit grouping (1,00,000), tabular figures, never truncated. */
export function Amount({ paise, variant = 'default', locale = 'en', showPaise, sign = 'none', size = 'md', strong, srPrefix, className }: AmountProps) {
  const text = formatINR(paise, { locale, paise: showPaise });
  const empty = paise === null || paise === undefined || paise === '';
  const prefix = empty ? '' : sign === 'minus' ? '−' : sign === 'plus' ? '+' : '';
  return (
    <data
      value={empty ? '' : String(paise)}
      className={cx(
        'amount',
        'ui-amount',
        variant === 'payable' && 'amount--payable',
        variant === 'deduction' && 'amount--deduction',
        variant === 'muted' && 'ui-amount--muted',
        size !== 'md' && `ui-amount--${size}`,
        strong && 'ui-amount--strong',
        className,
      )}
    >
      {srPrefix ? <span className="visually-hidden">{srPrefix} </span> : null}
      {prefix}
      {text}
    </data>
  );
}
