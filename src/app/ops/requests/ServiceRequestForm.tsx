'use client';

// C15/O: staff close one policy-change request. A short note goes to the customer. Only a kind the portal can carry
// out (a nominee change) can be marked done; every other kind is closed with a note, and the customer is told no
// change was made in the portal. The chosen button sends its own outcome value.
import { useActionState } from 'react';
import { Alert, Button, Textarea } from '@/ui';
import { completeServiceRequestAction } from './actions';

export function ServiceRequestForm({ id, canApply }: { id: string; canApply: boolean }) {
  const [error, action, pending] = useActionState(completeServiceRequestAction, null);

  return (
    <form action={action} className="pg-stack pg-stack--tight">
      <input type="hidden" name="id" value={id} />
      <Textarea name="note" label="Note for the customer" labelHidden rows={2} maxLength={2000} required
        placeholder={canApply ? 'Short note the customer will read, e.g. Nominee updated.' : 'What happens next, e.g. We have passed this to policy servicing, who will call you.'} />
      {canApply ? null : <p className="pg-small pg-muted">The portal cannot make this change itself. Closing it tells the customer that no change was made here, with your note.</p>}
      {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
      <div className="pg-cluster">
        {canApply ? <Button type="submit" name="outcome" value="completed" variant="primary" size="sm" icon="check" disabled={pending}>Mark done</Button> : null}
        <Button type="submit" name="outcome" value="rejected" variant="secondary" size="sm" icon={canApply ? 'x' : 'check'} disabled={pending}>{canApply ? 'Could not do' : 'Close with note'}</Button>
      </div>
    </form>
  );
}
