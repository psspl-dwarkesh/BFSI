'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useId } from 'react';
import { Icon } from '../Icon';
import { activeHref, type ShellNavLink, type ShellNavSection } from './nav';
import { cx } from '../cx';

export interface ShellNavProps {
  sections: ShellNavSection[];
  /** Accessible name of the nav landmark. */
  label: string;
  /** Called after a link is chosen (the mobile drawer closes itself). */
  onNavigate?: () => void;
  className?: string;
}

/** Sectioned sidebar navigation with aria-current on the active link (from usePathname). */
export function ShellNav({ sections, label, onNavigate, className }: ShellNavProps) {
  const pathname = usePathname() ?? '/';
  const id = useId();
  const current = activeHref(pathname, sections.flatMap((s) => s.links.map((l) => l.href)));
  return (
    <nav aria-label={label} className={cx('ui-nav', className)}>
      {sections.map((section, si) => (
        <div key={section.label} className="ui-nav__section">
          <p className="ui-nav__heading" id={`${id}-s${si}`}>{section.label}</p>
          <ul aria-labelledby={`${id}-s${si}`}>
            {section.links.map((link) => (
              <li key={link.href}>
                <NavItem link={link} active={link.href === current} onNavigate={onNavigate} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function NavItem({ link, active, onNavigate }: { link: ShellNavLink; active: boolean; onNavigate?: () => void }) {
  return (
    <Link href={link.href} className="ui-nav__link" aria-current={active ? 'page' : undefined} onClick={onNavigate}>
      <Icon name={link.icon} size={18} />
      <span className="ui-nav__label">{link.label}</span>
      {link.badge !== undefined && link.badge !== '' ? <span className="ui-nav__badge">{link.badge}</span> : null}
    </Link>
  );
}

export interface ShellTabBarProps {
  links: ShellNavLink[];
  label: string;
}

/** Customer bottom tab bar on phones (Home, Claims, Renew, Help, Profile). */
export function ShellTabBar({ links, label }: ShellTabBarProps) {
  const pathname = usePathname() ?? '/';
  const current = activeHref(pathname, links.map((l) => l.href));
  return (
    <nav aria-label={label} className="ui-shell__tabbar">
      <ul>
        {links.map((link) => (
          <li key={link.href}>
            <Link href={link.href} className="ui-tabbar__link" aria-current={link.href === current ? 'page' : undefined}>
              <Icon name={link.icon} size={22} />
              <span>{link.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
