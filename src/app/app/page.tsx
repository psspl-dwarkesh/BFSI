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
    <>
      <div className={styles.topbar}>
        <div className={styles.topbarInner}>
          <Link href="/" aria-label="Casefile home"><Wordmark /></Link>
          <nav aria-label="Workspace navigation" className={styles.actions}>
            <form action={signOut}><button className="button secondary">Sign out</button></form>
          </nav>
        </div>
      </div>
      <div className={styles.pickerMain}>
        <h1 className={styles.pickerTitle}>Choose a workspace</h1>
        <p className={styles.pickerLead}>Select a workspace to open your operations desk.</p>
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
    </>
  );
}
