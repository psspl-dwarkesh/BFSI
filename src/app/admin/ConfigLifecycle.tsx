'use client';

import { useActionState } from 'react';
import { Alert, Input, SubmitButton } from '@/ui';
import { configLifecycleAction } from './actions';

type ConfigKind = 'rule_set' | 'threshold' | 'template';

/**
 * Lifecycle controls for a single configuration version. Buttons are shown only for the transitions valid from the
 * current state and for this person: the author never sees Approve on their own change (four-eyes), and withdraws
 * their own draft instead of rejecting it. The server re-checks the role, four-eyes and outer bounds, and a blocked
 * transition comes back as an inline error.
 */
export function ConfigLifecycle({ id, kind, state, mine }: { id: string; kind: ConfigKind; state: string; mine: boolean }) {
  const [error, submit] = useActionState(configLifecycleAction, null);

  const canTest = state === 'draft';
  const canApprove = state === 'tested' && !mine;
  const canSchedule = state === 'approved';
  const canReject = !mine && (state === 'draft' || state === 'tested' || state === 'approved');
  const canWithdraw = mine && (state === 'draft' || state === 'tested');
  const waiting = mine && state === 'tested';
  if (!canTest && !canApprove && !canSchedule && !canReject && !canWithdraw) return null;

  return (
    <form action={submit} className="pg-stack pg-stack--tight">
      {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
      {waiting ? <p className="pg-small pg-muted" role="status">Waiting for the claims manager to approve.</p> : null}
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      {canApprove || canReject || canWithdraw ? <Input name="note" label="Note" labelHidden placeholder="Note (optional)" maxLength={500} /> : null}
      {canSchedule ? <Input type="datetime-local" name="effectiveFrom" label="Goes live from" /> : null}
      <div className="pg-actions">
        {canTest ? <SubmitButton name="op" value="test" variant="secondary" size="sm" pendingLabel="Testing…">Run replay test</SubmitButton> : null}
        {canApprove ? <SubmitButton name="op" value="approve" variant="primary" size="sm" pendingLabel="Approving…">Approve</SubmitButton> : null}
        {canSchedule ? <SubmitButton name="op" value="schedule" variant="primary" size="sm" pendingLabel="Scheduling…">Schedule</SubmitButton> : null}
        {canReject ? <SubmitButton name="op" value="reject" variant="danger" size="sm" pendingLabel="Rejecting…">Reject</SubmitButton> : null}
        {canWithdraw ? <SubmitButton name="op" value="withdraw" variant="secondary" size="sm" pendingLabel="Withdrawing…">Withdraw draft</SubmitButton> : null}
      </div>
    </form>
  );
}
