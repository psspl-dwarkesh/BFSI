'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { getDictionary, type Locale } from '@/i18n/shared';
import { cx } from './cx';

export interface QueueKeyboardProps {
  /** The queue (QueueTable) to drive. Shortcuts act on rows inside this wrapper. */
  children: ReactNode;
  /** Enable the `a` shortcut (clicks an enabled [data-approve] button in the focused row). */
  enableApprove?: boolean;
  /** Show the shortcut hint line above the queue. Default true. */
  showHint?: boolean;
  locale?: Locale;
  className?: string;
}

function isTyping(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (el as HTMLElement).isContentEditable;
}

/**
 * Keyboard-first worklist (§21.4): j / k move between rows, Enter opens the row, a approves within limit.
 * Shortcuts work when focus is inside the queue or on the page body, never while typing in a field.
 */
export function QueueKeyboard({ children, enableApprove = false, showHint = true, locale = 'en', className }: QueueKeyboardProps) {
  const root = useRef<HTMLDivElement>(null);
  const dict = getDictionary(locale).queue;

  useEffect(() => {
    const container = root.current;
    if (!container) return;
    const rows = () => Array.from(container.querySelectorAll<HTMLTableRowElement>('[data-queue-row]'));

    // Roving tabindex: exactly one row is in the tab order.
    const initial = rows();
    initial.forEach((r, i) => r.setAttribute('tabindex', i === 0 ? '0' : '-1'));

    function focusRow(row: HTMLTableRowElement) {
      for (const r of rows()) r.setAttribute('tabindex', r === row ? '0' : '-1');
      row.focus();
      row.scrollIntoView({ block: 'nearest' });
    }

    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const active = document.activeElement;
      if (isTyping(active)) return;
      const inside = container!.contains(active);
      const onBody = !active || active === document.body;
      if (!inside && !onBody) return;
      const list = rows();
      if (list.length === 0) return;
      const current = active instanceof Element ? active.closest<HTMLTableRowElement>('[data-queue-row]') : null;
      const index = current ? list.indexOf(current) : -1;

      if (e.key === 'j' || e.key === 'k') {
        e.preventDefault();
        const next = e.key === 'j' ? Math.min(list.length - 1, index + 1) : Math.max(0, index < 0 ? 0 : index - 1);
        focusRow(list[next]);
        return;
      }
      if (e.key === 'Enter' && current && active === current) {
        e.preventDefault();
        current.querySelector<HTMLAnchorElement>('a[data-primary]')?.click();
        return;
      }
      if (enableApprove && e.key === 'a' && current) {
        const button = current.querySelector<HTMLButtonElement>('[data-approve]');
        if (button && !button.disabled && button.getAttribute('aria-disabled') !== 'true') {
          e.preventDefault();
          button.click();
        }
      }
    }

    function onFocusIn(e: FocusEvent) {
      const row = e.target instanceof Element ? e.target.closest<HTMLTableRowElement>('[data-queue-row]') : null;
      if (row) for (const r of rows()) r.setAttribute('tabindex', r === row ? '0' : '-1');
    }

    document.addEventListener('keydown', onKey);
    container.addEventListener('focusin', onFocusIn);
    return () => {
      document.removeEventListener('keydown', onKey);
      container.removeEventListener('focusin', onFocusIn);
    };
  }, [enableApprove]);

  return (
    <div ref={root} className={cx('ui-queue-keys', className)}>
      {showHint ? (
        <p className="ui-queue-keys__hint">
          <span className="visually-hidden">{dict.shortcuts}: </span>
          <span><kbd>j</kbd> <kbd>k</kbd> {dict.shortcutMove}</span>
          <span><kbd>Enter</kbd> {dict.shortcutOpen}</span>
          {enableApprove ? <span><kbd>a</kbd> {dict.shortcutApprove}</span> : null}
        </p>
      ) : null}
      {children}
    </div>
  );
}
