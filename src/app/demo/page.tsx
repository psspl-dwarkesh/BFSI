import Link from 'next/link';
import { DemoForm } from './demo-form';
import { Wordmark } from '@/features/site/brand';
import { Icon } from '@/features/site/icons';
import styles from '@/features/site/marketing.module.css';

export const metadata = { title: 'Open the portal | Casefile', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default function DemoPage() {
  return (
    <main className={styles.authPage}>
      <aside className={styles.authBrand}>
        <Link href="/" className={styles.authHome} aria-label="Casefile home"><Wordmark tone="inverse" sub="Lending decisions" /></Link>
        <div className={styles.authTagline}>
          <h1>One case. Every handoff. <span className="serif-accent" style={{ color: 'var(--emerald-glow)' }}>One record.</span></h1>
          <p>Follow a lending case from intake and evidence review to an independent decision. Each desk has its own queue, context and actions.</p>
          <ul className={styles.authFacts}>
            <li><b>4</b><span>Roles</span></li>
            <li><b>7</b><span>Case stages</span></li>
            <li><b>2</b><span>Workspaces</span></li>
          </ul>
        </div>
      </aside>

      <section className={styles.authMain}>
        <div className={styles.authMainHead}>
          <p className="kicker">The lending operations workspace</p>
          <h2>Choose your desk.</h2>
          <p>Open the portal as any role. You can switch desks at any time.</p>
        </div>
        <p className={styles.demoBanner}>
          <Icon name="shield" size={18} style={{ flex: 'none' }} />
          <span>Shared demo · synthetic data only. Changes are visible to other demo visitors, and every approval is simulated.</span>
        </p>
        <DemoForm />
        <p className={styles.authAlt}>Have a workspace account? <Link href="/sign-in">Sign in here</Link>.</p>
      </section>
    </main>
  );
}
