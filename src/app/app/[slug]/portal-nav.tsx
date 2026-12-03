'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon } from '@/features/site/icons';
import styles from '../workspace.module.css';

export function PortalNav({ links }: { links: { href: string; label: string; icon: string; external?: boolean }[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Portal sections" className={styles.sidebarNav}>
      {links.map((link) => {
        const active = !link.external && (pathname === link.href || pathname.startsWith(link.href + '/'));
        return (
          <Link key={link.href} href={link.href} aria-current={active ? 'page' : undefined}>
            <Icon name={link.icon} size={18} />{link.label}
          </Link>
        );
      })}
    </nav>
  );
}
