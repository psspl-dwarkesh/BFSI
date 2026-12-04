import type { ReactNode } from 'react';
import type { Locale } from '@/i18n/shared';
import { ChartFrame } from './ChartFrame';
import { formatChartValue, type ChartValueFormat } from './format';
import { cx } from '../cx';

export interface BarChartDatum {
  label: string;
  value: number;
  /** Pre-formatted value text (overrides `format`). */
  display?: string;
}

export interface BarChartProps {
  title: ReactNode;
  description?: ReactNode;
  data: BarChartDatum[];
  format?: ChartValueFormat;
  locale?: Locale;
  /** Emphasis: this label in the data colour, the rest in the de-emphasis grey. */
  highlight?: string;
  /** Scale maximum (defaults to the largest value). */
  max?: number;
  /** Table column headers. */
  categoryLabel?: string;
  valueLabel?: string;
  headingLevel?: 2 | 3 | 4;
  className?: string;
}

/**
 * Ranked horizontal bars (one series, one hue). Bars are at most 16px thick, rounded at the data end and square
 * at the baseline, with the value at the tip. Hover/focus shows a tooltip; the table view carries every value.
 */
export function BarChart({ title, description, data, format = 'number', locale = 'en', highlight, max, categoryLabel = 'Category', valueLabel = 'Value', headingLevel, className }: BarChartProps) {
  const top = max ?? Math.max(0, ...data.map((d) => d.value));
  const text = (d: BarChartDatum) => d.display ?? formatChartValue(d.value, format, locale);
  return (
    <ChartFrame
      title={title}
      description={description}
      headingLevel={headingLevel}
      className={className}
      table={
        <table className="ui-table ui-table--dense">
          <thead>
            <tr>
              <th scope="col">{categoryLabel}</th>
              <th scope="col" className="ui-align-end">{valueLabel}</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.label}>
                <th scope="row">{d.label}</th>
                <td className="ui-align-end">{text(d)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    >
      <ul className="ui-bars">
        {data.map((d) => {
          const pct = top > 0 ? Math.max(0, Math.min(100, (d.value / top) * 100)) : 0;
          const muted = highlight !== undefined && highlight !== d.label;
          return (
            <li
              key={d.label}
              className={cx('ui-bars__row', muted && 'ui-bars__row--muted')}
              data-tip-value={text(d)}
              data-tip-label={d.label}
            >
              <span className="ui-bars__label">{d.label}</span>
              <span className="ui-bars__track" aria-hidden="true">
                {pct > 0 ? (
                  <svg width="100%" height="16" className="ui-bars__svg" focusable="false">
                    <rect x="0" y="0" width={`${pct}%`} height="16" rx="4" className="ui-bars__bar" />
                    <rect x="0" y="0" width={pct >= 2 ? 4 : 0} height="16" className="ui-bars__bar" />
                  </svg>
                ) : null}
              </span>
              <span className="ui-bars__value">
                <span className="visually-hidden">: </span>
                {text(d)}
              </span>
            </li>
          );
        })}
      </ul>
    </ChartFrame>
  );
}
