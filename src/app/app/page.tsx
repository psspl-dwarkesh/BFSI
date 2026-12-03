import Link from 'next/link';
import { requireWorkspaceSession } from '@/features/workspaces/access';
import { listWorkspaces, roleLabels } from '@/features/workspaces/read';
import styles from './workspace.module.css';

export default async function WorkspacesPage() {
  const db = await requireWorkspaceSession('/app');
  const workspaces = await listWorkspaces(db);
  if (!workspaces) throw new Error('Workspace connection unavailable');
  return (
    <>
      <h1>Workspaces</h1>
      {workspaces.length ? <ul className={styles.workspaceList}>
        {workspaces.map((workspace) => <li key={workspace.slug}>
          <Link href={`/app/${workspace.slug}/cases`}>{workspace.name}</Link>
          <p>{workspace.roles.map((role) => roleLabels[role]).join(' · ')}</p>
        </li>)}
      </ul> : <section className={styles.empty}>
        <h2>No workspace access yet</h2>
        <p>Ask your workspace administrator to add you to a workspace.</p>
      </section>}
    </>
  );
}
