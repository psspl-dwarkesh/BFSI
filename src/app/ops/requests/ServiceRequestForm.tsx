'use client';

// C15/O: staff close one policy-change request. A short note goes to the customer. Completing a nominee change
// writes the nominee; other kinds are recorded as handled. The chosen button sends its own outcome value.
import { useActionState } from 'react';
import { Alert, Button, Textarea } from '@/ui';
import { completeServiceRequestAction } from './actions';

export function ServiceRequestForm({ id }: { id: string }) {
  const [error, action, pending] = useActionState(completeServiceRequestAction, null);

  return (
    <form action={action} className="pg-stack pg-stack--tight">
      <input type="hidden" name="id" value={id} />
      <Textarea name="note" label="Note for the customer" labelHidden rows={2} maxLength={2000} required placeholder="Short note the customer will read, e.g. Address updated." />
      {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
      <div className="pg-cluster">
        <Button type="submit" name="outcome" value="completed" variant="primary" size="sm" icon="check" disabled={pending}>Mark done</Button>
        <Button type="submit" name="outcome" value="rejected" variant="secondary" size="sm" icon="x" disabled={pending}>Could not do</Button>
      </div>
    </form>
  );
}
