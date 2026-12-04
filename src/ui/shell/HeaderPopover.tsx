'use client';
// A small header popup: a trigger button and a panel that closes on outside click, Escape or navigation.
// Used for the role switcher and the profile menu in every portal's top bar.
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { cx } from '../cx';

export interface HeaderPopoverProps {
  /** Accessible name of the trigger when its content is not plain text (e.g. an avatar). */
  label: string;
  trigger: ReactNode;
  children: ReactNode;
  /** Panel alignment under the trigger. */
  align?: 'start' | 'end';
  className?: string;
  triggerClassName?: string;
  panelClassName?: string;
}

export function HeaderPopover({ label, trigger, children, align = 'end', className, triggerClassName, panelClassName }: HeaderPopoverProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const pathname = usePathname();
  const [openedAt, setOpenedAt] = useState(pathname);

  // Close after navigation: compare the path the panel opened on (state, not an effect).
  if (open && openedAt !== pathname) {
    setOpen(false);
    setOpenedAt(pathname);
  }

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); buttonRef.current?.focus(); }
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onPointer); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div ref={rootRef} className={cx('ui-pop', open && 'ui-pop--open', className)}>
      <button
        ref={buttonRef}
        type="button"
        className={cx('ui-pop__trigger', triggerClassName)}
        aria-label={label}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => { setOpen((o) => !o); setOpenedAt(pathname); }}
      >
        {trigger}
      </button>
      <div id={panelId} className={cx('ui-pop__panel', `ui-pop__panel--${align}`, panelClassName)} hidden={!open}>
        {children}
      </div>
    </div>
  );
}

/** A submit button for forms inside a popup: shows a busy state while its form is sending. */
export function PopoverSubmit({ className, current, children }: { className?: string; current?: boolean; children: ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={cx(className, pending && 'is-busy')} aria-current={current ? 'true' : undefined} disabled={pending} aria-busy={pending || undefined}>
      {children}
    </button>
  );
}
