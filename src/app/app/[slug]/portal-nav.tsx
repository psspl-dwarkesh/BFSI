'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon } from '@/features/site/icons';
import styles from '../workspace.module.css';

type NavLink = { href: string; label: string; icon: string; external?: boolean; badge?: string };
type NavSection = { label: string; links: NavLink[] };

export function PortalNav({ sections }: { sections: NavSection[] }) {
  const pathname = usePathname();
  return (
    <>
      {sections.map((section) => (
        <div key={section.label} className={styles.navSection}>
          <span className={styles.navSectionLabel}>{section.label}</span>
          {section.links.map((link) => {
            const active = !link.external && (pathname === link.href || pathname.startsWith(link.href + '/'));
            return (
              <Link key={link.href} href={link.href} className={styles.navLink} aria-current={active ? 'page' : undefined}>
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
