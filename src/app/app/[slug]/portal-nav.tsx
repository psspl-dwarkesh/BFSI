'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon } from '@/features/site/icons';
import styles from '../workspace.module.css';

type NavLink = { href: string; label: string; icon: string; external?: boolean; badge?: string };
export type NavSection = { label: string; links: NavLink[] };

export function PortalShell({
  brand,
  mobileBrand,
  workspaceName,
  slug,
  roleDisplay,
  sections,
  signOutSlot,
  notice,
  children,
}: {
  brand: React.ReactNode;
  mobileBrand: React.ReactNode;
  workspaceName: string;
  slug: string;
  roleDisplay: string;
  sections: NavSection[];
  signOutSlot: React.ReactNode;
  notice: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [menuFor, setMenuFor] = useState<string | null>(null);
  if (menuFor !== null && menuFor !== pathname) setMenuFor(null);
  const menuOpen = menuFor === pathname;
  const closeMenu = () => setMenuFor(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMenuFor(null);
      if (navRef.current?.contains(document.activeElement)) menuButton.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const allLinks = sections.flatMap((s) => s.links);
  const current = allLinks.find((link) => !link.external && (pathname === link.href || pathname.startsWith(`${link.href}/`)));

  return (
    <div className={styles.shell}>
      <div className={styles.shellBrand}>
        <Link href="/" aria-label="Casefile home" style={{ display: 'inline-flex' }}>
          {brand}
        </Link>
      </div>

      <header className={styles.shellHeader}>
        <div className={styles.shellHeaderStart}>
          <button
            ref={menuButton}
            type="button"
            className={styles.shellMenuBtn}
            aria-expanded={menuOpen}
            aria-controls="portal-primary-nav"
            aria-label={menuOpen ? 'Close navigation menu' : current ? `${current.label}, navigation menu` : 'Menu'}
            onClick={() => setMenuFor(menuOpen ? null : pathname)}
          >
            <Icon name={menuOpen ? 'chevronDown' : 'grid'} size={15} />
            <span>{menuOpen ? 'Close' : current?.label ?? 'Menu'}</span>
          </button>
          <Link href="/" className={styles.shellHomeMobile} aria-label="Casefile home">
            {mobileBrand}
          </Link>
          <div className={styles.workspaceChip}>
            <strong>{workspaceName}</strong>
            <span>{slug}</span>
          </div>
        </div>

        <div className={styles.shellHeaderEnd}>
          <span className={`${styles.headerPill} ${styles.headerPillAccent}`}>{roleDisplay}</span>
          <span className={styles.headerPill} title="Synthetic lending demonstration">Synthetic demo</span>
          <Link href="/demo" className={styles.headerLink}>Switch desk</Link>
          {signOutSlot}
        </div>
      </header>

      <nav id="portal-primary-nav" ref={navRef} className={styles.shellNav} aria-label="Primary" data-open={menuOpen}>
        {menuOpen && (
          <div className={styles.navGroup} style={{ gridColumn: '1 / -1' }}>
            <Link href="/" className={styles.navLink} onClick={closeMenu}>
              <Icon name="home" size={16} />
              <span className={styles.navLinkText}>Public site</span>
            </Link>
          </div>
        )}
        {sections.map((section) => (
          <div key={section.label} className={styles.navGroup}>
            <span className={styles.navSectionLabel}>{section.label}</span>
            {section.links.map((link) => {
              const active = !link.external && (pathname === link.href || pathname.startsWith(`${link.href}/`));
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={styles.navLink}
                  aria-current={active ? 'page' : undefined}
                  onClick={closeMenu}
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
        <div className={styles.navFooter}>
          <span className={styles.demoNotice}>{notice}</span>
        </div>
      </nav>

      <div className={styles.shellMain}>{children}</div>
    </div>
  );
}
