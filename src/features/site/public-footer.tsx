import Link from 'next/link';
import styles from './marketing.module.css';

const columns = [
  { heading: 'Product', links: [['/workflow', 'Workflow'], ['/roles', 'Roles'], ['/trust', 'Trust']] },
  { heading: 'Enter', links: [['/demo', 'Open the portal'], ['/sign-in', 'Sign in']] },
] as const;

export function PublicFooter({ brand }: { brand: string }) {
  return (
    <footer className={styles.siteFooter}>
      <div className={styles.footerInner}>
        <div className={styles.footerBrand}>
          <span className={styles.wordmark}><span className={styles.mark} aria-hidden="true" />{brand}</span>
          <p>A synthetic demonstration of lending case review. Every record is fictional and every decision is simulated.</p>
        </div>
        <nav className={styles.footerNav} aria-label="Footer">
          {columns.map((column) => (
            <div key={column.heading}>
              <h2>{column.heading}</h2>
              <ul>
                {column.links.map(([href, label]) => (
                  <li key={href}><Link href={href}>{label}</Link></li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <p className={styles.footerNote}>Sample data only · Not a live financial service · {new Date().getFullYear()}</p>
    </footer>
  );
}
