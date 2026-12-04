import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import { cx } from './cx';

export interface BadgeProps {
  children: ReactNode;
  /**
   * Non-state labels only (counts, "Sample", "Beta", line of business). For state use StatusChip.
   * neutral: grey · accent: the surface accent · brand: navy · outline: bordered · sample: dashed "sample data" marker.
   */
  tone?: 'neutral' | 'accent' | 'brand' | 'outline' | 'sample';
  icon?: IconName;
  title?: string;
  className?: string;
}

export function Badge({ children, tone = 'neutral', icon, title, className }: BadgeProps) {
  return (
    <span className={cx('ui-badge', `ui-badge--${tone}`, className)} title={title}>
      {icon ? <Icon name={icon} size={14} /> : null}
      {children}
    </span>
  );
}

/** Count bubble for nav items and tabs ("3 new"). Pass an accessible label when the number alone is ambiguous. */
export function CountBadge({ count, label }: { count: number; label?: string }) {
  return (
    <span className="ui-count" aria-label={label}>
      {count > 99 ? '99+' : count}
    </span>
  );
}
