// Small shared pieces for the ops workbench pages: a label/figure list for side cards and the open-status test.
import type { ReactNode } from 'react';

const CLOSED = new Set(['paid', 'closed', 'rejected', 'withdrawn', 'closed_awaiting_documents', 'draft']);
export const isOpenStatus = (status: string) => !CLOSED.has(status);

export type MixItem = { label: ReactNode; figure: ReactNode };

/** Label on the left, figure on the right. Used in side cards for short breakdowns. */
export function MixRows({ items, label }: { items: MixItem[]; label?: string }) {
  return (
    <ul className="ops-rows" role="list" aria-label={label}>
      {items.map((it, i) => (
        <li key={i}>
          <span className="ops-rows__label">{it.label}</span>
          <span className="ops-rows__figure">{it.figure}</span>
        </li>
      ))}
    </ul>
  );
}

export const LINE_LABELS: Record<string, string> = { health: 'Health', motor: 'Motor' };

export function share(part: number, whole: number): string {
  return whole > 0 ? `${Math.round((part / whole) * 100)}%` : '0%';
}

/** Count items by a key, largest first. */
export function tally<T>(items: T[], key: (item: T) => string): Array<{ key: string; count: number }> {
  const m = new Map<string, number>();
  for (const it of items) m.set(key(it), (m.get(key(it)) ?? 0) + 1);
  return [...m.entries()].map(([k, count]) => ({ key: k, count })).sort((a, b) => b.count - a.count);
}
