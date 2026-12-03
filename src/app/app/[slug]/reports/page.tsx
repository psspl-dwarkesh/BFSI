import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireWorkspace } from '@/features/workspaces/access';
import { readOverview } from '@/features/workspaces/overview';
import { canReadCases } from '@/features/workspaces/read';
import { displayDate, stageLabels } from '@/features/cases/presentation';
import styles from '../../workspace.module.css';

export const metadata = { title: 'Case reports | Casefile' };

export default async function ReportsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { db, membership } = await requireWorkspace(slug, `/app/${slug}/reports`);
  if (!canReadCases(membership) && !membership.roles.includes('auditor')) notFound();
  const data = await readOverview(db, slug);
  return <><div className={styles.heading}><div><p className={styles.context}>Workspace performance</p><h1>Case reports</h1>
    <p className={styles.muted}>Current state of all cases · {displayDate(data.asOf)}</p></div></div>
    <section className={styles.panel}><h2>Pipeline by stage</h2>
      <div className={styles.reportRows}>{Object.entries(stageLabels).map(([stage, label]) => {
        const count = data.stages[stage] ?? 0;
        return <div key={stage}><span>{label}</span><meter min={0} max={Math.max(data.total, 1)} value={count} aria-label={`${label} cases`} /><strong>{count}</strong>
          {canReadCases(membership) && <Link href={`/app/${slug}/cases?stage=${stage}`}>View</Link>}</div>;
      })}</div>
      <p className={styles.muted}>{data.overdue} overdue active cases. Drafts and completed decisions have no active deadline.</p>
    </section></>;
}
