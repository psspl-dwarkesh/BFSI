import type { ReactNode } from 'react';
import { Breadcrumbs, type BreadcrumbItem } from './Breadcrumbs';
import { cx } from './cx';

export interface PageHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  breadcrumbs?: BreadcrumbItem[];
  breadcrumbLabel?: string;
  /** Small line above the title, e.g. a claim number or "Operations workbench". */
  eyebrow?: ReactNode;
  /** A status chip shown beside the title. */
  status?: ReactNode;
  /** Primary and secondary actions: aligned right on wide screens, below the title on phones. */
  actions?: ReactNode;
  /** Meta line: who holds it, last updated, policy number. Pass an array for separated items. */
  meta?: ReactNode | ReactNode[];
  className?: string;
}

export function PageHeader({ title, subtitle, breadcrumbs, breadcrumbLabel, eyebrow, status, actions, meta, className }: PageHeaderProps) {
  const metaItems = Array.isArray(meta) ? meta.filter(Boolean) : meta ? [meta] : [];
  return (
    <header className={cx('ui-page-header', className)}>
      {breadcrumbs && breadcrumbs.length > 0 ? <Breadcrumbs items={breadcrumbs} label={breadcrumbLabel} /> : null}
      <div className="ui-page-header__row">
        <div className="ui-page-header__text">
          {eyebrow ? <p className="ui-page-header__eyebrow">{eyebrow}</p> : null}
          <div className="ui-page-header__title-row">
            <h1 className="ui-page-header__title">{title}</h1>
            {status ? <span className="ui-page-header__status">{status}</span> : null}
          </div>
          {subtitle ? <p className="ui-page-header__subtitle">{subtitle}</p> : null}
          {metaItems.length > 0 ? (
            <ul className="ui-page-header__meta">
              {metaItems.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          ) : null}
        </div>
        {actions ? <div className="ui-page-header__actions">{actions}</div> : null}
      </div>
    </header>
  );
}
