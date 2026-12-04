import type { ReactNode } from 'react';
import { formatDateTime, formatTime, getDictionary, interpolate, isoString, type Locale } from '@/i18n/shared';
import { Icon } from './Icon';
import { cx } from './cx';

export interface TimelineItem {
  id?: string;
  /** When it happened (done/current) or is expected (upcoming). ISO string. */
  at?: string | null;
  /** Sentence-case event, e.g. "Moved to assessment". */
  title: ReactNode;
  /** Who did it, already phrased: "by rule STP-7" or "by Asha Rao (Claims processor)". */
  actorLabel?: string;
  detail?: ReactNode;
  state: 'done' | 'current' | 'upcoming';
}

export interface TimelineProps {
  items: TimelineItem[];
  locale?: Locale;
  /** Accessible name for the list. */
  label?: string;
  /** 'time' prints 14:32; 'datetime' prints 4 Dec, 14:32 (default). */
  timeStyle?: 'time' | 'datetime';
  className?: string;
}

/**
 * Every status change with its audit line: "Moved to assessment, 14:32, by rule STP-7".
 * Nothing happens silently (§21.3).
 */
export function Timeline({ items, locale = 'en', label, timeStyle = 'datetime', className }: TimelineProps) {
  const dict = getDictionary(locale);
  const fmt = (at: string) => (timeStyle === 'time' ? formatTime(at, locale) : formatDateTime(at, locale, 'short'));
  return (
    <ol className={cx('ui-timeline', className)} aria-label={label}>
      {items.map((item, i) => (
        <li
          key={item.id ?? i}
          className={cx('ui-timeline__item', `ui-timeline__item--${item.state}`)}
          aria-current={item.state === 'current' ? 'step' : undefined}
        >
          <span className="ui-timeline__marker" aria-hidden="true">
            {item.state === 'done' ? <Icon name="check" size={12} strokeWidth={2.5} /> : null}
          </span>
          <div className="ui-timeline__content">
            <div className="ui-timeline__line">
              <span className="ui-timeline__title">{item.title}</span>
            </div>
            {item.state !== 'upcoming' && (item.at || item.actorLabel) ? (
              <p className="ui-timeline__meta">
                {item.at ? <time className="ui-timeline__time" dateTime={isoString(item.at)}>{fmt(item.at)}</time> : null}
                {item.at && item.actorLabel ? <span aria-hidden="true">{' · '}</span> : null}
                {item.actorLabel ? <span className="ui-timeline__actor">{item.actorLabel}</span> : null}
              </p>
            ) : null}
            {item.state === 'upcoming' && item.at ? (
              <p className="ui-timeline__meta ui-timeline__expected">{interpolate(dict.timeline.expected, { time: fmt(item.at) })}</p>
            ) : null}
            {item.state === 'current' ? <span className="visually-hidden">{dict.progress.current}</span> : null}
            {item.detail ? <div className="ui-timeline__detail">{item.detail}</div> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
