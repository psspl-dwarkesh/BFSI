'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon } from '@/features/site/icons';
import styles from '../workspace.module.css';

type NavLink = { href: string; label: string; icon: string; external?: boolean; badge?: string };
export type NavSection = { label: string; links: NavLink[] };

export function PortalNav({ sections, onNavigate }: { sections: NavSection[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <>
      {sections.map((section) => (
        <div key={section.label} className={styles.navSection}>
          <span className={styles.navSectionLabel}>{section.label}</span>
          {section.links.map((link) => {
            const active = !link.external && (pathname === link.href || pathname.startsWith(link.href + '/'));
            return (
              <Link
                key={link.href}
                href={link.href}
                className={styles.navLink}
                aria-current={active ? 'page' : undefined}
                onClick={onNavigate}
              >
                <Icon name={link.icon} size={16} />
                <span className={styles.navLinkText}>{link.label}</span>
                {link.badge && <span className={styles.navBadge}>{link.badge}</span>}
                {link.external && <span className={styles.navLinkExternal} aria-hidden="true">↗</span>}
              </Link>
            );
          })}
        </div>
      ))}
    </>
  );
}

export function PortalSidebar({
  brand,
  workspaceName,
  slug,
  sections,
  footer,
  notice,
}: {
  brand: React.ReactNode;
  workspaceName: string;
  slug: string;
  sections: NavSection[];
  footer: React.ReactNode;
  notice: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <aside className={styles.sidebar}>
      <div className={styles.sidebarHeader}>
        <div className={styles.sidebarBrandRow}>
          <Link href="/" className={styles.sidebarBrand} aria-label="Casefile home" onClick={() => setOpen(false)}>
            {brand}
          </Link>
          <button
            type="button"
            className={styles.sidebarToggle}
            aria-expanded={open}
            aria-controls="portal-sidebar-drawer"
            onClick={() => setOpen((value) => !value)}
          >
            {open ? 'Close' : 'Menu'}
            <Icon name="chevronDown" size={14} style={{ transform: open ? 'rotate(180deg)' : undefined }} />
          </button>
        </div>
        <div className={styles.workspacePill}>
          <strong>{workspaceName}</strong>
          <span>{slug}</span>
        </div>
      </div>

      <div id="portal-sidebar-drawer" className={styles.sidebarDrawer} data-open={open}>
        <div className={styles.sidebarMain}>
          <PortalNav sections={sections} onNavigate={() => setOpen(false)} />
        </div>
        {footer}
        <p className={styles.demoNotice}>{notice}</p>
      </div>
    </aside>
  );
}
