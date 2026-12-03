import Link from 'next/link';
import { requireWorkspace } from '@/features/workspaces/access';
import { canReadCases, roleLabels } from '@/features/workspaces/read';
import { Wordmark } from '@/features/site/brand';
import { PortalNav } from './portal-nav';
import styles from '../workspace.module.css';

export default async function TenantLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { membership } = await requireWorkspace(slug, `/app/${slug}/home`);
  const prefix = `/app/${slug}`;
  const reader = canReadCases(membership) || membership.roles.includes('auditor');
  const links = [
    { href: `${prefix}/home`, label: 'Overview', icon: 'home' },
    ...(canReadCases(membership) ? [{ href: `${prefix}/cases`, label: 'Case queue', icon: 'file' }] : []),
    ...(reader ? [{ href: `${prefix}/reports`, label: 'Reports', icon: 'chart' }] : []),
    ...(reader ? [{ href: `${prefix}/audit`, label: 'Audit trail', icon: 'eye' }] : []),
    { href: '/demo', label: 'Switch demo role', icon: 'switch', external: true },
  ];
  return <div className={styles.workbench}>
    <aside className={styles.sidebar}>
      <Link href="/" className={styles.sidebarBrand} aria-label="Casefile home"><Wordmark tone="inverse" /></Link>
      <p className={styles.workspaceName}>{membership.name}</p>
      <p className={styles.role}>{membership.roles.map((role) => roleLabels[role]).join(' · ')}</p>
      <PortalNav links={links} />
      <p className={styles.demoNotice}>Demo workspace · synthetic records and simulated outcomes.</p>
    </aside>
    <div className={styles.workarea}>{children}</div>
  </div>;
}
