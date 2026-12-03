import Link from 'next/link';
import { getSupabaseConfig } from '@/lib/supabase/config';
import { SignInForm } from './sign-in-form';
import { Wordmark } from '@/features/site/brand';
import styles from '@/features/site/marketing.module.css';

export const metadata = { title: 'Sign in | Casefile', robots: { index: false, follow: false } };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <main className={styles.authPage}>
      <aside className={styles.authBrand}>
        <Link href="/" className={styles.authHome} aria-label="Casefile home"><Wordmark tone="inverse" sub="Lending decisions" /></Link>
        <div className={styles.authTagline}>
          <h1>Every decision has a <span className="serif-accent" style={{ color: 'var(--emerald-glow)' }}>record</span>.</h1>
          <p>Sign in to your workspace to review lending cases, resolve evidence and record independent decisions.</p>
        </div>
      </aside>

      <section className={styles.authMain}>
        <div className={styles.authMainHead} style={{ maxInlineSize: '26rem' }}>
          <p className="kicker">Workspace access</p>
          <h2>Sign in to Casefile</h2>
          <p>Use the account provided by your workspace administrator.</p>
        </div>
        <div style={{ maxInlineSize: '26rem', width: '100%' }}>
          {getSupabaseConfig()
            ? <SignInForm next={typeof next === 'string' ? next : '/app'} />
            : <p className="form-error" role="status">Workspace sign-in is currently unavailable.</p>}
        </div>
        <p className={styles.authAlt}>Just exploring? <Link href="/demo">Open the shared demo</Link> — no account needed.</p>
      </section>
    </main>
  );
}
