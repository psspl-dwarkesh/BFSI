import Link from 'next/link';
import { requireWorkspace } from '@/features/workspaces/access';
import { readOverview } from '@/features/workspaces/overview';
import { canReadCases, roleLabels } from '@/features/workspaces/read';
import { displayDate } from '@/features/cases/presentation';
import { Icon } from '@/features/site/icons';
import styles from '../../workspace.module.css';

export const metadata = { title: 'Overview | Casefile' };

export default async function OverviewPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { db, membership } = await requireWorkspace(slug, `/app/${slug}/home`);
  const isOpsRole = canReadCases(membership) || membership.roles.includes('auditor');
  if (!isOpsRole) return (
    <section className={styles.empty}>
      <Icon name="lock" size={32} />
      <h1>Workspace administration</h1>
      <p className={styles.muted}>Your account manages this workspace and its membership. Reading or acting on cases needs an operational role: intake, analyst, approver, or auditor.</p>
      <div className={styles.actions}>
        <Link href="/demo" className="button">Open a demo desk</Link>
        <Link href="/app" className="button secondary">All workspaces</Link>
      </div>
    </section>
  );
  const data = await readOverview(db, slug);
  const queue = `/app/${slug}/cases`;
  const decisions = (data.stages.approved ?? 0) + (data.stages.declined ?? 0);

  const work = [
    { stage: 'needs_evidence', label: 'Evidence to supply', count: data.stages.needs_evidence ?? 0, hint: 'Cases waiting on intake' },
    { stage: 'review_ready', label: 'Ready for analysts', count: data.stages.review_ready ?? 0, hint: 'Pending credit assessment' },
    { stage: 'decision_ready', label: 'Awaiting a decision', count: data.stages.decision_ready ?? 0, hint: 'Recommendation recorded' },
  ];

  const roleLabel = membership.roles.map((r) => roleLabels[r]).join(' · ');

  return (
    <>
      <div className={styles.heading}>
        <div>
          <p className={styles.context}>Lending operations · {roleLabel}</p>
          <h1>Workspace overview</h1>
          <p className={styles.muted}>A shared view of cases, evidence and independent decisions.</p>
        </div>
        {membership.roles.includes('intake') && (
          <Link href={`${queue}/new`} className="button">
            <Icon name="plus" size={16} />
            New case
          </Link>
        )}
      </div>

      <div className={styles.metrics}>
        <div className={styles.statTile}>
          <span className={styles.statLabel}>Total cases</span>
          <strong className={styles.statValue}>{data.total}</strong>
          <span className={styles.statMeta}>Across all stages</span>
        </div>
        <div className={styles.statTile}>
          <span className={styles.statLabel}>Assigned to you</span>
          <strong className={styles.statValue} data-tone={data.assigned > 0 ? 'info' : undefined}>{data.assigned}</strong>
          <span className={styles.statMeta}>Active in your queue</span>
        </div>
        <div className={styles.statTile}>
          <span className={styles.statLabel}>Overdue actions</span>
          <strong className={styles.statValue} data-tone={data.overdue > 0 ? 'warn' : undefined}>{data.overdue}</strong>
          <span className={styles.statMeta}>{data.overdue > 0 ? 'Requires attention' : 'All on track'}</span>
        </div>
        <div className={styles.statTile}>
          <span className={styles.statLabel}>Decisions recorded</span>
          <strong className={styles.statValue} data-tone={decisions > 0 ? 'ok' : undefined}>{decisions}</strong>
          <span className={styles.statMeta}>{data.stages.approved ?? 0} approved · {data.stages.declined ?? 0} declined</span>
        </div>
      </div>

      <section className={styles.panel} aria-labelledby="attention-heading">
        <h2 id="attention-heading">Work requiring attention</h2>
        <ul className={styles.workList}>
          {work.map((item) => (
            <li key={item.stage}>
              <div>
                <p className={styles.workListLabel}>{item.label}</p>
                <p className={styles.workListCount}>{item.count} {item.count === 1 ? 'case' : 'cases'} · {item.hint}</p>
              </div>
              {canReadCases(membership) && (
                <Link className="button secondary" href={`${queue}?stage=${item.stage}`}>Open queue</Link>
              )}
            </li>
          ))}
        </ul>
      </section>

      <p className={styles.muted} style={{ fontSize: 'var(--text-xs)' }}>
        Database snapshot · {displayDate(data.asOf)}
      </p>
    </>
  );
}
