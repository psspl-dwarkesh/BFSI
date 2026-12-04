import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon } from './Icon';

export interface BreadcrumbItem {
  label: ReactNode;
  /** Omit on the current page (last item). */
  href?: string;
}

export interface BreadcrumbsProps {
  items: BreadcrumbItem[];
  /** Accessible name for the nav landmark. */
  label?: string;
}

export function Breadcrumbs({ items, label = 'Breadcrumb' }: BreadcrumbsProps) {
  if (items.length === 0) return null;
  return (
    <nav aria-label={label} className="ui-breadcrumbs">
      <ol>
        {items.map((item, i) => {
          const last = i === items.length - 1;
          return (
            <li key={i}>
              {item.href && !last ? (
                <Link href={item.href}>{item.label}</Link>
              ) : (
                <span aria-current={last ? 'page' : undefined}>{item.label}</span>
              )}
              {!last ? <Icon name="chevron-right" size={14} className="ui-breadcrumbs__sep" /> : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
