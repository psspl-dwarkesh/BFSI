'use client';

import { useActionState } from 'react';
import { Alert, Input, SubmitButton } from '@/ui';
import { decideAccessReviewAction, decideRoleAction, startAccessReviewAction } from './actions';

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

/** Starts a review. The server refuses while another review still has open lines. */
export function StartReviewForm({ defaultName }: { defaultName: string }) {
  const [state, submit] = useActionState(startAccessReviewAction, null);
  return (
    <form action={submit} className="pg-stack pg-stack--tight">
      {state?.error ? <Alert tone="critical" role="alert">{state.error}</Alert> : null}
      {state?.started ? <Alert tone="success" role="status">{state.started}</Alert> : null}
      <Input name="campaign" label="Name of the review" defaultValue={defaultName} required minLength={3} maxLength={80} />
      <div className="pg-actions"><SubmitButton variant="primary" size="sm" pendingLabel="Starting…">Start a review</SubmitButton></div>
    </form>
  );
}
