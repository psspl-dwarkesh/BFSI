import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import { cx } from './cx';

export interface EmptyStateProps {
  title: ReactNode;
  /** Explain the happy path: what normally appears here and how it gets here. */
  body?: ReactNode;
  icon?: IconName;
  /** Ordered steps of the happy path, e.g. ["Start a claim", "Upload bills once", "Track the promise clock"]. */
  steps?: ReactNode[];
  /** One primary next step (ButtonLink). */
  action?: ReactNode;
  /** Smaller padding for use inside cards and tables. */
  compact?: boolean;
  headingLevel?: 2 | 3 | 4;
  className?: string;
}

export function EmptyState({ title, body, icon = 'inbox', steps, action, compact, headingLevel = 3, className }: EmptyStateProps) {
  const H = `h${headingLevel}` as 'h2' | 'h3' | 'h4';
  return (
    <div className={cx('ui-empty', compact && 'ui-empty--compact', className)}>
      <span className="ui-empty__icon" aria-hidden="true"><Icon name={icon} size={compact ? 22 : 28} /></span>
      <H className="ui-empty__title">{title}</H>
      {body ? <p className="ui-empty__body">{body}</p> : null}
      {steps && steps.length > 0 ? (
        <ol className="ui-empty__steps">
          {steps.map((s, i) => (
            <li key={i}>
              <span className="ui-empty__step-n" aria-hidden="true">{i + 1}</span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
      ) : null}
      {action ? <div className="ui-empty__action">{action}</div> : null}
    </div>
  );
}
