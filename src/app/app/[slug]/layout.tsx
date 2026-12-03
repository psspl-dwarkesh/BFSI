import { requireWorkspace } from '@/features/workspaces/access';
import { canReadCases, roleLabels } from '@/features/workspaces/read';
import { Wordmark } from '@/features/site/brand';
import { Icon } from '@/features/site/icons';
import { signOut } from '@/app/sign-in/actions';
import { PortalSidebar, type NavSection } from './portal-nav';
import styles from '../workspace.module.css';

export default async function TenantLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { membership } = await requireWorkspace(slug, `/app/${slug}/home`);
  const prefix = `/app/${slug}`;
  const reader = canReadCases(membership) || membership.roles.includes('auditor');

  const sections: NavSection[] = [
    {
      label: 'Work',
      links: [
        { href: `${prefix}/home`, label: 'Overview', icon: 'grid' },
        ...(canReadCases(membership) ? [{ href: `${prefix}/cases`, label: 'Case queue', icon: 'file' }] : []),
      ],
    },
    ...(reader ? [{
      label: 'Oversight',
      links: [
        { href: `${prefix}/reports`, label: 'Reports', icon: 'chart' },
        { href: `${prefix}/audit`, label: 'Audit trail', icon: 'eye' },
      ],
    }] : []),
    {
      label: 'Account',
      links: [
        { href: '/demo', label: 'Switch desk', icon: 'switch', external: true },
      ],
    },
  ];

  const roleDisplay = membership.roles.map((r) => roleLabels[r]).join(' · ');

  return (
    <div className={styles.workbench}>
      <PortalSidebar
        brand={<Wordmark tone="inverse" />}
        workspaceName={membership.name}
        slug={slug}
        sections={sections}
        notice="Demo workspace · synthetic records and simulated outcomes."
        footer={(
          <div className={styles.sidebarFooter}>
            <div className={styles.roleChip}>
              <span className={styles.roleChipLabel}>Signed in as</span>
              <span className={styles.roleChipValue}>{roleDisplay}</span>
            </div>
            <form action={signOut}>
              <button type="submit" className={styles.signOutBtn} title="Sign out">
                <Icon name="logout" size={16} />
                <span className="sr-only">Sign out</span>
              </button>
            </form>
          </div>
        )}
      />

      <div className={styles.workarea}>{children}</div>
    </div>
  );
}
