import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import { Sparkline } from './charts/Sparkline';
import type { StatusTone } from './StatusChip';
import { cx } from './cx';

export interface StatDelta {
  /** Signed text, e.g. "+12%" or "−3". */
  value: string;
  direction: 'up' | 'down' | 'flat';
  /** Whether this direction is good news (sets the colour; the arrow and words carry meaning too). */
  good?: boolean;
  /** Named comparison period: "vs last week". */
  label?: string;
}

export interface StatTileProps {
  /** Sentence case, no trailing colon: "Claims about to breach". */
  label: string;
  /** The number (proportional figures). Pass an <Amount> for money. */
  value: ReactNode;
  delta?: StatDelta;
  hint?: ReactNode;
  /** State marker (e.g. critical when something has breached). Leave unset for neutral numbers. */
  tone?: StatusTone;
  icon?: IconName;
  /** 12-point trend, oldest first. */
  trend?: number[];
  trendLabel?: string;
  /** Makes the whole tile a link to the worklist behind the number. */
  href?: string;
  className?: string;
}

/** One headline number with optional delta and trend (role dashboards: "what is about to breach, how am I doing"). */
export function StatTile({ label, value, delta, hint, tone, icon, trend, trendLabel, href, className }: StatTileProps) {
  const body = (
    <>
      <div className="ui-stat__head">
        {icon ? <Icon name={icon} size={18} className="ui-stat__icon" /> : null}
        <span className="ui-stat__label">{label}</span>
        {tone && tone !== 'neutral' ? <span className={cx('ui-stat__tone', `ui-stat__tone--${tone}`)} aria-hidden="true" /> : null}
      </div>
      <div className="ui-stat__value-row">
        <span className="ui-stat__value">{value}</span>
        {trend && trend.length > 1 ? <Sparkline data={trend} label={trendLabel ?? `${label} trend`} width={96} height={28} /> : null}
      </div>
      {delta ? (
        <p className={cx('ui-stat__delta', delta.direction === 'flat' ? 'ui-stat__delta--flat' : delta.good ? 'ui-stat__delta--good' : 'ui-stat__delta--bad')}>
          <Icon name={delta.direction === 'up' ? 'trend-up' : delta.direction === 'down' ? 'trend-down' : 'minus'} size={16} />
          <span>{delta.value}</span>
          {delta.label ? <span className="ui-stat__delta-label">{delta.label}</span> : null}
        </p>
      ) : null}
      {hint ? <p className="ui-stat__hint">{hint}</p> : null}
    </>
  );
  const cls = cx('ui-stat', tone && `ui-stat--${tone}`, href && 'ui-stat--link', className);
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
