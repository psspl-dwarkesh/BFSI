import Link from 'next/link';
import { signOut } from '@/app/sign-in/actions';
import { requireWorkspaceSession } from '@/features/workspaces/access';
import { listWorkspaces, roleLabels } from '@/features/workspaces/read';
import { Wordmark } from '@/features/site/brand';
import styles from './workspace.module.css';

export default async function WorkspacesPage() {
  const db = await requireWorkspaceSession('/app');
  const workspaces = await listWorkspaces(db);
  if (!workspaces) throw new Error('Workspace connection unavailable');
  return (
    <div style={{ maxInlineSize: 'var(--content-max)', marginInline: 'auto', padding: 'clamp(1.25rem, 2vw, 2.5rem) var(--gutter) 4rem' }}>
      <div className={styles.topbar} style={{ marginInline: 'calc(0px - var(--gutter))', marginBlockEnd: '2rem', marginBlockStart: 'calc(0px - clamp(1.25rem, 2vw, 2.5rem))' }}>
        <div className={styles.topbarInner}>
          <Link href="/" aria-label="Casefile home"><Wordmark /></Link>
          <nav aria-label="Workspace navigation" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <form action={signOut}><button className="button secondary">Sign out</button></form>
          </nav>
        </div>
      </div>
      <h1 style={{ marginBlock: '0 0.5rem', fontSize: 'var(--display-3)', fontWeight: 700, letterSpacing: '-0.02em' }}>Choose a workspace</h1>
      <p style={{ color: 'var(--fg-muted)', marginBlockEnd: '1.5rem' }}>Select a workspace to open your operations desk.</p>
      {workspaces.length ? (
        <ul className={styles.workspaceList}>
          {workspaces.map((workspace) => (
            <li key={workspace.slug}>
              <Link href={`/app/${workspace.slug}/home`}>{workspace.name}</Link>
              <p>{workspace.roles.map((role) => roleLabels[role]).join(' · ')}</p>
            </li>
          ))}
        </ul>
      ) : (
        <section className={styles.empty}>
          <h2>No workspace access yet</h2>
          <p>Ask your workspace administrator to add you to a workspace.</p>
        </section>
      )}
    </div>
  );
}
