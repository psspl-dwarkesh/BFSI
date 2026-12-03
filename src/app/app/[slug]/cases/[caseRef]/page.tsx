import Link from 'next/link';
import { notFound } from 'next/navigation';
import { caseRef, readCase, workspaceSlug, type CaseDetail } from '@/features/cases/http';
import { decimalAmount, displayAmount, displayDate, nextSteps, stageLabels } from '@/features/cases/presentation';
import { requireWorkspace } from '@/features/workspaces/access';
import { CaseForm, ClaimForm } from '../case-form';
import { Evidence } from '../evidence';
import { Review } from '../review';
import styles from '../../../workspace.module.css';

const eventLabels: Record<CaseDetail['activity'][number]['action'], string> = {
  createCase: 'Draft created', saveDraft: 'Draft saved', submitIntake: 'Submitted for review', claimCase: 'Case claimed',
  addEvidence: 'Document version added', requestEvidence: 'Evidence requested', verifyEvidence: 'Document verified', resubmitEvidence: 'Evidence resubmitted',
  saveAssessmentDraft: 'Assessment draft saved', submitAssessment: 'Recommendation submitted', claimDecision: 'Decision claimed', returnForReassessment: 'Returned for reassessment', recordDecision: 'Simulated decision recorded',
};

export async function generateMetadata({ params }: { params: Promise<{ slug: string; caseRef: string }> }) {
  const { caseRef: reference } = await params;
  return { title: `${caseRef.safeParse(reference).success ? reference : 'Case'} | Casefile` };
}

export default async function CasePage({ params }: { params: Promise<{ slug: string; caseRef: string }> }) {
  const { slug, caseRef: reference } = await params;
  if (!workspaceSlug.safeParse(slug).success || !caseRef.safeParse(reference).success) notFound();
  const queue = `/app/${slug}/cases`;
  const { db, membership } = await requireWorkspace(slug, `${queue}/${reference}`);
  const item = await readCase(db, slug, reference);
  if (item instanceof Response && item.status === 404) notFound();
  if (item instanceof Response) throw new Error('Case unavailable');
  return (
    <>
      <Link className={styles.back} href={queue}>← Case queue</Link>
      <div className={styles.heading}>
        <div><p className={styles.context}>{membership.name} · <span className={styles.caseRefToken}>{item.caseRef}</span></p><h1>{item.applicantName ?? 'Untitled case'}</h1>
          <p className={styles.muted}>Working capital · Updated {displayDate(item.updatedAt)}</p></div>
        <span className={styles.status} data-stage={item.stage}>{stageLabels[item.stage]}</span>
      </div>
      <div className={styles.caseLayout}>
        <div>
        <section className={styles.panel} aria-labelledby="detail-heading">
          <h2 id="detail-heading">Case details</h2>
          <div className={styles.handoff}><p><strong>Next action</strong> · {nextSteps[item.stage]}</p>
            {item.dueAt && <p className={styles.muted}>Due {displayDate(item.dueAt)}</p>}
            <a href="#evidence-heading">Open evidence checklist</a>
            {item.actions.includes('claimCase') && <ClaimForm key={item.version} slug={slug} reference={reference}
              version={item.version} retryKey={crypto.randomUUID()} />}
          </div>
          {item.actions.includes('saveDraft') ? <CaseForm key={item.version} slug={slug} reference={reference} version={item.version}
            retryKey={crypto.randomUUID()} values={{ name: item.applicantName ?? '', amount: decimalAmount(item.amountMinor), purpose: item.purpose ?? '' }} />
            : <dl className={styles.details}>
              <div><dt>Request amount</dt><dd>{displayAmount(item.amountMinor)}</dd></div>
              <div><dt>Purpose</dt><dd>{item.purpose ?? 'Purpose pending'}</dd></div>
            </dl>}
        </section>
        <div className={styles.evidenceSection}>
          <Evidence key={item.version} slug={slug} item={item} retryKey={crypto.randomUUID()} />
        </div>
        <div className={styles.evidenceSection}>
          <Review key={item.version} slug={slug} item={item} retryKey={crypto.randomUUID()} />
        </div>
        </div>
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
      </div>
    </>
  );
}
