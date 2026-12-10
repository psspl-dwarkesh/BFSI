'use client';

import { useActionState, useState } from 'react';
import { Alert } from '@/ui/Alert';
import { Select, Textarea } from '@/ui/Form';
import { SubmitButton } from '@/ui/SubmitButton';
import { approveCaseOutcomeAction, recordCaseOutcomeAction } from './actions';
import { CASE_OUTCOME_LABELS, FRAUD_CATEGORY_LABELS } from '../labels';

/** The SIU investigator records the outcome of an open case from its field findings. */
export function RecordOutcomeForm({ caseNo }: { caseNo: string }) {
  const [error, submit] = useActionState(recordCaseOutcomeAction, null);
  const [outcome, setOutcome] = useState('genuine');
  return (
    <details>
      <summary className="pg-small">Record the outcome</summary>
      <form action={submit} className="pg-stack pg-stack--tight" style={{ marginTop: 'var(--space-2)' }}>
        <input type="hidden" name="caseNo" value={caseNo} />
        {error ? <Alert tone="critical" role="alert" compact>{error}</Alert> : null}
        <Select name="outcome" label="Outcome" value={outcome} required onChange={(e) => setOutcome(e.target.value)}>
          {Object.entries(CASE_OUTCOME_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
        {outcome !== 'genuine' ? (
          <Select name="category" label="Fraud category" required defaultValue="">
            <option value="" disabled>Choose a category</option>
            {Object.entries(FRAUD_CATEGORY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
        ) : null}
        <Textarea name="note" label="Evidence summary" required rows={3} minLength={20} hint="What the findings show. A claims manager reads this before approving." />
        <div className="pg-actions"><SubmitButton variant="primary" pendingLabel="Recording…">Record outcome</SubmitButton></div>
      </form>
    </details>
  );
}

/** A claims manager approves an outcome someone else recorded. The case closes and the claim goes back to assessment. */
export function ApproveOutcomeForm({ caseNo }: { caseNo: string }) {
  const [error, submit] = useActionState(approveCaseOutcomeAction, null);
  return (
    <details>
      <summary className="pg-small">Approve the outcome</summary>
      <form action={submit} className="pg-stack pg-stack--tight" style={{ marginTop: 'var(--space-2)' }}>
        <input type="hidden" name="caseNo" value={caseNo} />
        {error ? <Alert tone="critical" role="alert" compact>{error}</Alert> : null}
        <Textarea name="note" label="Approval note" required rows={2} minLength={10} hint="The claim then goes back to assessment. People decide it from there." />
        <div className="pg-actions"><SubmitButton variant="primary" pendingLabel="Approving…">Approve outcome</SubmitButton></div>
      </form>
    </details>
  );
}
