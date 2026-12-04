import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import { cx } from './cx';

export type AlertTone = 'info' | 'warning' | 'critical' | 'success';

const ICONS: Record<AlertTone, IconName> = {
  info: 'info',
  warning: 'alert-circle',
  critical: 'alert',
  success: 'check-circle',
};

export interface AlertProps {
  /** critical only for failures and breaches. */
  tone?: AlertTone;
  title?: ReactNode;
  children?: ReactNode;
  /** Buttons or links shown after the message. */
  actions?: ReactNode;
  icon?: IconName | false;
  /**
   * ARIA role. 'status' (polite) for messages that appear after an action, 'alert' (assertive) for urgent
   * errors that appear dynamically, 'none' (default) for content that is on the page from the start.
   */
  role?: 'status' | 'alert' | 'none';
  /** Full-width, square-edged strip for the top of a page or shell. */
  banner?: boolean;
  compact?: boolean;
  className?: string;
  id?: string;
}

export function Alert({ tone = 'info', title, children, actions, icon, role = 'none', banner, compact, className, id }: AlertProps) {
  const iconName = icon === false ? null : (icon ?? ICONS[tone]);
  return (
    <div
      id={id}
      role={role === 'none' ? undefined : role}
      className={cx('ui-alert', `ui-alert--${tone}`, banner && 'ui-alert--banner', compact && 'ui-alert--compact', className)}
    >
      {iconName ? <Icon name={iconName} size={20} className="ui-alert__icon" /> : null}
      <div className="ui-alert__content">
        {title ? <p className="ui-alert__title">{title}</p> : null}
        {children ? <div className="ui-alert__body">{children}</div> : null}
      </div>
      {actions ? <div className="ui-alert__actions">{actions}</div> : null}
    </div>
  );
}

/** Full-width banner variant of Alert. */
export function Banner(props: Omit<AlertProps, 'banner'>) {
  return <Alert {...props} banner />;
}
