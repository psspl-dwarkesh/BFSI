import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireWorkspace } from '@/features/workspaces/access';
import { getAnalytics } from '@/features/workspaces/analytics';
import { canReadCases } from '@/features/workspaces/read';
import { displayAmount, displayDate, stageLabels } from '@/features/cases/presentation';
import { Icon } from '@/features/site/icons';
import { PageHeader } from '../page-header';
import { ReportExportButton } from './reports-export';
import styles from '../../workspace.module.css';

export const metadata = { title: 'Reports & analytics | Casefile' };

const toneIcon = { ok: 'check', info: 'chart', warn: 'alertCircle' } as const;

export default async function ReportsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { db, membership } = await requireWorkspace(slug, `/app/${slug}/reports`);
  if (!canReadCases(membership) && !membership.roles.includes('auditor')) notFound();

  const data = await getAnalytics(db, slug, membership);
  const { kpis } = data;
  const canDrill = canReadCases(membership);
  const peakThroughput = Math.max(1, ...data.throughput.map((d) => d.count));

  return (
    <>
      <PageHeader
        eyebrow="Workspace performance"
        title="Reports & analytics"
        subtitle={`Derived from workspace data · ${displayDate(data.asOf)}`}
        right={<ReportExportButton analytics={data} workspaceName={membership.name} slug={slug} />}
      />

      <div className={styles.metrics}>
        <div className={styles.statTile}>
          <span className={styles.statLabel}>Total cases</span>
          <strong className={styles.statValue}>{kpis.total}</strong>
          <span className={styles.statMeta}>Across all stages</span>
        </div>
        <div className={styles.statTile}>
          <span className={styles.statLabel}>Approval rate</span>
          <strong className={styles.statValue} data-tone={kpis.approvalRate !== null ? 'ok' : undefined}>
            {kpis.approvalRate !== null ? `${kpis.approvalRate}%` : '–'}
          </strong>
          <span className={styles.statMeta}>{kpis.approved} approved · {kpis.declined} declined</span>
        </div>
        <div className={styles.statTile}>
          <span className={styles.statLabel}>Avg turnaround</span>
          <strong className={styles.statValue}>{kpis.avgTurnaroundDays !== null ? `${kpis.avgTurnaroundDays}d` : '–'}</strong>
          <span className={styles.statMeta}>Intake to decision</span>
        </div>
        <div className={styles.statTile}>
          <span className={styles.statLabel}>Overdue actions</span>
          <strong className={styles.statValue} data-tone={kpis.overdue > 0 ? 'warn' : undefined}>{kpis.overdue}</strong>
          <span className={styles.statMeta}>{kpis.overdue > 0 ? 'Requires attention' : 'All on track'}</span>
        </div>
      </div>

      <section className={styles.panel} aria-labelledby="insights-heading">
        <div className={styles.panelHead}>
          <h2 id="insights-heading" style={{ margin: 0 }}>Portfolio signals</h2>
          <span className={styles.synthTag}>Heuristic · synthetic demo</span>
        </div>
        <div className={styles.insightGrid}>
          {data.insights.map((insight, i) => (
            <div key={i} className={styles.insightCard} data-tone={insight.tone}>
              <Icon name={toneIcon[insight.tone]} size={16} />
              <div>
                <p className={styles.insightTitle}>{insight.title}</p>
                <p className={styles.muted}>{insight.detail}</p>
              </div>
            </div>
          ))}
        </div>
        <p className={styles.synthNote}>
          Signals are computed from case amount, age, stage and due dates in this workspace. They are a
          demonstration heuristic, not a credit score, ML model, or automated lending decision.
        </p>
      </section>

      <div className={styles.panelGrid}>
        <section className={styles.panel} aria-labelledby="pipeline-heading">
          <h2 id="pipeline-heading">Pipeline by stage</h2>
          <div className={styles.reportRows}>
            {Object.entries(stageLabels).map(([stage, label]) => {
              const count = data.stages[stage] ?? 0;
              return (
                <div key={stage}>
                  <span>{label}</span>
                  <meter min={0} max={Math.max(kpis.total, 1)} value={count} aria-label={`${label} cases`} />
                  <strong>{count}</strong>
                  {canDrill && <Link href={`/app/${slug}/cases?stage=${stage}`}>View</Link>}
                </div>
              );
            })}
          </div>
        </section>

        <section className={styles.panel} aria-labelledby="ageing-heading">
          <h2 id="ageing-heading">Case ageing by stage</h2>
          {data.ageing.length ? (
            <ul className={styles.ageingList}>
              {data.ageing.map((a) => (
                <li key={a.stage}>
                  <div>
                    <p className={styles.ageingStage}>{stageLabels[a.stage as keyof typeof stageLabels] ?? a.stage}</p>
                    <p className={styles.muted}>{a.openCount} open · oldest {a.oldestDays}d</p>
                  </div>
                  <span className={styles.ageingDays} data-tone={a.avgDaysInStage >= 5 ? 'warn' : undefined}>
                    {a.avgDaysInStage}d<small>avg</small>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.muted}>No open cases in the current sample.</p>
          )}
        </section>
      </div>

      <section className={styles.panel} aria-labelledby="activity-heading">
        <div className={styles.panelHead}>
          <h2 id="activity-heading" style={{ margin: 0 }}>Activity · last 14 days</h2>
          <span className={styles.muted} style={{ fontSize: 'var(--text-xs)' }}>{kpis.activity7d} events this week · {data.eventsConsidered} recent events analysed</span>
        </div>
        <div className={styles.barChart} role="img" aria-label={`Daily workspace activity over the last 14 days, ${kpis.activity7d} events in the last 7 days`}>
          {data.throughput.map((d) => (
            <div key={d.day} className={styles.barCol} title={`${d.label}: ${d.count} event${d.count === 1 ? '' : 's'}`}>
              <div className={styles.barTrack}>
                <div className={styles.bar} style={{ height: `${Math.round((d.count / peakThroughput) * 100)}%` }} data-empty={d.count === 0 ? 'true' : undefined} />
              </div>
              <span className={styles.barLabel}>{d.label.split(' ')[0]}</span>
            </div>
          ))}
        </div>
      </section>

      {data.priority && data.priority.length > 0 && (
        <section className={styles.panel} aria-labelledby="priority-heading">
          <div className={styles.panelHead}>
            <h2 id="priority-heading" style={{ margin: 0 }}>Suggested review order</h2>
            <span className={styles.synthTag}>Heuristic · synthetic demo</span>
          </div>
          <ol className={styles.priorityList}>
            {data.priority.map((p) => (
              <li key={p.caseRef} className={styles.priorityItem}>
                <span className={styles.scoreBadge} aria-label={`Priority score ${p.score}`}>{p.score}</span>
                <div className={styles.priorityMain}>
                  <p className={styles.priorityName}>
                    {canDrill ? <Link href={`/app/${slug}/cases/${p.caseRef}`}>{p.caseRef}</Link> : <strong>{p.caseRef}</strong>}
                    {' · '}{p.applicantName ?? 'Untitled case'}
                  </p>
                  <p className={styles.reasonRow}>
                    {p.reasons.map((reason) => <span key={reason} className={styles.reasonTag}>{reason}</span>)}
                  </p>
                </div>
                <span className={styles.priorityAmount}>{displayAmount(p.amountMinor)}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </>
  );
}
