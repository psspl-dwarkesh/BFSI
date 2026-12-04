'use client';

import { useId, useRef, useState, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { getDictionary, type Locale } from '@/i18n/shared';
import { Icon } from './Icon';
import { buttonClass } from './Button';
import { cx } from './cx';

export interface KillSwitchConfirmProps {
  /** Trigger label: "Pause straight-through processing". */
  triggerLabel: string;
  title: string;
  /** What happens and who is affected. */
  description?: ReactNode;
  /** Exact text the user must type, e.g. "PAUSE STP". */
  confirmPhrase: string;
  confirmLabel?: string;
  /** Server Action receiving FormData (hiddenFields + `confirmation`). Re-check permission and phrase server-side. */
  action: (formData: FormData) => void | Promise<void>;
  hiddenFields?: Record<string, string>;
  /** danger (default) for destructive switches; secondary for restoring a switch. */
  triggerVariant?: 'danger' | 'secondary';
  disabled?: boolean;
  locale?: Locale;
}

function ConfirmButton({ enabled, label, workingLabel }: { enabled: boolean; label: string; workingLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={buttonClass({ variant: 'danger' })} disabled={!enabled || pending} aria-disabled={!enabled || pending}>
      <Icon name="power" size={18} />
      <span className="ui-btn__label">{pending ? workingLabel : label}</span>
    </button>
  );
}

/** Type-to-confirm dialog for irreversible switches (§21.4, §22). Native <dialog>: focus trap and Esc built in. */
export function KillSwitchConfirm({
  triggerLabel,
  title,
  description,
  confirmPhrase,
  confirmLabel,
  action,
  hiddenFields,
  triggerVariant = 'danger',
  disabled,
  locale = 'en',
}: KillSwitchConfirmProps) {
  const dict = getDictionary(locale);
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [typed, setTyped] = useState('');
  const matches = typed.trim() === confirmPhrase;

  async function submit(formData: FormData) {
    await action(formData);
    setTyped('');
    ref.current?.close();
  }

  return (
    <>
      <button
        type="button"
        className={buttonClass({ variant: triggerVariant })}
        disabled={disabled}
        onClick={() => {
          setTyped('');
          ref.current?.showModal();
        }}
      >
        <Icon name="power" size={18} />
        <span className="ui-btn__label">{triggerLabel}</span>
      </button>
      <dialog ref={ref} className={cx('ui-dialog', 'ui-dialog--sm', 'ui-dialog--danger')} aria-labelledby={`${id}-title`} aria-describedby={`${id}-desc`}>
        <form action={submit} className="ui-dialog__panel">
          <header className="ui-dialog__header">
            <h2 id={`${id}-title`} className="ui-dialog__title">
              <Icon name="alert" size={20} className="ui-dialog__danger-icon" />
              {title}
            </h2>
            <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm ui-btn--icon" aria-label={dict.actions.close} onClick={() => ref.current?.close()}>
              <Icon name="x" size={18} />
            </button>
          </header>
          <div id={`${id}-desc`} className="ui-dialog__desc">
            {description ? <div>{description}</div> : null}
            <p>{dict.killSwitch.cannotUndo}</p>
          </div>
          {hiddenFields ? Object.entries(hiddenFields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />) : null}
          <div className="ui-field">
            <label htmlFor={`${id}-confirm`} className="ui-field__label">
              {dict.killSwitch.typeToConfirm.split(/(\{phrase\})/).map((part, i) =>
                part === '{phrase}' ? (
                  <code key={i} className="ui-killswitch__phrase">{confirmPhrase}</code>
                ) : (
                  <span key={i}>{part}</span>
                ),
              )}
            </label>
            <input
              id={`${id}-confirm`}
              name="confirmation"
              className="ui-input mono"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              aria-describedby={`${id}-status`}
            />
            <p id={`${id}-status`} className="ui-field__hint" aria-live="polite">
              {typed.length > 0 && !matches ? dict.killSwitch.mismatch : ' '}
            </p>
          </div>
          <footer className="ui-dialog__footer">
            <button type="button" className={buttonClass({ variant: 'ghost' })} onClick={() => ref.current?.close()}>
              <span className="ui-btn__label">{dict.actions.cancel}</span>
            </button>
            <ConfirmButton enabled={matches} label={confirmLabel ?? triggerLabel} workingLabel={dict.states.working} />
          </footer>
        </form>
      </dialog>
    </>
  );
}
