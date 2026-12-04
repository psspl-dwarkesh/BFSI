'use client';

import { useActionState } from 'react';
import { Alert, Input, Select, SubmitButton, Textarea } from '@/ui';
import { addFindingAction, recordOutcomeAction } from './actions';

export function CaseActions({ caseNo }: { caseNo: string }) {
  const [findingError, addFinding] = useActionState(addFindingAction, null);
  const [outcomeError, recordOutcome] = useActionState(recordOutcomeAction, null);
  return (
    <div className="pg-stack">
      <details className="pg-stack pg-stack--tight">
        <summary>Add a finding</summary>
        <form action={addFinding} className="pg-stack">
          {findingError ? <Alert tone="critical" role="alert">{findingError}</Alert> : null}
          <input type="hidden" name="caseNo" value={caseNo} />
          <Textarea name="text" label="Finding" required minLength={10} maxLength={4000} rows={3} placeholder="What you verified and what you concluded." />
          <Input name="costRupees" label="Field cost (optional)" type="number" min={0} step="1" inputMode="numeric" optional prefix="₹" placeholder="e.g. 1500" />
          <div className="pg-actions"><SubmitButton variant="secondary" icon="plus" pendingLabel="Adding…">Add finding</SubmitButton></div>
        </form>
      </details>
      <details className="pg-stack pg-stack--tight">
        <summary>Record the outcome</summary>
        <form action={recordOutcome} className="pg-stack">
          {outcomeError ? <Alert tone="critical" role="alert">{outcomeError}</Alert> : null}
          <input type="hidden" name="caseNo" value={caseNo} />
          <div className="pg-grid">
            <Select name="outcome" label="Outcome" required defaultValue="genuine">
              <option value="genuine">Genuine</option>
              <option value="suspected">Suspected</option>
              <option value="proven">Proven</option>
            </Select>
            <Input name="category" label="Fraud category" optional maxLength={120} placeholder="Required unless genuine" />
          </div>
          <Textarea name="note" label="Evidence summary" required minLength={20} maxLength={4000} rows={3} placeholder="Summarise the evidence behind the outcome (at least 20 characters)." />
          <details className="pg-stack pg-stack--tight">
            <summary>Confirm and record the outcome</summary>
            <p className="pg-small pg-muted">The outcome goes to a claims manager for four-eyes approval before the claim is decided.</p>
            <div className="pg-actions"><SubmitButton variant="primary" pendingLabel="Recording…">Record outcome</SubmitButton></div>
          </details>
        </form>
      </details>
    </div>
  );
}
