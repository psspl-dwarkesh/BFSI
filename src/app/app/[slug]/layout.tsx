import { requireWorkspace } from '@/features/workspaces/access';
import { readOverview } from '@/features/workspaces/overview';
import { canReadCases, roleLabels } from '@/features/workspaces/read';
import { Mark, Wordmark } from '@/features/site/brand';
import { Icon } from '@/features/site/icons';
import { signOut } from '@/app/sign-in/actions';
import { PortalShell, type NavSection } from './portal-nav';
import styles from '../workspace.module.css';

export default async function TenantLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { db, membership } = await requireWorkspace(slug, `/app/${slug}/home`);
  const prefix = `/app/${slug}`;
  const reader = canReadCases(membership) || membership.roles.includes('auditor');

  let attentionBadge: string | undefined;
  if (reader) {
    try {
      const overview = await readOverview(db, slug);
      const count = (overview.stages.needs_evidence ?? 0) + (overview.stages.review_ready ?? 0) + (overview.stages.decision_ready ?? 0);
      if (count > 0) attentionBadge = String(count);
    } catch {
      // Overview badge is decorative; page-level reads surface any backend failure.
    }
  }

  const sections: NavSection[] = [
    {
      label: 'Work',
      links: [
        { href: `${prefix}/home`, label: 'Overview', icon: 'grid' },
        ...(canReadCases(membership) ? [{ href: `${prefix}/cases`, label: 'Case queue', icon: 'file', badge: attentionBadge }] : []),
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
        { href: '/app', label: 'Workspaces', icon: 'layers', external: true },
        { href: '/demo', label: 'Switch desk', icon: 'switch', external: true },
      ],
    },
  ];

  const roleDisplay = membership.roles.map((r) => roleLabels[r]).join(' · ');

  return (
    <PortalShell
      brand={<Wordmark />}
      mobileBrand={<Mark size={24} />}
      workspaceName={membership.name}
      slug={slug}
      roleDisplay={roleDisplay}
      sections={sections}
      notice="Demo workspace · synthetic records & simulated outcomes."
      signOutSlot={(
        <form action={signOut}>
          <button type="submit" className={styles.headerLink} title="Sign out">
            <Icon name="logout" size={14} />
            <span className="sr-only">Sign out</span>
          </button>
        </form>
      )}
    >
      {children}
    </PortalShell>
  );
}
