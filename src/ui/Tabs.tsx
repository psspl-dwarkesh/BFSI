import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import { cx } from './cx';

export interface TabItem {
  href: string;
  label: ReactNode;
  /** Optional key to match `current` (defaults to href). */
  id?: string;
  count?: number;
  icon?: IconName;
}

export interface TabsProps {
  items: TabItem[];
  /** The active item's id or href. */
  current: string;
  /** Accessible name of the tab nav, e.g. "Claim sections". */
  label: string;
  className?: string;
}

/**
 * Link-based section tabs (each tab is a URL, so back/forward and deep links work).
 * The active tab carries aria-current="page". Scrolls horizontally on narrow screens.
 */
export function Tabs({ items, current, label, className }: TabsProps) {
  return (
    <nav aria-label={label} className={cx('ui-tabs', className)}>
      <ul>
        {items.map((item) => {
          const active = (item.id ?? item.href) === current || item.href === current;
          return (
            <li key={item.id ?? item.href}>
              <Link href={item.href} aria-current={active ? 'page' : undefined} className="ui-tabs__link" scroll={false}>
                {item.icon ? <Icon name={item.icon} size={16} /> : null}
                <span>{item.label}</span>
                {item.count !== undefined ? <span className="ui-tabs__count">{item.count}</span> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
