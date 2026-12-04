'use client';

import { useRef, type ReactNode } from 'react';
import { Icon } from '../Icon';
import { ShellNav } from './ShellNav';
import type { ShellNavSection } from './nav';

export interface MobileNavProps {
  sections: ShellNavSection[];
  navLabel: string;
  openLabel: string;
  closeLabel: string;
  /** Brand block shown at the top of the drawer. */
  header: ReactNode;
  /** User block + user actions shown at the bottom of the drawer. */
  footer?: ReactNode;
}

/**
 * Menu button + off-canvas drawer for widths ≤ 900px. Built on a modal <dialog>: the page behind is inert,
 * focus stays inside, Esc closes, and focus returns to the menu button.
 */
export function MobileNav({ sections, navLabel, openLabel, closeLabel, header, footer }: MobileNavProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current?.close();
  return (
    <>
      <button
        type="button"
        className="ui-btn ui-btn--ghost ui-btn--md ui-btn--icon ui-shell__menu"
        aria-label={openLabel}
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <Icon name="menu" size={22} />
      </button>
      <dialog
        ref={dialog}
        className="ui-drawer"
        aria-label={navLabel}
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
      >
        <div className="ui-drawer__panel">
          <div className="ui-drawer__header">
            {header}
            <button type="button" className="ui-btn ui-btn--ghost ui-btn--md ui-btn--icon" aria-label={closeLabel} onClick={close}>
              <Icon name="x" size={22} />
            </button>
          </div>
          <ShellNav sections={sections} label={navLabel} onNavigate={close} className="ui-drawer__nav" />
          {footer ? <div className="ui-drawer__footer">{footer}</div> : null}
        </div>
      </dialog>
    </>
  );
}
