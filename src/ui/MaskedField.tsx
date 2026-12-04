'use client';

import { useId, useRef, useState, useTransition, type FormEvent } from 'react';
import { getDictionary, type Locale } from '@/i18n/shared';
import { Icon } from './Icon';
import { cx } from './cx';

export type RevealResult = { value: string } | { error: string };

export interface MaskedFieldProps {
  /** What the value is: "Bank account", "Aadhaar", "Mobile". */
  label: string;
  /** Already-masked display value from the server, e.g. "XXXX XXXX 4821". The real value never ships until revealed. */
  maskedValue: string;
  /** Server Action: logs the reason with the actor and returns the value or an error. */
  onReveal: (reason: string) => Promise<RevealResult>;
  locale?: Locale;
  /** Hide the reveal control (role cannot reveal). */
  canReveal?: boolean;
  className?: string;
}

/** Masked value with lock glyph and reveal-with-reason; every reveal is logged server-side (§5.3, §21.3). */
export function MaskedField({ label, maskedValue, onReveal, locale = 'en', canReveal = true, className }: MaskedFieldProps) {
  const dict = getDictionary(locale).trust;
  const actions = getDictionary(locale).actions;
  const id = useId();
  const reasonId = `${id}-reason`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const [mode, setMode] = useState<'masked' | 'asking' | 'revealed'>('masked');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [value, setValue] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const revealButton = useRef<HTMLButtonElement>(null);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < 5) {
      setError(dict.revealTooShort);
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        const result = await onReveal(trimmed);
        if ('value' in result) {
          setValue(result.value);
          setMode('revealed');
          setReason('');
        } else {
          setError(result.error);
        }
      } catch {
        setError(getDictionary(locale).states.error);
      }
    });
  }

  function hide() {
    setValue(null);
    setMode('masked');
    requestAnimationFrame(() => revealButton.current?.focus());
  }

  return (
    <div className={cx('ui-masked', `ui-masked--${mode}`, className)}>
      <div className="ui-masked__row">
        <span className="ui-masked__label">{label}</span>
        <span className="ui-masked__value">
          <Icon name={mode === 'revealed' ? 'unlock' : 'lock'} size={16} label={mode === 'revealed' ? undefined : dict.masked} />
          <span className="mono" aria-live="polite">{mode === 'revealed' && value !== null ? value : maskedValue}</span>
        </span>
        {canReveal && mode === 'masked' ? (
          <button ref={revealButton} type="button" className="ui-btn ui-btn--ghost ui-btn--sm" onClick={() => setMode('asking')}>
            <Icon name="eye" size={16} />
            <span className="ui-btn__label">{dict.reveal}</span>
          </button>
        ) : null}
        {mode === 'revealed' ? (
          <span className="ui-masked__logged">
            <Icon name="check" size={14} />
            {dict.revealLogged}
            <button type="button" className="ui-btn ui-btn--link ui-btn--sm" onClick={hide}>
              <span className="ui-btn__label">{dict.hideAgain}</span>
            </button>
          </span>
        ) : null}
      </div>
      {mode === 'asking' ? (
        <form className="ui-masked__form" onSubmit={submit} noValidate>
          <label htmlFor={reasonId} className="ui-field__label">{dict.revealReason}</label>
          <p id={hintId} className="ui-field__hint">{dict.revealHint}</p>
          <div className="ui-masked__controls">
            <input
              id={reasonId}
              className="ui-input"
              value={reason}
              minLength={5}
              required
              autoFocus
              autoComplete="off"
              aria-describedby={error ? `${hintId} ${errorId}` : hintId}
              aria-invalid={error ? true : undefined}
              onChange={(e) => setReason(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setMode('masked');
                  setError(null);
                }
              }}
            />
            <button type="submit" className="ui-btn ui-btn--primary ui-btn--md" disabled={pending} aria-disabled={pending}>
              <span className="ui-btn__label">{pending ? dict.revealing : dict.reveal}</span>
            </button>
            <button
              type="button"
              className="ui-btn ui-btn--ghost ui-btn--md"
              onClick={() => {
                setMode('masked');
                setError(null);
              }}
            >
              <span className="ui-btn__label">{actions.cancel}</span>
            </button>
          </div>
          {error ? (
            <p id={errorId} className="ui-field__error" role="alert">
              <Icon name="alert-circle" size={16} />
              {error}
            </p>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}
