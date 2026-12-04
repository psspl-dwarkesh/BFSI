import { useId, type ReactNode } from 'react';
import { cx } from './cx';

export interface TableScrollProps {
  children: ReactNode;
  /** Id of the caption (or heading) that names the scroll region. */
  labelledBy?: string;
  label?: string;
  className?: string;
}

/** Horizontal scroll container for wide tables: keyboard-scrollable region, never clips content. */
export function TableScroll({ children, labelledBy, label, className }: TableScrollProps) {
  return (
    <div
      className={cx('ui-table-wrap', className)}
      role="region"
      tabIndex={0}
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : label}
    >
      {children}
    </div>
  );
}

export interface DataTableColumn<Row> {
  key: string;
  header: ReactNode;
  /** Numbers and money align end. */
  align?: 'start' | 'end' | 'center';
  /** Cell renderer; defaults to row[key]. */
  render?: (row: Row, index: number) => ReactNode;
  /** Header cell becomes the row header (th scope=row) — use on the identifying column. */
  rowHeader?: boolean;
  /** Hide the column on narrow screens (still in the DOM for print). */
  hideBelow?: 'sm' | 'md';
  width?: string;
}

export interface DataTableProps<Row> {
  columns: Array<DataTableColumn<Row>>;
  rows: Row[];
  /** Stable key per row. */
  rowKey: (row: Row, index: number) => string;
  /** Required: what the table is. Use captionHidden to keep it for screen readers only. */
  caption: ReactNode;
  captionHidden?: boolean;
  /** Compact rows (ops/admin density is already compact through --row-height). */
  dense?: boolean;
  /** Rendered in place of the body when rows is empty (e.g. <EmptyState/>). */
  empty?: ReactNode;
  /** Optional tfoot row content (cells). */
  footer?: ReactNode;
  stickyHeader?: boolean;
  id?: string;
  className?: string;
}

/** Accessible data table: caption, column headers, optional row headers, scroll region, empty state. */
export function DataTable<Row>({
  columns,
  rows,
  rowKey,
  caption,
  captionHidden,
  dense,
  empty,
  footer,
  stickyHeader,
  id,
  className,
}: DataTableProps<Row>) {
  const autoId = useId();
  const tableId = id ?? `t${autoId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const captionId = `${tableId}-caption`;
  if (rows.length === 0 && empty) {
    return (
      <div className="ui-table-empty">
        <p className={captionHidden ? 'visually-hidden' : 'ui-table__caption-text'} id={captionId}>{caption}</p>
        {empty}
      </div>
    );
  }
  return (
    <TableScroll labelledBy={captionId} className={className}>
      <table id={tableId} className={cx('ui-table', dense && 'ui-table--dense', stickyHeader && 'ui-table--sticky')}>
        <caption id={captionId} className={captionHidden ? 'visually-hidden' : 'ui-table__caption'}>{caption}</caption>
        <thead>
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                style={col.width ? { width: col.width } : undefined}
                className={cx(col.align && `ui-align-${col.align}`, col.hideBelow && `ui-hide-below-${col.hideBelow}`)}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={rowKey(row, i)}>
              {columns.map((col) => {
                const content = col.render ? col.render(row, i) : ((row as Record<string, unknown>)[col.key] as ReactNode);
                const cls = cx(col.align && `ui-align-${col.align}`, col.hideBelow && `ui-hide-below-${col.hideBelow}`);
                return col.rowHeader ? (
                  <th key={col.key} scope="row" className={cls}>{content}</th>
                ) : (
                  <td key={col.key} className={cls}>{content}</td>
                );
              })}
            </tr>
          ))}
        </tbody>
        {footer ? <tfoot>{footer}</tfoot> : null}
      </table>
    </TableScroll>
  );
}
