'use client';

import { useActionState, useState } from 'react';
import type { CaseDetail } from '@/features/cases/http';
import { displayDate } from '@/features/cases/presentation';
import { reviewAction } from './review-actions';
import { ActionFeedback } from './case-form';
import styles from '../../workspace.module.css';

export const reviewReasons = {
  evidence_reviewed: 'Evidence reviewed', insufficient_evidence: 'Insufficient evidence',
  request_outside_sample_policy: 'Outside sample policy', review_outcome: 'Review outcome',
};

export function Review({ slug, item, retryKey }: { slug: string; item: CaseDetail; retryKey: string }) {
  const assess = item.actions.includes('saveAssessmentDraft');
  return <section className={styles.panel} aria-labelledby="review-heading">
    <h2 id="review-heading">Assessment & decision</h2>
    {item.decision && <div className={styles.handoff}>
      <strong>Simulated {item.decision.outcome === 'approved' ? 'approval' : 'decline'} recorded</strong>
      <p>{reviewReasons[item.decision.reason]}</p><p>{item.decision.rationale}</p>
      <small>{displayDate(item.decision.createdAt)}</small>
    </div>}
    {item.assessment && <div className={styles.assessment}>
      <h3>Recommendation · revision {item.assessment.revision}</h3>
      <p><strong>{item.assessment.outcome === 'approve' ? 'Recommend approval' : 'Recommend decline'}</strong> · {reviewReasons[item.assessment.reason]}</p>
      <p>{item.assessment.rationale}</p>
      <details><summary>Evidence used in this assessment</summary>
        {item.assessment.evidence.length ? <ul>{item.assessment.evidence.map((entry) => <li key={entry.id}>{entry.title} · v{entry.revision} · {entry.verifiedAt ? 'Verified' : 'Unverified'}</li>)}</ul>
          : <p>No documents available at submission.</p>}
      </details>
    </div>}
    {assess && <ReviewForm key={`assessment-${item.version}`} slug={slug} item={item} retryKey={`${retryKey}-draft`} intent="saveAssessmentDraft" />}
    {item.actions.includes('submitAssessment') && item.assessmentDraft && <ReviewForm key={`submit-${item.version}`} slug={slug} item={item} retryKey={`${retryKey}-submit`} intent="submitAssessment" />}
    {item.actions.includes('claimDecision') && <ReviewForm slug={slug} item={item} retryKey={`${retryKey}-claim`} intent="claimDecision" />}
    {item.actions.includes('recordDecision') && <ReviewForm slug={slug} item={item} retryKey={`${retryKey}-decision`} intent="recordDecision" />}
    {item.actions.includes('returnForReassessment') && <details className={styles.document}><summary>Return to analyst for reassessment</summary>
      <ReviewForm slug={slug} item={item} retryKey={`${retryKey}-return`} intent="returnForReassessment" /></details>}
    {!item.assessment && !assess && <p className={styles.muted}>An assigned analyst will prepare the recommendation after reviewing the evidence.</p>}
  </section>;
}

function ReviewForm({ slug, item, retryKey, intent }: { slug: string; item: CaseDetail; retryKey: string; intent: string }) {
  const [state, action, pending] = useActionState(reviewAction.bind(null, slug, item.caseRef, item.version), { message: '' });
  const isDecision = intent === 'recordDecision';
  const defaultOutcome = isDecision
    ? (item.assessment?.outcome ?? 'approve')
    : (item.assessmentDraft?.outcome ?? 'approve');
  const defaultReason = isDecision
    ? (item.assessment?.reason ?? 'evidence_reviewed')
    : (item.assessmentDraft?.reason ?? 'evidence_reviewed');
  const [values, setValues] = useState({ outcome: defaultOutcome, reason: defaultReason, rationale: item.assessmentDraft?.rationale ?? '' });
  const [key, setKey] = useState(retryKey);
  const isReturn = intent === 'returnForReassessment';
  const fields = isDecision || intent === 'saveAssessmentDraft';
  const fieldError = (field: string) => state.fields?.[`payload.${field}`]?.[0];
  const labels: Record<string, string> = {
    saveAssessmentDraft: 'Save assessment', submitAssessment: 'Submit recommendation', claimDecision: 'Claim decision', recordDecision: 'Record simulated decision', returnForReassessment: 'Return for reassessment',
  };
  function edit(field: string, value: string) {
    setValues((previous) => ({ ...previous, [field]: value }));
    setKey(crypto.randomUUID());
  }
  return <form action={action} className="form-stack">
    <input type="hidden" name="retryKey" value={key} />
    <input type="hidden" name="intent" value={intent} />
    {fields && <div className={styles.fields}>
      <label>{isDecision ? 'Decision outcome' : 'Recommendation'}<select name="outcome" value={isDecision ? values.outcome === 'approve' ? 'approved' : 'declined' : values.outcome}
        onChange={(event) => { const approval = ['approve', 'approved'].includes(event.target.value); setValues((previous) => ({ ...previous, outcome: approval ? 'approve' : 'decline', reason: approval ? 'evidence_reviewed' : 'review_outcome' })); setKey(crypto.randomUUID()); }}>
        <option value={isDecision ? 'approved' : 'approve'}>{isDecision ? 'Approve (simulated)' : 'Recommend approval'}</option>
        <option value={isDecision ? 'declined' : 'decline'}>{isDecision ? 'Decline (simulated)' : 'Recommend decline'}</option>
      </select></label>
      <label>Reason<select name="reason" value={values.reason} onChange={(event) => edit('reason', event.target.value)}>
        {Object.entries(reviewReasons).filter(([reason]) => values.outcome === 'approve' ? reason === 'evidence_reviewed' : reason !== 'evidence_reviewed').map(([reason, label]) => <option key={reason} value={reason}>{label}</option>)}
      </select></label>
    </div>}
    {(fields || isReturn) && <label>{isReturn ? 'Reassessment instructions' : 'Review rationale'}<textarea rows={4} name="rationale" required minLength={20} maxLength={2000} value={values.rationale}
      aria-invalid={!!fieldError('rationale')} aria-describedby={fieldError('rationale') ? `${intent}-rationale-error` : undefined}
      onChange={(event) => edit('rationale', event.target.value)} />
      {fieldError('rationale') && <span id={`${intent}-rationale-error`} className="field-error">{fieldError('rationale')}</span>}</label>}
    {intent === 'submitAssessment' && <p className={styles.muted}>Submitting freezes the saved assessment and current evidence versions for an independent decision.</p>}
    <ActionFeedback state={state} />
    <button className="button" disabled={pending}>{pending ? 'Saving…' : labels[intent]}</button>
  </form>;
}
