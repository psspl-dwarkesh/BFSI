import type { ReactNode } from 'react';
import { formatInteger, getDictionary, interpolate, type Locale } from '@/i18n/shared';
import { Icon } from './Icon';
import { cx } from './cx';

export interface ProgressStep {
  label: ReactNode;
  description?: ReactNode;
}

export interface ProgressStepsProps {
  steps: ProgressStep[];
  /** 0-based index of the current step. Steps before it are complete. */
  current: number;
  locale?: Locale;
  /** Accessible name, e.g. "Claim steps". */
  label?: string;
  className?: string;
}

/** Wizard step indicator. On phones it collapses to "Step 2 of 5 — Photos". */
export function ProgressSteps({ steps, current, locale = 'en', label, className }: ProgressStepsProps) {
  const dict = getDictionary(locale).progress;
  const n = (v: number) => formatInteger(v, locale);
  return (
    <div className={cx('ui-steps', className)}>
      <p className="ui-steps__summary" aria-hidden="true">
        {interpolate(dict.step, { n: n(Math.min(current + 1, steps.length)), total: n(steps.length) })}
        {steps[current] ? <> — <strong>{steps[current].label}</strong></> : null}
      </p>
      <ol className="ui-steps__list" aria-label={label}>
        {steps.map((step, i) => {
          const state = i < current ? 'complete' : i === current ? 'current' : 'upcoming';
          return (
            <li key={i} className={`ui-steps__item ui-steps__item--${state}`} aria-current={state === 'current' ? 'step' : undefined}>
              <span className="ui-steps__marker" aria-hidden="true">
                {state === 'complete' ? <Icon name="check" size={14} strokeWidth={2.5} /> : n(i + 1)}
              </span>
              <span className="ui-steps__text">
                <span className="ui-steps__label">{step.label}</span>
                {step.description ? <span className="ui-steps__desc">{step.description}</span> : null}
                <span className="visually-hidden">{` (${state === 'complete' ? dict.complete : state === 'current' ? dict.current : dict.upcoming})`}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
