import type { ReactNode } from 'react';
import type { Locale } from '@/i18n/shared';
import { ChartFrame } from './ChartFrame';
import { formatChartValue, type ChartValueFormat } from './format';
import { TableScroll } from '../DataTable';

export interface HeatMapProps {
  title: ReactNode;
  description?: ReactNode;
  /** Row labels (e.g. teams). */
  rows: string[];
  /** Column labels (e.g. claim stages). */
  columns: string[];
  /** values[row][column]. */
  values: number[][];
  /** Corner header naming the row dimension. */
  rowHeader?: string;
  /** Unit after the value in tooltips: "breaches", "items over SLA". */
  unit?: string;
  format?: ChartValueFormat;
  /** Scale maximum (defaults to the largest value). */
  max?: number;
  locale?: Locale;
  /** Legend caption, e.g. "Breaches this week". */
  legendLabel?: string;
  headingLevel?: 2 | 3 | 4;
  className?: string;
}

const BINS = 5;

function binOf(value: number, max: number): number {
  if (value <= 0 || max <= 0) return 0;
  return Math.max(1, Math.min(BINS, Math.ceil((value / max) * BINS)));
}

/**
 * SLA heat map: a real table whose cells are shaded on one sequential hue (more = darker) with the value printed
 * in each cell, so it reads without colour and is its own table view.
 */
export function HeatMap({ title, description, rows, columns, values, rowHeader = '', unit, format = 'number', max, locale = 'en', legendLabel, headingLevel, className }: HeatMapProps) {
  const top = max ?? Math.max(0, ...values.flat());
  const fmt = (v: number) => formatChartValue(v, format, locale);
  // Integer ranges per bin: bin b holds (b-1)/5·max < v ≤ b/5·max.
  const legendSteps = Array.from({ length: BINS + 1 }, (_, b) => {
    if (b === 0) return { b, text: fmt(0), empty: false };
    const lo = Math.floor((top * (b - 1)) / BINS) + 1;
    const hi = Math.floor((top * b) / BINS);
    return { b, text: lo === hi ? fmt(hi) : `${fmt(lo)}–${fmt(hi)}`, empty: lo > hi };
  }).filter((s) => !s.empty);
  return (
    <ChartFrame
      title={title}
      description={description}
      headingLevel={headingLevel}
      className={className}
      legend={
        <div className="ui-heat-legend">
          {legendLabel ? <span className="ui-heat-legend__label">{legendLabel}</span> : null}
          <ul>
            {legendSteps.map((s) => (
              <li key={s.b}>
                <span className="ui-heat-legend__swatch" style={{ background: `var(--viz-seq-${s.b})` }} aria-hidden="true" />
                {s.text}
              </li>
            ))}
          </ul>
        </div>
      }
    >
      <TableScroll label={typeof title === 'string' ? title : 'Heat map'}>
        <table className="ui-heat">
          <thead>
            <tr>
              <th scope="col" className="ui-heat__corner">{rowHeader}</th>
              {columns.map((c) => (
                <th key={c} scope="col">{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, ri) => (
              <tr key={r}>
                <th scope="row">{r}</th>
                {columns.map((c, ci) => {
                  const v = values[ri]?.[ci] ?? 0;
                  const b = binOf(v, top);
                  return (
                    <td
                      key={c}
                      className="ui-heat__cell"
                      style={{ background: `var(--viz-seq-${b})`, color: `var(--viz-seq-ink-${b})` }}
                      data-tip-value={unit ? `${fmt(v)} ${unit}` : fmt(v)}
                      data-tip-label={`${r} · ${c}`}
                    >
                      {fmt(v)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
    </ChartFrame>
  );
}
