import type { CSSProperties } from 'react';
import { cx } from './cx';

export interface SkeletonProps {
  /** CSS width, such as '60%' or '7.5rem'. Numeric values use the 16-unit rem scale. */
  width?: string | number;
  /** CSS height. Numeric values use the 16-unit rem scale. Defaults to one line of text. */
  height?: string | number;
  /** Render n text lines (the last one shorter). */
  lines?: number;
  shape?: 'text' | 'rect' | 'circle' | 'pill';
  className?: string;
}

function relativeLength(value: string | number | undefined) {
  return typeof value === 'number' ? `${value / 16}rem` : value;
}

/** Placeholder block. Wrap groups in an element with aria-busy and a visually hidden "Loading…" (see SkeletonCard). */
export function Skeleton({ width, height, lines, shape = 'text', className }: SkeletonProps) {
  if (lines && lines > 1) {
    return (
      <span className={cx('ui-skeleton-lines', className)} aria-hidden="true">
        {Array.from({ length: lines }, (_, i) => (
          <span key={i} className="ui-skeleton ui-skeleton--text" style={{ width: i === lines - 1 ? '62%' : '100%' }} />
        ))}
      </span>
    );
  }
  const style: CSSProperties = { width: relativeLength(width), height: relativeLength(height) };
  return <span className={cx('ui-skeleton', `ui-skeleton--${shape}`, className)} style={style} aria-hidden="true" />;
}

export interface SkeletonGroupProps {
  /** Announced to screen readers. */
  label?: string;
  className?: string;
}

/** Card-shaped loading placeholder (title, two lines, an action row). Reserves space so nothing shifts. */
export function SkeletonCard({ label = 'Loading…', className }: SkeletonGroupProps) {
  return (
    <div className={cx('ui-card', 'ui-skeleton-card', className)} aria-busy="true">
      <span className="visually-hidden" role="status">{label}</span>
      <Skeleton width="45%" height={20} />
      <Skeleton lines={2} />
      <span className="ui-skeleton-card__row">
        <Skeleton shape="pill" width={96} height={28} />
        <Skeleton shape="pill" width={72} height={28} />
      </span>
    </div>
  );
}

export interface SkeletonTableProps extends SkeletonGroupProps {
  rows?: number;
  columns?: number;
}

/** Table-shaped loading placeholder with fixed row heights (--row-height). */
export function SkeletonTable({ rows = 5, columns = 4, label = 'Loading…', className }: SkeletonTableProps) {
  return (
    <div className={cx('ui-skeleton-table', className)} aria-busy="true">
      <span className="visually-hidden" role="status">{label}</span>
      <div className="ui-skeleton-table__head" aria-hidden="true">
        {Array.from({ length: columns }, (_, c) => (
          <Skeleton key={c} width={c === 0 ? '70%' : '50%'} height={12} />
        ))}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="ui-skeleton-table__row" aria-hidden="true">
          {Array.from({ length: columns }, (_, c) => (
            <Skeleton key={c} width={c === 0 ? '80%' : `${40 + ((r * 7 + c * 13) % 40)}%`} />
          ))}
        </div>
      ))}
    </div>
  );
}
