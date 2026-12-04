import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Portal } from '@/server/core/types';
import { getDictionary, type Locale } from '@/i18n/shared';
import { BrandMark } from './BrandMark';
import { MobileNav } from './MobileNav';
import { ShellNav, ShellTabBar } from './ShellNav';
import type { ShellNavLink, ShellNavSection } from './nav';
import { cx } from '../cx';

export type { ShellNavLink, ShellNavSection };

export interface PortalShellUser {
  name: string;
  /** "Claims processor", "Policyholder", "Hospital insurance desk". */
  roleLabel: string;
  /** Demo persona name, shown as "Acting as …". */
  persona?: string;
}

export interface PortalShellProps {
  portal: Portal;
  brand: { name: string; tagline?: string; href?: string };
  user: PortalShellUser;
  sections: ShellNavSection[];
  /** Search box, notifications bell, live indicator… (keep it compact: it stays in the top bar on phones). */
  topbarSlot?: ReactNode;
  /** Role switcher and language switch: shown in the top bar on desktop and in the drawer on mobile. */
  userSlot?: ReactNode;
  /** Profile button with its popup (details, theme, sign out). Replaces the plain name block in the top bar. */
  profileMenu?: ReactNode;
  /** Thin strip above the top bar, e.g. <DemoBar/>. */
  banner?: ReactNode;
  /** Page footer, e.g. <ComplianceFooter/> on customer pages. */
  footer?: ReactNode;
  /** Bottom tab bar on phones. Defaults to Home/Claims/Renew/Help/Profile for the customer portal, none elsewhere. */
  tabBar?: ShellNavLink[] | false;
  /** Max width of the main column. Default 'lg' for customer/partner, 'full' for ops/admin. */
  width?: 'md' | 'lg' | 'xl' | 'full';
  locale?: Locale;
  children: ReactNode;
}

export function customerTabBar(locale: Locale = 'en'): ShellNavLink[] {
  const s = getDictionary(locale).shell;
  return [
    { href: '/c', label: s.home, icon: 'home' },
    { href: '/c/claims', label: s.claims, icon: 'file-text' },
    { href: '/c/renew', label: s.renew, icon: 'refresh' },
    { href: '/c/help', label: s.help, icon: 'help' },
    { href: '/c/profile', label: s.profile, icon: 'user' },
  ];
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase();
}

/**
 * The one app shell for all four front doors. Sets data-portal (accent + density) on its root; desktop gets a
 * sectioned sidebar + top bar, ≤ 900px gets a drawer, customer phones get a bottom tab bar. Includes the skip link.
 */
export function PortalShell({
  portal,
  brand,
  user,
  sections,
  topbarSlot,
  userSlot,
  profileMenu,
  banner,
  footer,
  tabBar,
  width,
  locale = 'en',
  children,
}: PortalShellProps) {
  const dict = getDictionary(locale);
  const tabs = tabBar === undefined ? (portal === 'customer' ? customerTabBar(locale) : false) : tabBar;
  const mainWidth = width ?? (portal === 'ops' || portal === 'admin' ? 'full' : 'lg');
  const brandBlock = (
    <Link href="/" className="ui-shell__brand">
      <BrandMark />
      <span className="ui-shell__brand-text">
        <span className="ui-shell__brand-name">{brand.name}</span>
        {brand.tagline ? <span className="ui-shell__brand-tagline">{brand.tagline}</span> : null}
      </span>
    </Link>
  );
  const userBlock = (
    <div className="ui-shell__user">
      <span className="ui-avatar" aria-hidden="true">{initials(user.name)}</span>
      <span className="ui-shell__user-text">
        <span className="ui-shell__user-name">{user.name}</span>
        <span className="ui-shell__user-role">
          {user.roleLabel}
          {user.persona ? ` · ${user.persona}` : ''}
        </span>
      </span>
    </div>
  );
  return (
    <div className={cx('ui-shell', tabs && 'ui-shell--tabbar')} data-portal={portal}>
      <a className="ui-skip-link" href="#main-content">{dict.shell.skipToContent}</a>
      <header className="ui-shell__topbar">
        <MobileNav
          sections={sections}
          navLabel={dict.shell.mainNav}
          openLabel={dict.shell.openMenu}
          closeLabel={dict.shell.closeMenu}
          header={brandBlock}
          footer={
            <>
              {userBlock}
              {userSlot ? <div className="ui-shell__user-actions">{userSlot}</div> : null}
            </>
          }
        />
        {brandBlock}
        <Link href={brand.href ?? "/"} className="ui-shell__portal">{dict.portal[portal]}</Link>
        <div className="ui-shell__topbar-slot">{topbarSlot}</div>
        <div className="ui-shell__topbar-user">
          {userSlot ? <div className="ui-shell__user-actions ui-shell__user-actions--top">{userSlot}</div> : null}
          {profileMenu ?? userBlock}
        </div>
      </header>
      {banner ? <div className="ui-shell__banner">{banner}</div> : null}
      <div className="ui-shell__body">
        <aside className="ui-shell__sidebar">
          <ShellNav sections={sections} label={dict.shell.mainNav} />
        </aside>
        <div className="ui-shell__content">
          <main id="main-content" tabIndex={-1} className={cx('ui-shell__main', `ui-shell__main--${mainWidth}`)}>
            {children}
          </main>
          {footer ? <div className="ui-shell__footer">{footer}</div> : null}
        </div>
      </div>
      {tabs ? <ShellTabBar links={tabs} label={dict.shell.quickNav} /> : null}
    </div>
  );
}
