import Link from 'next/link';
import { useId, type ReactNode } from 'react';
import { getDictionary, type Locale } from '@/i18n/shared';
import { TableScroll } from './DataTable';
import type { SlaTone } from './sla';
import { cx } from './cx';

export interface QueueHeader {
  label: ReactNode;
  align?: 'start' | 'end' | 'center';
  /** Hide on narrow screens. */
  hideBelow?: 'sm' | 'md';
  /** Visually hidden header (e.g. the actions column). */
  hidden?: boolean;
}

export interface QueueTableProps {
  /** What the queue is: "My queue — sorted by SLA risk". */
  caption: ReactNode;
  captionHidden?: boolean;
  /** Column headers. The first header labels the row-title column rendered by QueueRow. */
  headers: Array<ReactNode | QueueHeader>;
  /** <QueueRow> elements. */
  children: ReactNode;
  /** Shown instead of the table when there are no rows (e.g. <EmptyState/>). */
  empty?: ReactNode;
  isEmpty?: boolean;
  id?: string;
  className?: string;
}

function isHeader(h: ReactNode | QueueHeader): h is QueueHeader {
  return typeof h === 'object' && h !== null && 'label' in (h as object) && !('$$typeof' in (h as object));
}

/** Worklist table with SLA colour rails. Wrap in <QueueKeyboard> for j/k, Enter and a. */
export function QueueTable({ caption, captionHidden, headers, children, empty, isEmpty, id, className }: QueueTableProps) {
  const captionId = `q${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  if (isEmpty && empty) return <>{empty}</>;
  return (
    <TableScroll labelledBy={captionId} className={className}>
      <table id={id} className="ui-table ui-queue" data-queue>
        <caption id={captionId} className={captionHidden ? 'visually-hidden' : 'ui-table__caption'}>{caption}</caption>
        <thead>
          <tr>
            {headers.map((h, i) => {
              const header = isHeader(h) ? h : { label: h };
              return (
                <th
                  key={i}
                  scope="col"
                  className={cx(header.align && `ui-align-${header.align}`, header.hideBelow && `ui-hide-below-${header.hideBelow}`)}
                >
                  {header.hidden ? <span className="visually-hidden">{header.label}</span> : header.label}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </TableScroll>
  );
}

export interface QueueRowProps {
  /** Where Enter / the title link goes. */
  href: string;
  /** Row title: claim number, customer, alert id. */
  title: ReactNode;
  subtitle?: ReactNode;
  /** SLA rail colour: compute with slaTone({ startedAt, dueAt, now }). */
  tone: SlaTone;
  /** Override the screen-reader SLA wording. */
  slaLabel?: string;
  /** Remaining cells (<td>…</td>), matching the headers after the first. */
  children?: ReactNode;
  /** Highlight as selected (e.g. the row open in a side panel). */
  selected?: boolean;
  locale?: Locale;
  className?: string;
}

/**
 * Focusable queue row with a left-edge SLA rail. Put a button with data-approve inside a cell to let the
 * `a` shortcut trigger it (QueueKeyboard clicks it only if it is enabled).
 */
export function QueueRow({ href, title, subtitle, tone, slaLabel, children, selected, locale = 'en', className }: QueueRowProps) {
  const dict = getDictionary(locale).queue;
  const sla = slaLabel ?? (tone === 'critical' ? dict.slaCritical : tone === 'warning' ? dict.slaWarning : tone === 'good' ? dict.slaGood : '');
  return (
    <tr
      tabIndex={-1}
      data-queue-row
      data-href={href}
      data-sla={tone}
      data-selected={selected ? '' : undefined}
      className={cx('ui-queue__row', `ui-queue__row--${tone}`, selected && 'ui-queue__row--selected', className)}
    >
      <th scope="row" className="ui-queue__title-cell">
        <Link href={href} data-primary className="ui-queue__link">
          {title}
        </Link>
        {subtitle ? <span className="ui-queue__subtitle">{subtitle}</span> : null}
        {sla ? <span className="visually-hidden">{` — ${sla}`}</span> : null}
      </th>
      {children}
    </tr>
  );
}
