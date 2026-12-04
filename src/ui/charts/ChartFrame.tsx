'use client';

import { useRef, useState, type FocusEvent, type PointerEvent, type ReactNode } from 'react';
import { cx } from '../cx';

export interface ChartFrameProps {
  title: ReactNode;
  description?: ReactNode;
  /** The plot. Marks that should show a tooltip carry data-tip-value and data-tip-label attributes. */
  children: ReactNode;
  /** Legend rendered under the plot (required for 2+ series). */
  legend?: ReactNode;
  /** Table twin of the chart, inside a "View as table" disclosure. */
  table?: ReactNode;
  tableLabel?: string;
  headingLevel?: 2 | 3 | 4;
  className?: string;
}

interface Tip {
  value: string;
  label: string;
  x: number;
  y: number;
}

/**
 * Figure wrapper for every chart: title + description, a hover/focus tooltip layer (values lead, labels follow),
 * a legend slot and a table view. Tooltips enhance and never gate: every value is also in labels or the table.
 */
export function ChartFrame({ title, description, children, legend, table, tableLabel = 'View as table', headingLevel = 3, className }: ChartFrameProps) {
  const plot = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<Tip | null>(null);
  const H = `h${headingLevel}` as 'h2' | 'h3' | 'h4';

  function show(target: EventTarget | null, point?: { clientX: number; clientY: number }) {
    const el = target instanceof Element ? target.closest<HTMLElement | SVGElement>('[data-tip-value]') : null;
    const box = plot.current?.getBoundingClientRect();
    if (!el || !box) {
      setTip(null);
      return;
    }
    let x: number;
    let y: number;
    if (point) {
      x = point.clientX - box.left;
      y = point.clientY - box.top;
    } else {
      const r = el.getBoundingClientRect();
      x = r.left + r.width / 2 - box.left;
      y = r.top - box.top;
    }
    x = Math.max(72, Math.min(box.width - 72, x));
    setTip({ value: el.getAttribute('data-tip-value') ?? '', label: el.getAttribute('data-tip-label') ?? '', x, y });
  }

  return (
    <figure className={cx('ui-chart', className)}>
      <figcaption className="ui-chart__head">
        <H className="ui-chart__title">{title}</H>
        {description ? <span className="ui-chart__desc">{description}</span> : null}
      </figcaption>
      <div
        ref={plot}
        className="ui-chart__plot"
        onPointerMove={(e: PointerEvent<HTMLDivElement>) => show(e.target, e)}
        onPointerLeave={() => setTip(null)}
        onFocus={(e: FocusEvent<HTMLDivElement>) => show(e.target)}
        onBlur={() => setTip(null)}
      >
        {children}
        {tip ? (
          <div className="ui-chart__tip" style={{ left: tip.x, top: tip.y }} aria-hidden="true">
            <strong>{tip.value}</strong>
            {tip.label ? <span>{tip.label}</span> : null}
          </div>
        ) : null}
      </div>
      {legend ? <div className="ui-chart__legend">{legend}</div> : null}
      {table ? (
        <details className="ui-disclosure ui-chart__table">
          <summary>
            <svg className="ui-icon ui-disclosure__chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m9 6 6 6-6 6" />
            </svg>
            {tableLabel}
          </summary>
          <div className="ui-disclosure__body">{table}</div>
        </details>
      ) : null}
    </figure>
  );
}
