'use client';

import { useActionState, useState } from 'react';
import { Alert } from '@/ui/Alert';
import { Input, Select, Textarea } from '@/ui/Form';
import { SubmitButton } from '@/ui/SubmitButton';
import { moDecideAction } from './actions';

/** Decide a referred cashless pre-authorisation. Denial is only ever a recommendation reviewed by a manager. */
export function MoDecideForm({ requestNo, suggestedRupees }: { requestNo: string; suggestedRupees: string }) {
  const [error, submit] = useActionState(moDecideAction, null);
  const [action, setAction] = useState<'approve' | 'query' | 'recommend_denial'>('approve');
  return (
    <details>
      <summary className="pg-small">Decide this request</summary>
      <form action={submit} className="pg-stack pg-stack--tight" style={{ marginTop: 'var(--space-2)' }}>
        <input type="hidden" name="requestNo" value={requestNo} />
        {error ? <Alert tone="critical" role="alert" compact>{error}</Alert> : null}
        <Select name="action" label="Decision" value={action} required onChange={(e) => setAction(e.target.value as typeof action)}>
          <option value="approve">Authorise</option>
          <option value="query">Raise a query to the hospital</option>
          <option value="recommend_denial">Recommend denial</option>
        </Select>
        {action === 'approve' ? (
          <>
            <Input type="number" name="approved" label="Authorised amount" prefix="₹" required min={0} step="0.01" defaultValue={suggestedRupees} />
            <Input type="number" name="customerShare" label="Customer share (optional)" prefix="₹" min={0} step="0.01" />
          </>
        ) : null}
        {action === 'recommend_denial' ? <Input name="clause" label="Policy clause" required maxLength={120} placeholder="e.g. 4.1" /> : null}
        <Textarea name="note" label={action === 'query' ? 'Question to the hospital' : 'Clinical reasoning'} required rows={3} minLength={10} />
        <div className="pg-actions">
          <SubmitButton variant={action === 'approve' ? 'primary' : 'secondary'} pendingLabel="Saving…">
            {action === 'approve' ? 'Authorise' : action === 'query' ? 'Send query' : 'Recommend denial'}
          </SubmitButton>
        </div>
      </form>
    </details>
  );
}
