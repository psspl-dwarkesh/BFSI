'use client';

// One row of the manager's "Claims waiting for a person" queue: pick someone who can take the claim, say why, assign.
// The list is already filtered on the server, and reassignClaim checks it again when the form is sent.
import { useActionState } from 'react';
import { Alert, Input, Select, SubmitButton } from '@/ui';
import { assignClaimAction, type AssignState } from './actions';

export function AssignClaimForm({ claimNo, people }: { claimNo: string; people: Array<{ id: string; name: string; openClaims: number }> }) {
  const [state, action] = useActionState<AssignState, FormData>(assignClaimAction, null);
  if (!people.length) return <span className="pg-small pg-muted">Nobody on your team can take this claim.</span>;
  const key = claimNo.toLowerCase();
  return (
    <form key={state?.error ? `${state.error}:${state.userId}:${state.reason}` : 'assign'} action={action} className="ops-assign">
      <input type="hidden" name="claimNo" value={claimNo} />
      <Select id={`assign-${key}-person`} name="userId" label={`Assign ${claimNo} to`} labelHidden required placeholder="Choose a person" defaultValue={state?.userId ?? ''}>
        {people.map((p) => <option key={p.id} value={p.id}>{`${p.name} · ${p.openClaims} open`}</option>)}
      </Select>
      <Input id={`assign-${key}-reason`} name="reason" label={`Reason for assigning ${claimNo}`} labelHidden required minLength={5} maxLength={500} placeholder="Reason" defaultValue={state?.reason ?? ''} />
      <SubmitButton size="sm" variant="secondary" pendingLabel="Assigning…">Assign</SubmitButton>
      {state?.error ? <Alert tone="critical" role="alert" compact>{state.error}</Alert> : null}
      {state?.done ? <p className="pg-small" role="status">{state.done}</p> : null}
    </form>
  );
}
