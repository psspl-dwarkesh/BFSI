'use client';

import { useState, useSyncExternalStore } from 'react';
import { formatDateTime, formatDuration, getDictionary, interpolate, isoString, type Locale } from '@/i18n/shared';
import { clockSnapshot, subscribeClock } from './clock-store';
import { slaState } from './sla';
import { cx } from './cx';

export interface PromiseClockProps {
  /** When the promise window opened (ISO). */
  startedAt: string;
  /** When the promise is due (ISO). */
  dueAt: string;
  /** Freeze the clock at this instant (ISO), e.g. while waiting for the customer. */
  pausedAt?: string | null;
  /** Shown as "Paused — {reason}". Defaults to "waiting for documents". */
  pausedReason?: string;
  /** Demo time travel: the clock reads clientNow + offset. */
  serverNowOffsetMs?: number;
  /** What the promise is, e.g. "Decision on your claim" or "Pre-auth response". */
  label: string;
  /** Small ring + phrase only (queues, table cells). The absolute due time stays in the tooltip. */
  compact?: boolean;
  /** Customer-facing: once past due, show a calm "we're on it" phrase in a neutral tone, not a red breach. */
  reassure?: boolean;
  locale?: Locale;
  className?: string;
}

const REASSURE: Record<Locale, string> = {
  en: 'Our team is on it',
  hi: 'हमारी टीम इस पर काम कर रही है',
};

/**
 * Countdown ring with plain-language time left. Warning under 25% remaining, critical once breached.
 * Ticks every second; announces politely only when it crosses a threshold.
 */
export function PromiseClock({
  startedAt,
  dueAt,
  pausedAt,
  pausedReason,
  serverNowOffsetMs = 0,
  label,
  compact,
  reassure,
  locale = 'en',
  className,
}: PromiseClockProps) {
  const tick = useSyncExternalStore(subscribeClock, clockSnapshot, clockSnapshot);
  const now = tick + serverNowOffsetMs;
  const state = slaState({ startedAt, dueAt, pausedAt, now });
  const [initialTone] = useState(state.tone);
  const dict = getDictionary(locale).clock;
  // Customers see a calm, neutral message once a promise is past due; staff keep the red breach signal.
  const softBreach = Boolean(reassure && state.breached);
  const displayTone = softBreach ? 'neutral' : state.tone;

  let phrase: string;
  if (softBreach) {
    phrase = REASSURE[locale];
  } else if (state.paused && !state.breached) {
    phrase = interpolate(dict.paused, { reason: pausedReason ?? dict.pausedDefault });
  } else if (state.breached) {
    phrase = interpolate(dict.breachedAgo, { time: formatDuration(-state.remainingMs, locale) });
  } else {
    phrase = interpolate(dict.left, { time: formatDuration(state.remainingMs, locale) });
  }

  const dueText = formatDateTime(dueAt, locale, 'short');
  const dueLine = interpolate(state.breached ? dict.dueWas : dict.dueBy, { datetime: dueText });
  const stateWord =
    displayTone === 'critical' ? dict.breached : displayTone === 'warning' ? dict.atRisk : displayTone === 'neutral' ? dict.pausedState : dict.onTrack;

  let announcement = '';
  if (state.tone !== initialTone) {
    if (state.tone === 'warning') announcement = interpolate(dict.nowAtRisk, { label });
    else if (state.tone === 'critical') announcement = interpolate(dict.nowBreached, { label });
  }

  const size = compact ? 24 : 44;
  const stroke = compact ? 3 : 4;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const fraction = state.breached ? 1 : state.remainingFraction;
  const offset = c * (1 - fraction);
  const secondAngle = ((now / 1000) % 60) * 6;
  const running = !state.paused;

  return (
    <div
      role="timer"
      aria-label={label}
      className={cx('ui-clock', `ui-clock--${displayTone}`, compact && 'ui-clock--compact', className)}
      title={`${label} · ${dueLine}`}
    >
      <svg className="ui-clock__ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" focusable="false">
        <circle className="ui-clock__track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} fill="none" />
        <circle
          className="ui-clock__arc"
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={c}
          strokeDashoffset={offset}
          strokeLinecap={fraction > 0 && fraction < 1 ? 'round' : 'butt'}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          suppressHydrationWarning
        />
        {running && !compact ? (
          <circle
            className="ui-clock__tick"
            cx={size / 2}
            cy={stroke / 2}
            r={stroke / 2 + 0.5}
            transform={`rotate(${secondAngle} ${size / 2} ${size / 2})`}
            suppressHydrationWarning
          />
        ) : null}
        {state.paused && !compact ? (
          <path className="ui-clock__pause" d={`M${size / 2 - 4} ${size / 2 - 5}v10M${size / 2 + 4} ${size / 2 - 5}v10`} strokeWidth={2.5} />
        ) : null}
      </svg>
      <span className="ui-clock__text">
        {!compact ? <span className="ui-clock__label">{label}</span> : null}
        <span className="ui-clock__phrase" suppressHydrationWarning>
          {phrase}
        </span>
        {compact ? (
          <span className="visually-hidden">
            {softBreach ? ` · ${dueLine}` : ` · ${stateWord} · ${dueLine}`}
          </span>
        ) : (
          <span className="ui-clock__due">
            {displayTone === 'warning' || displayTone === 'critical' ? <span className="ui-clock__state">{stateWord}</span> : null}
            <time dateTime={isoString(dueAt)}>{dueLine}</time>
          </span>
        )}
      </span>
      <span className="visually-hidden" aria-live="polite">
        {announcement}
      </span>
    </div>
  );
}
