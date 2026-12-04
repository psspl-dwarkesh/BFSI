import Link from 'next/link';
import { getSupabaseConfig } from '@/lib/supabase/config';
import { AuthPanel } from '@/features/site/auth-panel';
import { getDemoRoles } from '@/features/site/demo-roles';
import { FlowDiagram } from '@/features/site/flow-diagram';
import { Wordmark } from '@/features/site/brand';
import styles from '@/features/site/marketing.module.css';

export const metadata = { title: 'Sign in | Casefile', robots: { index: false, follow: false } };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const ready = !!getSupabaseConfig();
  const roles = getDemoRoles();
  return (
    <main className={styles.authPage}>
      <aside className={styles.authBrand}>
        <Link href="/" className={styles.authHome} aria-label="Casefile home"><Wordmark tone="inverse" sub="Lending decisions" /></Link>
        <div className={styles.authArt}>
          <p>How a case moves</p>
          <FlowDiagram onDark />
        </div>
        <div className={styles.authTagline}>
          <h1>Your lending cases, with a full <span className="serif-accent" style={{ color: 'var(--emerald-glow)' }}>record</span>.</h1>
          <p>Review lending cases, resolve evidence, and record independent decisions. Every handoff is kept.</p>
          <ul className={styles.authFacts}>
            <li><b>{roles.length}</b><span>Roles</span></li>
            <li><b>7</b><span>Case stages</span></li>
            <li><b>100%</b><span>Audited</span></li>
          </ul>
        </div>
      </aside>

      <section className={styles.authMain}>
        <div className={styles.authMainHead}>
          <p className="kicker">Workspace access</p>
          <h2>Sign in to Casefile</h2>
          <p>Use your workspace account, or open a demo desk with credentials filled in for you.</p>
        </div>
        {ready
          ? <AuthPanel next={typeof next === 'string' ? next : '/app'} roles={roles} supabaseReady variant="signin" />
          : <p className="form-error" role="status">Workspace sign-in is currently unavailable.</p>}
        <p className={styles.authAlt}>Prefer the full tour? <Link href="/demo">Start from the role picker</Link>.</p>
      </section>
    </main>
  );
}
