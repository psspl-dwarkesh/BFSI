import type { ReactNode } from 'react';
import type { Locale } from '@/i18n/shared';
import { ChartFrame } from './ChartFrame';
import { formatChartValue, percentText, type ChartValueFormat } from './format';

export interface DonutSegment {
  label: string;
  value: number;
}

export interface DonutProps {
  title: ReactNode;
  description?: ReactNode;
  /** At most 6 parts, in a stable order (colour follows the entity, never its rank). Fold the tail into "Other". */
  segments: DonutSegment[];
  format?: Exclude<ChartValueFormat, 'percent'>;
  locale?: Locale;
  /** Centre text, e.g. "Open claims". The total is printed above it. */
  centerLabel?: string;
  labels?: { part?: string; value?: string; share?: string };
  headingLevel?: 2 | 3 | 4;
  className?: string;
}

const SIZE = 160;
const R = 62;
const STROKE = 20;
const C = 2 * Math.PI * R;
const GAP = 2;

/**
 * Part-to-whole at a glance (≤ 6 parts). Categorical slots in fixed order with a 2px surface gap; the legend lists
 * every part with its value and share, so identity never depends on colour. To compare close parts, use BarChart.
 */
export function Donut({ title, description, segments, format = 'number', locale = 'en', centerLabel, labels, headingLevel, className }: DonutProps) {
  const parts = segments.slice(0, 6);
  const total = parts.reduce((s, p) => s + Math.max(0, p.value), 0);
  const l = { part: 'Part', value: 'Value', share: 'Share', ...labels };
  const lengths = parts.map((p) => (total > 0 ? (Math.max(0, p.value) / total) * C : 0));
  const arcs = parts.map((p, i) => ({
    ...p,
    i,
    len: lengths[i],
    start: lengths.slice(0, i).reduce((s, v) => s + v, 0),
  }));
  return (
    <ChartFrame
      title={title}
      description={description}
      headingLevel={headingLevel}
      className={className}
      legend={
        <ul className="ui-legend">
          {parts.map((p, i) => (
            <li key={p.label}>
              <span className="ui-legend__swatch" style={{ background: `var(--viz-${i + 1})` }} aria-hidden="true" />
              <span className="ui-legend__label">{p.label}</span>
              <span className="ui-legend__value">{formatChartValue(p.value, format, locale)}</span>
              <span className="ui-legend__share">{percentText(p.value, total, locale)}</span>
            </li>
          ))}
        </ul>
      }
      table={
        <table className="ui-table ui-table--dense">
          <thead>
            <tr>
              <th scope="col">{l.part}</th>
              <th scope="col" className="ui-align-end">{l.value}</th>
              <th scope="col" className="ui-align-end">{l.share}</th>
            </tr>
          </thead>
          <tbody>
            {parts.map((p) => (
              <tr key={p.label}>
                <th scope="row">{p.label}</th>
                <td className="ui-align-end">{formatChartValue(p.value, format, locale)}</td>
                <td className="ui-align-end">{percentText(p.value, total, locale)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    >
      <div className="ui-donut">
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} width={SIZE} height={SIZE} role="img" aria-label={`${typeof title === 'string' ? title : ''} ${parts.map((p) => `${p.label} ${percentText(p.value, total, locale)}`).join(', ')}`.trim()}>
          <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" strokeWidth={STROKE} className="ui-donut__track" />
          {arcs.map((a) =>
            a.len > 0 ? (
              <circle
                key={a.label}
                cx={SIZE / 2}
                cy={SIZE / 2}
                r={R}
                fill="none"
                strokeWidth={STROKE}
                strokeDasharray={`${Math.max(0, a.len - (arcs.length > 1 ? GAP : 0))} ${C}`}
                strokeDashoffset={-a.start}
                transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
                style={{ stroke: `var(--viz-${a.i + 1})` }}
                className="ui-donut__arc"
                data-tip-value={`${formatChartValue(a.value, format, locale)} · ${percentText(a.value, total, locale)}`}
                data-tip-label={a.label}
              />
            ) : null,
          )}
        </svg>
        <div className="ui-donut__center" aria-hidden="true">
          <strong>{formatChartValue(total, format, locale)}</strong>
          {centerLabel ? <span>{centerLabel}</span> : null}
        </div>
      </div>
    </ChartFrame>
  );
}
