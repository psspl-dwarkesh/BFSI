import type { ReactNode } from 'react';
import type { Locale } from '@/i18n/shared';
import { ChartFrame } from './ChartFrame';
import { formatChartValue, percentText, type ChartValueFormat } from './format';

export interface FunnelStage {
  label: string;
  value: number;
}

export interface FunnelChartProps {
  title: ReactNode;
  description?: ReactNode;
  /** Ordered stages, widest first (e.g. Notified → Quote viewed → Paid → Renewed). */
  stages: FunnelStage[];
  format?: Exclude<ChartValueFormat, 'percent'>;
  locale?: Locale;
  /** Words for the conversion line and table headers. */
  labels?: { stage?: string; value?: string; ofPrevious?: string; ofFirst?: string };
  headingLevel?: 2 | 3 | 4;
  className?: string;
}

/**
 * Conversion funnel as left-aligned bars on one baseline (more exact than a centred funnel). Stages take the
 * ordinal ramp (validated light-to-dark), each bar labelled with its count and conversion from the previous stage.
 */
export function FunnelChart({ title, description, stages, format = 'number', locale = 'en', labels, headingLevel, className }: FunnelChartProps) {
  const first = stages[0]?.value ?? 0;
  const l = { stage: 'Stage', value: 'Count', ofPrevious: 'of previous', ofFirst: 'of first stage', ...labels };
  const step = (i: number) => {
    if (stages.length <= 1) return 5;
    return 5 - Math.round((i * 4) / (stages.length - 1));
  };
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
              <th scope="col">{l.stage}</th>
              <th scope="col" className="ui-align-end">{l.value}</th>
              <th scope="col" className="ui-align-end">{l.ofPrevious}</th>
              <th scope="col" className="ui-align-end">{l.ofFirst}</th>
            </tr>
          </thead>
          <tbody>
            {stages.map((s, i) => (
              <tr key={s.label}>
                <th scope="row">{s.label}</th>
                <td className="ui-align-end">{formatChartValue(s.value, format, locale)}</td>
                <td className="ui-align-end">{i === 0 ? '—' : percentText(s.value, stages[i - 1].value, locale)}</td>
                <td className="ui-align-end">{percentText(s.value, first, locale)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    >
      <ol className="ui-funnel">
        {stages.map((s, i) => {
          const pct = first > 0 ? Math.max(0, Math.min(100, (s.value / first) * 100)) : 0;
          const value = formatChartValue(s.value, format, locale);
          const conv = i === 0 ? null : `${percentText(s.value, stages[i - 1].value, locale)} ${l.ofPrevious}`;
          return (
            <li key={s.label} className="ui-funnel__row" data-tip-value={value} data-tip-label={conv ? `${s.label} · ${conv}` : s.label}>
              <span className="ui-funnel__label">{s.label}</span>
              <span className="ui-funnel__track" aria-hidden="true">
                {pct > 0 ? (
                  <svg width="100%" height="20" focusable="false">
                    <rect x="0" y="0" width={`${pct}%`} height="20" rx="4" style={{ fill: `var(--viz-ord-${step(i)})` }} />
                    <rect x="0" y="0" width={pct >= 2 ? 4 : 0} height="20" style={{ fill: `var(--viz-ord-${step(i)})` }} />
                  </svg>
                ) : null}
              </span>
              <span className="ui-funnel__value">
                <span className="visually-hidden">: </span>
                <strong>{value}</strong>
                {conv ? <span className="ui-funnel__conv">{conv}</span> : null}
              </span>
            </li>
          );
        })}
      </ol>
    </ChartFrame>
  );
}
