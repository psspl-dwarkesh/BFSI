import Link from 'next/link';
import { notFound } from 'next/navigation';
import { caseRef, readCase, workspaceSlug, type CaseDetail } from '@/features/cases/http';
import { decimalAmount, displayAmount, displayDate, nextSteps, stageLabels } from '@/features/cases/presentation';
import { requireWorkspace } from '@/features/workspaces/access';
import { PageHeader } from '../../page-header';
import { CaseForm, ClaimForm } from '../case-form';
import { CaseToolbar } from '../case-brief-drawer';
import { Evidence } from '../evidence';
import { Review } from '../review';
import styles from '../../../workspace.module.css';

const eventLabels: Record<CaseDetail['activity'][number]['action'], string> = {
  createCase: 'Draft created', saveDraft: 'Draft saved', submitIntake: 'Submitted for review', claimCase: 'Case claimed',
  addEvidence: 'Document version added', requestEvidence: 'Evidence requested', verifyEvidence: 'Document verified', resubmitEvidence: 'Evidence resubmitted',
  saveAssessmentDraft: 'Assessment draft saved', submitAssessment: 'Recommendation submitted', claimDecision: 'Decision claimed', returnForReassessment: 'Returned for reassessment', recordDecision: 'Simulated decision recorded',
};

const tabs = [
  ['all', 'All sections'],
  ['overview', 'Overview'],
  ['evidence', 'Evidence'],
  ['review', 'Assessment & decision'],
  ['activity', 'Activity'],
] as const;

export async function generateMetadata({ params }: { params: Promise<{ slug: string; caseRef: string }> }) {
  const { caseRef: reference } = await params;
  return { title: `${caseRef.safeParse(reference).success ? reference : 'Case'} | Casefile` };
}

export default async function CasePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; caseRef: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { slug, caseRef: reference } = await params;
  if (!workspaceSlug.safeParse(slug).success || !caseRef.safeParse(reference).success) notFound();
  const queue = `/app/${slug}/cases`;
  const { db, membership } = await requireWorkspace(slug, `${queue}/${reference}`);
  const item = await readCase(db, slug, reference);
  if (item instanceof Response && item.status === 404) notFound();
  if (item instanceof Response) throw new Error('Case unavailable');

  const query = await searchParams;
  const activeTab = tabs.some(([id]) => id === query.tab) ? (query.tab as (typeof tabs)[number][0]) : 'all';
  const showOverview = activeTab === 'all' || activeTab === 'overview';
  const showEvidence = activeTab === 'all' || activeTab === 'evidence';
  const showReview = activeTab === 'all' || activeTab === 'review';
  const showActivity = activeTab === 'all' || activeTab === 'activity';
  const verifiedCount = ['registration', 'inventory'].filter(
    (slot) => item.evidence.find((e) => e.slot === slot)?.verifiedAt,
  ).length;

  return (
    <>
      <Link className={styles.back} href={queue}>← Case queue</Link>
      <PageHeader
        eyebrow={<>{membership.name} · <span className={styles.caseRefToken}>{item.caseRef}</span></>}
        title={item.applicantName ?? 'Untitled case'}
        subtitle={`Working capital · Updated ${displayDate(item.updatedAt)}`}
        right={(
          <div className={styles.actions}>
            <span className={styles.status} data-stage={item.stage}>{stageLabels[item.stage]}</span>
            <CaseToolbar item={item} workspaceName={membership.name} />
          </div>
        )}
      />

      <div className={styles.keyStrip} aria-label="Case summary">
        <div className={styles.keyField}>
          <span className={styles.keyLabel}>Request amount</span>
          <span className={styles.keyValue}>{displayAmount(item.amountMinor)}</span>
        </div>
        <div className={styles.keyField}>
          <span className={styles.keyLabel}>Next action</span>
          <span className={styles.keyValue}>{nextSteps[item.stage]}</span>
        </div>
        <div className={styles.keyField}>
          <span className={styles.keyLabel}>Evidence verified</span>
          <span className={styles.keyValue}>{verifiedCount} of 2</span>
        </div>
        <div className={styles.keyField}>
          <span className={styles.keyLabel}>Deadline</span>
          <span className={styles.keyValue}>{item.dueAt ? displayDate(item.dueAt) : 'No active SLA'}</span>
        </div>
        <div className={styles.keyField}>
          <span className={styles.keyLabel}>Revision</span>
          <span className={styles.keyValue}>v{item.version}</span>
        </div>
      </div>

      <nav className={styles.tabs} aria-label="Case sections">
        {tabs.map(([id, label]) => {
          const count = id === 'evidence' ? item.evidence.length : id === 'activity' ? item.activity.length : undefined;
          const href = id === 'all' ? `${queue}/${reference}` : `${queue}/${reference}?tab=${id}`;
          return (
            <Link key={id} href={href} className={styles.tab} aria-current={activeTab === id ? 'page' : undefined}>
              {label}
              {count !== undefined && <span className={styles.tabCount}>{count}</span>}
            </Link>
          );
        })}
      </nav>

      <div className={activeTab === 'all' ? styles.caseLayout : undefined}>
        <div>
          {showOverview && (
            <section className={styles.panel} aria-labelledby="detail-heading">
              <h2 id="detail-heading">Case details</h2>
              <div className={styles.handoff}><p><strong>Next action</strong> · {nextSteps[item.stage]}</p>
                {item.dueAt && <p className={styles.muted}>Due {displayDate(item.dueAt)}</p>}
                <Link href={`${queue}/${reference}?tab=evidence#evidence-heading`}>Open evidence checklist</Link>
                {item.actions.includes('claimCase') && <ClaimForm key={item.version} slug={slug} reference={reference}
                  version={item.version} retryKey={crypto.randomUUID()} />}
              </div>
              {item.actions.includes('saveDraft') ? <CaseForm key={reference} slug={slug} reference={reference} version={item.version}
                retryKey={crypto.randomUUID()} values={{ name: item.applicantName ?? '', amount: decimalAmount(item.amountMinor), purpose: item.purpose ?? '' }} />
                : <dl className={styles.details}>
                  <div><dt>Request amount</dt><dd>{displayAmount(item.amountMinor)}</dd></div>
                  <div><dt>Purpose</dt><dd>{item.purpose ?? 'Purpose pending'}</dd></div>
                </dl>}
            </section>
          )}
          {showEvidence && (
            <div className={styles.evidenceSection}>
              <Evidence key={item.version} slug={slug} item={item} retryKey={crypto.randomUUID()} />
            </div>
          )}
          {showReview && (
            <div className={styles.evidenceSection}>
              <Review key={item.version} slug={slug} item={item} retryKey={crypto.randomUUID()} />
            </div>
          )}
        </div>

        {showActivity && (
          <aside className={styles.panel} aria-labelledby="activity-heading">
            <h2 id="activity-heading">Recent activity</h2>
            {item.activity.length ? <ol className={styles.activity}>
              {item.activity.map((event) => <li key={event.id}>
                <strong>{eventLabels[event.action]}</strong>
                <span><time dateTime={event.createdAt}>{displayDate(event.createdAt)}</time>{event.performedByViewer && ' · You'}</span>
                {event.note && <p>{event.note}</p>}
              </li>)}
            </ol> : <p className={styles.muted}>No activity recorded yet.</p>}
          </aside>
        )}
      </div>
    </>
  );
}
