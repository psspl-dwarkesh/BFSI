import { useId, type ReactNode } from 'react';
import { formatInteger, type Locale } from '@/i18n/shared';
import { cx } from './cx';

export type MeterTone = 'accent' | 'good' | 'warning' | 'critical' | 'info';

export interface MeterBand {
  /** Inclusive upper bound of the band (0–100). */
  upTo: number;
  label: string;
  tone?: MeterTone;
}

export interface MeterProps {
  /** 0–100. */
  value: number;
  label: ReactNode;
  /** Bands from low to high. The value's band names it ("72 · High") and sets the fill. */
  bands?: MeterBand[];
  /** Force a tone regardless of band. */
  tone?: MeterTone;
  /** Extra line under the bar, e.g. the top reasons. */
  hint?: ReactNode;
  locale?: Locale;
  className?: string;
}

const DEFAULT_BANDS: MeterBand[] = [
  { upTo: 39, label: 'Low' },
  { upTo: 69, label: 'Medium' },
  { upTo: 100, label: 'High' },
];

/** Score bar 0–100 with a band label (fraud score, renewal propensity, confidence). */
export function Meter({ value, label, bands = DEFAULT_BANDS, tone, hint, locale = 'en', className }: MeterProps) {
  const id = useId();
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const band = bands.find((b) => v <= b.upTo) ?? bands[bands.length - 1];
  const fillTone = tone ?? band?.tone ?? 'accent';
  const valueText = band ? `${formatInteger(v, locale)} · ${band.label}` : formatInteger(v, locale);
  return (
    <div className={cx('ui-meter', `ui-meter--${fillTone}`, className)}>
      <div className="ui-meter__head">
        <span id={`${id}-label`} className="ui-meter__label">{label}</span>
        <span className="ui-meter__value">
          <strong>{formatInteger(v, locale)}</strong>
          {band ? <span className="ui-meter__band">{band.label}</span> : null}
        </span>
      </div>
      <div
        className="ui-meter__track"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={v}
        aria-valuetext={valueText}
        aria-labelledby={`${id}-label`}
      >
        <span className="ui-meter__fill" style={{ width: `${v}%` }} />
      </div>
      {hint ? <p className="ui-meter__hint">{hint}</p> : null}
    </div>
  );
}
