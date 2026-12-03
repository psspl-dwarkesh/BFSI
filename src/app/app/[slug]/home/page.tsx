import Link from 'next/link';
import { requireWorkspace } from '@/features/workspaces/access';
import { readOverview } from '@/features/workspaces/overview';
import { canReadCases } from '@/features/workspaces/read';
import { displayDate } from '@/features/cases/presentation';
import styles from '../../workspace.module.css';

export default async function OverviewPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { db, membership } = await requireWorkspace(slug, `/app/${slug}/home`);
  if (!canReadCases(membership) && !membership.roles.includes('auditor')) return <section className={styles.empty}><h1>Workspace administration</h1><p>Your account has administrative access. Case operations require an operational role.</p></section>;
  const data = await readOverview(db, slug);
  const queue = `/app/${slug}/cases`;
  const work = [
    { stage: 'needs_evidence', label: 'Evidence to supply', count: data.stages.needs_evidence ?? 0 },
    { stage: 'review_ready', label: 'Ready for analysts', count: data.stages.review_ready ?? 0 },
    { stage: 'decision_ready', label: 'Awaiting a decision', count: data.stages.decision_ready ?? 0 },
  ];
  return <>
    <div className={styles.heading}><div><p className={styles.context}>Lending operations</p><h1>Workspace overview</h1>
      <p className={styles.muted}>A shared view of cases, evidence and independent decisions.</p></div>
      {membership.roles.includes('intake') && <Link href={`${queue}/new`} className="button">New case</Link>}
    </div>
    <div className={styles.metrics}>
      <div><span>Total cases</span><strong>{data.total}</strong></div>
      <div><span>Assigned to you</span><strong>{data.assigned}</strong></div>
      <div><span>Overdue actions</span><strong>{data.overdue}</strong></div>
      <div><span>Decisions recorded</span><strong>{(data.stages.approved ?? 0) + (data.stages.declined ?? 0)}</strong></div>
    </div>
    <section className={styles.panel}><h2>Work requiring attention</h2>
      <ul className={styles.workList}>{work.map((item) => <li key={item.stage}>
        <div><strong>{item.label}</strong><p className={styles.muted}>{item.count} {item.count === 1 ? 'case' : 'cases'}</p></div>
        {canReadCases(membership) && <Link className="button secondary" href={`${queue}?stage=${item.stage}`}>Open queue</Link>}
      </li>)}</ul>
    </section>
    <p className={styles.muted}>Database snapshot · {displayDate(data.asOf)}</p>
  </>;
}
