'use client';

import { useActionState, useState } from 'react';
import { Alert } from '@/ui/Alert';
import { Input, Select, Textarea } from '@/ui/Form';
import { SubmitButton } from '@/ui/SubmitButton';
import { adjudicateClaim } from './actions';

/**
 * Record a decision: approve the payable, or (only for a claim under assessment) recommend a rejection or reduction.
 * A claim still in validation can only be approved here; an adverse recommendation waits for assessment.
 */
export function AdjudicateForm({ claimNo, suggestedRupees, allowAdverse }: { claimNo: string; suggestedRupees: string; allowAdverse: boolean }) {
  const [error, submit, pending] = useActionState(adjudicateClaim, null);
  const [mode, setMode] = useState<'approve' | 'reject' | 'reduce'>('approve');
  const adverse = mode === 'reject' || mode === 'reduce';

  return (
    <details className="pg-stack pg-stack--tight">
      <summary className="pg-small">Record a decision</summary>
      <form action={submit} className="pg-stack pg-stack--tight" style={{ marginTop: 'var(--space-2)' }}>
        <input type="hidden" name="claimNo" value={claimNo} />
        {error ? <Alert tone="critical" role="alert" compact>{error}</Alert> : null}
        {allowAdverse ? (
          <Select name="mode" label="Decision" value={mode} required onChange={(e) => setMode(e.target.value as typeof mode)}>
            <option value="approve">Approve the payable</option>
            <option value="reduce">Recommend a reduction</option>
            <option value="reject">Recommend a rejection</option>
          </Select>
        ) : (
          <>
            <input type="hidden" name="mode" value="approve" />
            <p className="pg-small pg-muted">This claim is still in validation, so it can only be approved here. A reduction or rejection is recommended once it is under assessment.</p>
          </>
        )}
        {mode !== 'reject' ? (
          <Input
            type="number" name="amount" label={mode === 'approve' ? 'Approved amount (optional)' : 'Reduced payable'} prefix="₹"
            min={0} step="0.01" defaultValue={mode === 'approve' ? suggestedRupees : undefined}
            hint={mode === 'approve' ? 'Leave blank to approve the assessed payable.' : undefined}
          />
        ) : null}
        {adverse ? (
          <>
            <Input name="clause" label="Policy clause" required maxLength={120} placeholder="e.g. 3.2(a)" />
            <Input name="reasonCode" label="Reason code" required maxLength={60} placeholder="e.g. EXCESSIVE_VS_BENCHMARK" />
          </>
        ) : null}
        <Textarea
          name="rationale" label="Rationale" required rows={3}
          minLength={adverse ? 20 : 10}
          hint={adverse ? 'At least a couple of sentences. The committee and the customer will read it.' : 'At least a sentence.'}
        />
        <div className="pg-actions">
          <SubmitButton variant={adverse ? 'secondary' : 'primary'} pendingLabel="Saving…" disabled={pending}>
            {mode === 'approve' ? 'Approve' : mode === 'reduce' ? 'Recommend reduction' : 'Recommend rejection'}
          </SubmitButton>
        </div>
      </form>
    </details>
  );
}
