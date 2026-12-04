'use client';

import { useActionState, useState } from 'react';
import type { CaseDetail } from '@/features/cases/http';
import { displayDate } from '@/features/cases/presentation';
import { evidenceAction } from './evidence-actions';
import { ActionFeedback } from './case-form';
import styles from '../../workspace.module.css';

const slots = [{ code: 'registration', label: 'Business registration' }, { code: 'inventory', label: 'Inventory statement' }] as const;

export function Evidence({ slug, item, retryKey }: { slug: string; item: CaseDetail; retryKey: string }) {
  return <section className={styles.panel} aria-labelledby="evidence-heading">
    <h2 id="evidence-heading">Evidence checklist</h2>
    <p className={styles.muted}>Sample document text · Add fictional records for this demonstration.</p>
    {item.evidenceRequest && <div className={styles.handoff}>
      <strong>Replacement requested · {slots.find((slot) => slot.code === item.evidenceRequest?.slot)?.label}</strong>
      <p>{item.evidenceRequest.reason}</p>
    </div>}
    {slots.map((slot) => {
      const versions = item.evidence.filter((entry) => entry.slot === slot.code);
      const latest = versions[0];
      return <div key={slot.code} data-slot={slot.code} tabIndex={-1} className={styles.evidenceItem}>
        <h3>{slot.label}</h3>
        <p className={styles.muted}>{latest ? latest.verifiedAt ? 'Current version verified' : 'Awaiting review' : 'No document added'}</p>
        {versions.map((entry, index) => <details key={entry.id} className={styles.document}>
          <summary>{entry.title} · v{entry.revision}{index === 0 ? ' · Current' : ' · Earlier version'}</summary>
          <p className={styles.muted}>Added {displayDate(entry.createdAt)}{entry.verifiedAt && ` · Verified ${displayDate(entry.verifiedAt)}`}</p>
          <pre>{entry.content}</pre>
        </details>)}
        {latest && !latest.verifiedAt && item.actions.includes('verifyEvidence') && <EvidenceForm slug={slug} item={item}
          retryKey={`${retryKey}-${slot.code}-verify`} intent="verifyEvidence" evidenceId={latest.id} label={`Verify current ${slot.label.toLowerCase()}`} />}
      </div>;
    })}
    {item.actions.includes('addEvidence') && <details className={styles.document}>
      <summary>Add a document version</summary>
      <EvidenceForm slug={slug} item={item} retryKey={`${retryKey}-add`} intent="addEvidence" label="Save document version" />
    </details>}
    {item.actions.includes('requestEvidence') && <details className={styles.document}>
      <summary>Request missing or updated evidence</summary>
      <EvidenceForm slug={slug} item={item} retryKey={`${retryKey}-request`} intent="requestEvidence" label="Send to intake" />
    </details>}
    {item.actions.includes('resubmitEvidence') && <EvidenceForm slug={slug} item={item}
      retryKey={`${retryKey}-resubmit`} intent="resubmitEvidence" label="Resubmit for review" />}
  </section>;
}

function EvidenceForm({ slug, item, retryKey, intent, label, evidenceId }: {
  slug: string; item: CaseDetail; retryKey: string; intent: string; label: string; evidenceId?: string;
}) {
  const [state, action, pending] = useActionState(evidenceAction.bind(null, slug, item.caseRef, item.version), { message: '' });
  const [key, setKey] = useState(retryKey);
  const [values, setValues] = useState({ slot: item.evidenceRequest?.slot ?? 'registration', title: '', content: '', reason: '' });
  const editable = intent === 'addEvidence' || intent === 'requestEvidence';
  const options = item.evidenceRequest && intent === 'addEvidence' ? slots.filter((slot) => slot.code === item.evidenceRequest?.slot) : slots;
  const fieldError = (field: string) => state.fields?.[`payload.${field}`]?.[0];
  function change(name: string, value: string) {
    setValues((previous) => ({ ...previous, [name]: value }));
    setKey(crypto.randomUUID());
  }
  return <form action={action} className="form-stack">
    <input type="hidden" name="retryKey" value={key} />
    <input type="hidden" name="intent" value={intent} />
    {evidenceId && <input type="hidden" name="evidenceId" value={evidenceId} />}
    {editable && <label>Checklist item<select name="slot" value={values.slot} onChange={(event) => change('slot', event.target.value)}>
      {options.map((slot) => <option key={slot.code} value={slot.code}>{slot.label}</option>)}
    </select></label>}
    {intent === 'addEvidence' && <>
      <label>Document title<input name="title" required minLength={2} maxLength={120} value={values.title}
        aria-invalid={!!fieldError('title')} aria-describedby={fieldError('title') ? `${intent}-title-error` : undefined}
        onChange={(event) => change('title', event.target.value)} />
        {fieldError('title') && <span id={`${intent}-title-error`} className="field-error">{fieldError('title')}</span>}</label>
      <label>Sample document text<textarea name="content" rows={5} required minLength={20} maxLength={4000} value={values.content}
        aria-invalid={!!fieldError('content')} aria-describedby={fieldError('content') ? `${intent}-content-error` : undefined}
        onChange={(event) => change('content', event.target.value)} />
        {fieldError('content') && <span id={`${intent}-content-error`} className="field-error">{fieldError('content')}</span>}</label>
    </>}
    {intent === 'requestEvidence' && <label>What needs to be supplied?<textarea name="reason" required rows={3} minLength={20} maxLength={2000}
      value={values.reason} aria-invalid={!!fieldError('reason')} aria-describedby={fieldError('reason') ? `${intent}-reason-error` : undefined}
      onChange={(event) => change('reason', event.target.value)} />
      {fieldError('reason') && <span id={`${intent}-reason-error`} className="field-error">{fieldError('reason')}</span>}</label>}
    <ActionFeedback state={state} />
    <button className="button secondary" disabled={pending}>{pending ? 'Saving…' : label}</button>
  </form>;
}
