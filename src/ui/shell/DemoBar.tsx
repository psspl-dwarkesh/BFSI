import type { ReactNode } from 'react';
import { formatDuration, getDictionary, type Locale } from '@/i18n/shared';
import { Icon } from '../Icon';

export interface DemoBarProps {
  locale?: Locale;
  /** Persona switcher (demo only). */
  personaSlot?: ReactNode;
  /** Demo time-travel offset in ms; shown as "Demo clock +2h 0m". 0 / undefined shows "real time". */
  clockOffsetMs?: number;
  /** Extra controls (e.g. a reset-demo button). */
  children?: ReactNode;
}

/** Thin strip with the clock offset and a user switcher (the portals now put these in the top bar). */
export function DemoBar({ locale = 'en', personaSlot, clockOffsetMs, children }: DemoBarProps) {
  const s = getDictionary(locale).shell;
  const offset =
    clockOffsetMs && clockOffsetMs !== 0
      ? `${clockOffsetMs > 0 ? '+' : '−'}${formatDuration(clockOffsetMs, locale)}`
      : s.clockLive;
  return (
    <div className="ui-demobar" role="region" aria-label={s.demoEnvironment}>
      <div className="ui-demobar__controls">
        <span className="ui-demobar__clock">
          <Icon name="clock" size={14} />
          <span>
            {s.demoClock}: {offset}
          </span>
        </span>
        {personaSlot}
        {children}
      </div>
    </div>
  );
}
