'use client';

import { useId, useRef, type ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import { buttonClass, type ButtonVariant } from './Button';
import { cx } from './cx';

export interface DialogProps {
  /** Label of the button that opens the dialog. */
  triggerLabel: ReactNode;
  triggerVariant?: ButtonVariant;
  triggerIcon?: IconName;
  triggerSize?: 'sm' | 'md' | 'lg';
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** Footer actions. A button with value="close" inside a <form method="dialog"> closes it natively. */
  footer?: ReactNode;
  closeLabel?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Modal dialog on native <dialog>: focus is trapped and restored by the browser, Esc closes,
 * the rest of the page is inert while open.
 */
export function Dialog({
  triggerLabel,
  triggerVariant = 'secondary',
  triggerIcon,
  triggerSize = 'md',
  title,
  description,
  children,
  footer,
  closeLabel = 'Close',
  size = 'md',
  className,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const titleId = `${id}-title`;
  const descId = `${id}-desc`;
  return (
    <>
      <button type="button" className={buttonClass({ variant: triggerVariant, size: triggerSize })} onClick={() => ref.current?.showModal()}>
        {triggerIcon ? <Icon name={triggerIcon} size={18} /> : null}
        <span className="ui-btn__label">{triggerLabel}</span>
      </button>
      <dialog
        ref={ref}
        className={cx('ui-dialog', `ui-dialog--${size}`, className)}
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        onClick={(e) => {
          // Click on the backdrop (the dialog element itself, outside the panel) closes it.
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
      >
        <div className="ui-dialog__panel">
          <header className="ui-dialog__header">
            <h2 id={titleId} className="ui-dialog__title">{title}</h2>
            <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm ui-btn--icon" aria-label={closeLabel} onClick={() => ref.current?.close()}>
              <Icon name="x" size={18} />
            </button>
          </header>
          {description ? <p id={descId} className="ui-dialog__desc">{description}</p> : null}
          {children ? <div className="ui-dialog__body">{children}</div> : null}
          {footer ? <footer className="ui-dialog__footer">{footer}</footer> : null}
        </div>
      </dialog>
    </>
  );
}
