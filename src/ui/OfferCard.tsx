import type { ReactNode } from 'react';
import { getDictionary, type Locale } from '@/i18n/shared';
import { Icon, type IconName } from './Icon';
import { cx } from './cx';

export interface OfferCardProps {
  title: ReactNode;
  /** The headline value: an <Amount>, "5% off", "Free roadside cover". */
  value?: ReactNode;
  description?: ReactNode;
  /** Guardrail shown to staff and customers: "Within the retention budget; one offer per policy year". */
  guardrail?: ReactNode;
  /** Explanation behind the expandable "Why am I seeing this?". */
  why: ReactNode;
  actions?: ReactNode;
  icon?: IconName;
  locale?: Locale;
  className?: string;
}

/** An offer with its reason and guardrail visible — no dark patterns (§8, §14). */
export function OfferCard({ title, value, description, guardrail, why, actions, icon = 'sparkle', locale = 'en', className }: OfferCardProps) {
  const dict = getDictionary(locale).offer;
  return (
    <article className={cx('ui-offer', className)}>
      <div className="ui-offer__head">
        <span className="ui-offer__icon" aria-hidden="true"><Icon name={icon} size={20} /></span>
        <div className="min-w-0">
          <h3 className="ui-offer__title">{title}</h3>
          {value ? <p className="ui-offer__value">{value}</p> : null}
        </div>
      </div>
      {description ? <div className="ui-offer__desc">{description}</div> : null}
      {guardrail ? (
        <p className="ui-offer__guardrail">
          <Icon name="shield" size={16} />
          <span>{guardrail}</span>
        </p>
      ) : null}
      <details className="ui-disclosure">
        <summary>
          <Icon name="chevron-right" size={16} className="ui-disclosure__chevron" />
          {dict.why}
        </summary>
        <div className="ui-disclosure__body">{why}</div>
      </details>
      {actions ? <div className="ui-offer__actions">{actions}</div> : null}
    </article>
  );
}
