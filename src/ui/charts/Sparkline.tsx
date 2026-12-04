import { cx } from '../cx';

export interface SparklineProps {
  /** Values in time order, oldest first (12 points works well). */
  data: number[];
  /** Accessible summary, e.g. "Claims closed per week, last 12 weeks: rising from 41 to 58". */
  label: string;
  width?: number;
  height?: number;
  className?: string;
}

/** Trend line in the de-emphasis ink with the current period as an accent end dot. 2px line, 8px dot. */
export function Sparkline({ data, label, width = 120, height = 32, className }: SparklineProps) {
  if (data.length < 2) return null;
  const pad = 5;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const step = (width - pad * 2) / (data.length - 1);
  const pts = data.map((v, i) => [pad + i * step, pad + (1 - (v - min) / span) * (height - pad * 2)] as const);
  const d = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const [lx, ly] = pts[pts.length - 1];
  return (
    <svg
      className={cx('ui-sparkline', className)}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={label}
    >
      <title>{label}</title>
      <path d={d} className="ui-sparkline__line" fill="none" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={lx} cy={ly} r={4} className="ui-sparkline__end" strokeWidth={2} />
    </svg>
  );
}
