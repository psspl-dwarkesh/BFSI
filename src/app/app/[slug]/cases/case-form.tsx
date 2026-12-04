'use client';

import { useActionState, useState } from 'react';
import { useRouter } from 'next/navigation';
import { caseAction, type ActionState } from './actions';
import styles from '../../workspace.module.css';

const initial: ActionState = { message: '' };
type Fields = { name: string; amount: string; purpose: string };

export function CaseForm({ slug, reference, version, retryKey, values }: {
  slug: string; reference: string | null; version: number | null; retryKey: string; values: Fields;
}) {
  const [fields, setFields] = useState(values);
  const [key, setKey] = useState(retryKey);
  const [state, action, pending] = useActionState(caseAction.bind(null, slug, reference, version), initial);
  // The form stays mounted across version bumps (keyed by reference in the page) so the "Draft saved."
  // confirmation survives revalidation. Suffixing the idempotency key with the current version keeps
  // the next distinct command (e.g. submit after save) from reusing a spent key.
  const submitKey = `${key}-v${version ?? 0}`;
  const isNew = reference === null;
  const dirty = (Object.keys(fields) as (keyof Fields)[]).some((field) => fields[field] !== values[field]);
  const complete = Object.values(values).every(Boolean);
  const error = (field: string) => state.fields?.[`payload.${field}`]?.[0];

  function update(field: keyof Fields, value: string) {
    setFields((current) => ({ ...current, [field]: value }));
    setKey(crypto.randomUUID());
  }

  return (
    <form action={action} className="form-stack">
      <input type="hidden" name="retryKey" value={submitKey} />
      <div className={styles.fields}>
        <label>Applicant or business name<input name="name" value={fields.name} minLength={2} maxLength={120}
          onChange={(event) => update('name', event.target.value)} aria-invalid={!!error('applicantName')}
          aria-describedby={error('applicantName') ? 'name-error' : undefined} />
          {error('applicantName') && <span id="name-error" className="field-error">{error('applicantName')}</span>}</label>
        <label>Request amount in rupees<input name="amount" inputMode="decimal" value={fields.amount} maxLength={11}
          onChange={(event) => update('amount', event.target.value)} aria-invalid={!!error('amountMinor')}
          aria-describedby={error('amountMinor') ? 'amount-error' : 'amount-hint'} />
          {error('amountMinor') ? <span id="amount-error" className="field-error">{error('amountMinor')}</span>
            : <span id="amount-hint" className={styles.muted}>Example 1800000.00. Maximum 1,00,00,000.</span>}</label>
      </div>
      <label>Purpose<textarea name="purpose" rows={4} minLength={10} maxLength={1000} value={fields.purpose}
        onChange={(event) => update('purpose', event.target.value)} aria-invalid={!!error('purpose')}
        aria-describedby={error('purpose') ? 'purpose-error' : undefined} />
        {error('purpose') && <span id="purpose-error" className="field-error">{error('purpose')}</span>}</label>
      <ActionFeedback state={state} />
      {!isNew && (dirty || !complete) && <p className={styles.muted}>Save the applicant, amount and purpose before submitting for review.</p>}
      <div className={styles.actions}>
        <button className="button" name="intent" value="saveDraft" disabled={pending || (!isNew && !dirty)}>
          {pending ? 'Working…' : isNew ? 'Create draft' : 'Save draft'}
        </button>
        {!isNew && <button className="button secondary" name="intent" value="submitIntake" disabled={pending || dirty || !complete}>
          Submit for review
        </button>}
      </div>
    </form>
  );
}

export function ClaimForm({ slug, reference, version, retryKey }: { slug: string; reference: string; version: number; retryKey: string }) {
  const [state, action, pending] = useActionState(caseAction.bind(null, slug, reference, version), initial);
  return <form action={action} className="form-stack">
    <input type="hidden" name="retryKey" value={retryKey} />
    <ActionFeedback state={state} />
    <button className="button" name="intent" value="claimCase" disabled={pending}>{pending ? 'Claiming…' : 'Claim case'}</button>
  </form>;
}

export function ActionFeedback({ state }: { state: ActionState }) {
  const router = useRouter();
  if (!state.message) return null;
  if (state.saved) return <p role="status">{state.message}</p>;
  return <div className="form-error" role="alert">{state.message}
    {state.conflict && <button className="button secondary" type="button" onClick={() => router.refresh()}>Load latest case</button>}
  </div>;
}
