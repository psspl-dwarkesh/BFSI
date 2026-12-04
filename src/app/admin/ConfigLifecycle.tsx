'use client';

import { useActionState } from 'react';
import { Alert, Input, SubmitButton } from '@/ui';
import { configLifecycleAction } from './actions';

type ConfigKind = 'rule_set' | 'threshold' | 'template';

/**
 * Lifecycle controls for a single configuration version. Buttons are shown only for the transitions valid from the
 * current state. Reject/approve carry an optional note; scheduling needs an effective-from time. The server re-checks
 * the role, four-eyes and outer bounds — a blocked transition comes back as an inline error.
 */
export function ConfigLifecycle({ id, kind, state }: { id: string; kind: ConfigKind; state: string }) {
  const [error, submit] = useActionState(configLifecycleAction, null);

  const canTest = state === 'draft';
  const canApprove = state === 'tested';
  const canSchedule = state === 'approved';
  const canReject = state === 'draft' || state === 'tested' || state === 'approved';
  if (!canTest && !canApprove && !canSchedule && !canReject) return null;

  return (
    <form action={submit} className="pg-stack pg-stack--tight">
      {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      {canApprove || canReject ? <Input name="note" label="Decision note" labelHidden placeholder="Note (optional)" maxLength={500} /> : null}
      {canSchedule ? <Input type="datetime-local" name="effectiveFrom" label="Effective from" /> : null}
      <div className="pg-actions">
        {canTest ? <SubmitButton name="op" value="test" variant="secondary" size="sm" pendingLabel="Testing…">Run replay test</SubmitButton> : null}
        {canApprove ? <SubmitButton name="op" value="approve" variant="primary" size="sm" pendingLabel="Approving…">Approve</SubmitButton> : null}
        {canSchedule ? <SubmitButton name="op" value="schedule" variant="primary" size="sm" pendingLabel="Scheduling…">Schedule</SubmitButton> : null}
        {canReject ? <SubmitButton name="op" value="reject" variant="danger" size="sm" pendingLabel="Rejecting…">Reject</SubmitButton> : null}
      </div>
    </form>
  );
}
