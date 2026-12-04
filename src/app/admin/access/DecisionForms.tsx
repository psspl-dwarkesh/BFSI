'use client';

import { useActionState } from 'react';
import { Alert, Input, SubmitButton } from '@/ui';
import { decideAccessReviewAction, decideRoleAction } from './actions';

/** Confirm/revoke a recertification line. The reviewer must be the person the item is assigned to (enforced server-side). */
export function AccessReviewDecide({ id }: { id: string }) {
  const [error, submit] = useActionState(decideAccessReviewAction, null);
  return (
    <form action={submit} className="pg-stack pg-stack--tight">
      {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
      <input type="hidden" name="id" value={id} />
      <Input name="note" label="Decision note" labelHidden placeholder="Note (optional)" maxLength={500} />
      <div className="pg-actions">
        <SubmitButton name="decision" value="confirm" variant="primary" size="sm" pendingLabel="Saving…">Confirm</SubmitButton>
        <SubmitButton name="decision" value="revoke" variant="danger" size="sm" pendingLabel="Saving…">Revoke</SubmitButton>
      </div>
    </form>
  );
}

/** Approve/reject a pending role grant (four-eyes: not the grantor, not the user — enforced server-side). */
export function RoleGrantDecide({ assignmentId }: { assignmentId: string }) {
  const [error, submit] = useActionState(decideRoleAction, null);
  return (
    <form action={submit} className="pg-stack pg-stack--tight">
      {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
      <input type="hidden" name="assignmentId" value={assignmentId} />
      <Input name="note" label="Decision note" labelHidden placeholder="Note (optional)" maxLength={500} />
      <div className="pg-actions">
        <SubmitButton name="decision" value="approve" variant="primary" size="sm" pendingLabel="Saving…">Approve</SubmitButton>
        <SubmitButton name="decision" value="reject" variant="danger" size="sm" pendingLabel="Saving…">Reject</SubmitButton>
      </div>
    </form>
  );
}
