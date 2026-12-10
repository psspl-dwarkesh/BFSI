'use client';

// C8/O2: an independent reviewer answers one deduction dispute. Shows a reason-to-outcome form; the amount field
// appears only for a partial refund. A reviewer who decided the claim is refused on the server.
import { useActionState, useState } from 'react';
import { Alert, Button, Input, Select, Textarea } from '@/ui';
import { resolveDisputeAction } from './actions';

export function ResolveDisputeForm({ claimNo, disputeId }: { claimNo: string; disputeId: string }) {
  const [error, action, pending] = useActionState(resolveDisputeAction, null);
  const [outcome, setOutcome] = useState('upheld');

  return (
    <form action={action} className="pg-stack pg-stack--tight">
      <input type="hidden" name="claimNo" value={claimNo} />
      <input type="hidden" name="disputeId" value={disputeId} />
      <Select name="outcome" label="Outcome" value={outcome} onChange={(e) => setOutcome(e.target.value)}>
        <option value="upheld">Deduction stands</option>
        <option value="overturned">Refund in full</option>
        <option value="partly_overturned">Refund in part</option>
      </Select>
      {outcome === 'partly_overturned' ? <Input name="revisedRupees" label="Refund amount (₹)" inputMode="decimal" placeholder="e.g. 1500" /> : null}
      <Textarea name="response" label="Answer for the customer" rows={3} maxLength={2000} required
        placeholder="Plain words the customer will read, e.g. The prescribed medicine is covered, so we are refunding it." />
      {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
      <Button type="submit" variant="primary" size="sm" icon="check" disabled={pending}>Send answer</Button>
    </form>
  );
}
