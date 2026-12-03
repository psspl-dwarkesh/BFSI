'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { nav } from './content';
import styles from './marketing.module.css';

export function PublicHeader({ brand }: { brand: string }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  return (
    <header className={styles.siteHeader}>
      <div className={styles.headerInner}>
        <Link href="/" className={styles.wordmark} onClick={() => setOpen(false)}>
          <span className={styles.mark} aria-hidden="true" />
          {brand}
        </Link>
        <button
          type="button"
          className={styles.menuToggle}
          aria-expanded={open}
          aria-controls="site-menu"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? 'Close' : 'Menu'}
        </button>
        <nav id="site-menu" aria-label="Primary" data-open={open} className={styles.siteNav}>
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={pathname === item.href ? 'page' : undefined}
              onClick={() => setOpen(false)}
            >
              {item.label}
            </Link>
          ))}
          <span className={styles.navDivider} aria-hidden="true" />
          <Link href="/demo" className={styles.navAction} onClick={() => setOpen(false)}>Open portal</Link>
          <Link href="/sign-in" onClick={() => setOpen(false)}>Sign in</Link>
        </nav>
      </div>
    </header>
  );
}
