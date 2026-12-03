import Link from 'next/link';
import { requireWorkspace } from '@/features/workspaces/access';
import { canReadCases, roleLabels } from '@/features/workspaces/read';
import styles from '../workspace.module.css';

export default async function TenantLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { membership } = await requireWorkspace(slug, `/app/${slug}/home`);
  const prefix = `/app/${slug}`;
  const reader = canReadCases(membership) || membership.roles.includes('auditor');
  return <div className={styles.workbench}>
    <aside className={styles.sidebar}>
      <p className={styles.workspaceName}>{membership.name}</p>
      <p className={styles.role}>{membership.roles.map((role) => roleLabels[role]).join(' · ')}</p>
      <nav aria-label="Portal sections">
        <Link href={`${prefix}/home`}>Overview</Link>
        {canReadCases(membership) && <Link href={`${prefix}/cases`}>Case queue</Link>}
        {reader && <Link href={`${prefix}/reports`}>Reports</Link>}
        {reader && <Link href={`${prefix}/audit`}>Audit trail</Link>}
        <Link href="/demo">Switch demo role</Link>
      </nav>
      <p className={styles.demoNotice}>Demo workspace<br />Synthetic records and simulated outcomes</p>
    </aside>
    <div className={styles.workarea}>{children}</div>
  </div>;
}
