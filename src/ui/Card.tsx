import type { HTMLAttributes, ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import { cx } from './cx';

export interface CardProps extends HTMLAttributes<HTMLElement> {
  as?: 'section' | 'article' | 'div' | 'aside' | 'li';
  /** default: card surface. muted: sunken panel. accent: accent-weak fill for the one highlighted card. */
  tone?: 'default' | 'muted' | 'accent';
  /** Remove inner padding (e.g. a table that runs edge to edge). */
  flush?: boolean;
}

export function Card({ as: Tag = 'section', tone = 'default', flush, className, children, ...rest }: CardProps) {
  return (
    <Tag className={cx('ui-card', tone !== 'default' && `ui-card--${tone}`, flush && 'ui-card--flush', className)} {...rest}>
      {children}
    </Tag>
  );
}

export interface CardHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Buttons or links aligned to the end of the header. */
  actions?: ReactNode;
  /** Heading level for the title. Default 2. */
  level?: 2 | 3 | 4;
  icon?: IconName;
  id?: string;
  className?: string;
}

export function CardHeader({ title, subtitle, actions, level = 2, icon, id, className }: CardHeaderProps) {
  const H = `h${level}` as 'h2' | 'h3' | 'h4';
  return (
    <header className={cx('ui-card__header', className)}>
      <div className="ui-card__heading">
        {icon ? <span className="ui-card__icon"><Icon name={icon} size={20} /></span> : null}
        <div className="min-w-0">
          <H id={id} className="ui-card__title">{title}</H>
          {subtitle ? <p className="ui-card__subtitle">{subtitle}</p> : null}
        </div>
      </div>
      {actions ? <div className="ui-card__actions">{actions}</div> : null}
    </header>
  );
}

export function CardBody({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cx('ui-card__body', className)} {...rest} />;
}

export function CardFooter({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cx('ui-card__footer', className)} {...rest} />;
}
