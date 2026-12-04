import type { ReactNode } from 'react';
import { cx } from './cx';

export interface KeyValueItem {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
}

export interface KeyValueListProps {
  items: KeyValueItem[];
  /** 1 = label beside value (default), 2/3 = grid of stacked pairs on wide screens. */
  columns?: 1 | 2 | 3;
  dense?: boolean;
  className?: string;
}

/** Description list for record facts: policy number, sum insured, insured members. */
export function KeyValueList({ items, columns = 1, dense, className }: KeyValueListProps) {
  return (
    <dl className={cx('ui-kv', `ui-kv--cols-${columns}`, dense && 'ui-kv--dense', className)}>
      {items.map((item, i) => (
        <div key={i} className="ui-kv__pair">
          <dt>{item.label}</dt>
          <dd>
            {item.value}
            {item.hint ? <span className="ui-kv__hint">{item.hint}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Alias matching the spec name. */
export const KeyValue = KeyValueList;
