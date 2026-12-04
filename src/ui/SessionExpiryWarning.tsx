'use client';

import { useState, useSyncExternalStore, useTransition } from 'react';
import { formatDuration, getDictionary, interpolate, type Locale } from '@/i18n/shared';
import { clockSnapshot, subscribeClock } from './clock-store';
import { Icon } from './Icon';

export type ExtendResult = { expiresAt: string } | { error: string } | void;

export interface SessionExpiryWarningProps {
  /** When the session ends (ISO). */
  expiresAt: string;
  /** Start warning this long before expiry. Default 2 minutes. */
  warnBeforeMs?: number;
  /** Server Action that refreshes the session and returns the new expiry. */
  onExtend: () => Promise<ExtendResult>;
  /** Where "Sign in again" goes after expiry (opens in a new tab so this page and its form data stay). */
  signInHref?: string;
  /** Demo time travel offset, same as PromiseClock. */
  serverNowOffsetMs?: number;
  locale?: Locale;
}

/**
 * Non-modal warning before the session ends. It never navigates or clears the page, so form data is kept
 * (§21.3 "session-expiry warning with save-draft, not data loss").
 */
export function SessionExpiryWarning({ expiresAt, warnBeforeMs = 120_000, onExtend, signInHref = '/sign-in', serverNowOffsetMs = 0, locale = 'en' }: SessionExpiryWarningProps) {
  const tick = useSyncExternalStore(subscribeClock, clockSnapshot, clockSnapshot);
  const [extendedTo, setExtendedTo] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const dict = getDictionary(locale).session;

  const expiry = extendedTo && Date.parse(extendedTo) > Date.parse(expiresAt) ? extendedTo : expiresAt;
  const remaining = Date.parse(expiry) - (tick + serverNowOffsetMs);
  const warning = remaining > 0 && remaining <= warnBeforeMs;
  const expired = remaining <= 0;

  function extend() {
    setFailed(false);
    startTransition(async () => {
      try {
        const result = await onExtend();
        if (result && 'expiresAt' in result) {
          setExtendedTo(result.expiresAt);
          setMessage(dict.extended);
        } else if (result && 'error' in result) {
          setFailed(true);
        }
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <>
      <p className="visually-hidden" role="status">{message}</p>
      {warning || expired ? (
        <section className="ui-session-warning" aria-labelledby="ui-session-title" data-state={expired ? 'expired' : 'warning'}>
          <Icon name={expired ? 'lock' : 'clock'} size={22} className="ui-session-warning__icon" />
          <div className="ui-session-warning__content">
            <p id="ui-session-title" className="ui-session-warning__title" role="alert">
              {expired ? dict.expiredTitle : dict.expiringTitle}
            </p>
            <p className="ui-session-warning__body">
              {expired ? dict.expiredBody : interpolate(dict.expiringBody, { time: formatDuration(remaining, locale) })}
            </p>
            {failed ? <p className="ui-field__error">{dict.extendFailed}</p> : null}
          </div>
          <div className="ui-session-warning__actions">
            {expired ? (
              <a className="ui-btn ui-btn--primary ui-btn--md" href={signInHref} target="_blank" rel="noopener">
                <span className="ui-btn__label">{dict.signInAgain}</span>
              </a>
            ) : (
              <button type="button" className="ui-btn ui-btn--primary ui-btn--md" onClick={extend} disabled={pending}>
                <span className="ui-btn__label">{pending ? dict.extending : dict.staySignedIn}</span>
              </button>
            )}
          </div>
        </section>
      ) : null}
    </>
  );
}
