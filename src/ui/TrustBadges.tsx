import { formatDate, formatRelative, getDictionary, interpolate, isoString, type Locale } from '@/i18n/shared';
import { Icon } from './Icon';
import { cx } from './cx';

export interface VerifiedBadgeProps {
  /** ISO date of verification. */
  date: string;
  /** What was verified, shown before the date: "Bank account". Optional. */
  subject?: string;
  locale?: Locale;
  className?: string;
}

/** Lock glyph + --security-verified "Verified on 4 Dec 2026" (verified payee, device, signed document). */
export function VerifiedBadge({ date, subject, locale = 'en', className }: VerifiedBadgeProps) {
  const dict = getDictionary(locale).trust;
  return (
    <span className={cx('ui-verified', className)}>
      <Icon name="lock" size={14} strokeWidth={2} />
      {subject ? <span className="ui-verified__subject">{subject}</span> : null}
      <span>
        {dict.verifiedOn.split(/(\{date\})/).map((part, i) =>
          part === '{date}' ? (
            <time key={i} dateTime={isoString(date)}>{formatDate(date, locale)}</time>
          ) : (
            <span key={i}>{part}</span>
          ),
        )}
      </span>
    </span>
  );
}

export interface CoolingOffBadgeProps {
  /** ISO time the contact or bank account changed. */
  changedAt: string;
  /** ISO time extra verification stops being required. */
  until: string;
  /** Current time in ms (server render). Defaults to the render time. */
  now?: number;
  locale?: Locale;
  className?: string;
}

/** "Changed 2 days ago — payouts need extra verification until 6 Dec 2026" (§12.2). */
export function CoolingOffBadge({ changedAt, until, now, locale = 'en', className }: CoolingOffBadgeProps) {
  const dict = getDictionary(locale).trust;
  const text = interpolate(dict.coolingOff, {
    ago: formatRelative(changedAt, locale, now),
    date: formatDate(until, locale),
  });
  return (
    <span className={cx('ui-cooling', className)}>
      <Icon name="clock" size={14} strokeWidth={2} />
      <span>{text}</span>
    </span>
  );
}
