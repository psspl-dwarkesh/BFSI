'use client';

import { useActionState } from 'react';
import { Alert } from '@/ui/Alert';
import { Input, Select, Textarea } from '@/ui/Form';
import { SubmitButton } from '@/ui/SubmitButton';
import { flagPriorityAction, raiseQueryAction, reassignClaimAction } from './actions';

type StaffOption = { id: string; name: string };

/** Case actions on Claim 360: flag priority, raise a query, reassign. Each is shown only to a role that may use it. */
export function CaseActions({ claimNo, canFlag, canQuery, canReassign, staff }: {
  claimNo: string; canFlag: boolean; canQuery: boolean; canReassign: boolean; staff: StaffOption[];
}) {
  const [flagError, flag] = useActionState(flagPriorityAction, null);
  const [queryError, query] = useActionState(raiseQueryAction, null);
  const [reassignError, reassign] = useActionState(reassignClaimAction, null);

  return (
    <div className="pg-grid pg-grid--wide">
      {canQuery ? (
        <form action={query} className="pg-stack pg-stack--tight">
          <p className="pg-section-title">Raise a query</p>
          <input type="hidden" name="claimNo" value={claimNo} />
          {queryError ? <Alert tone="critical" role="alert" compact>{queryError}</Alert> : null}
          <Input name="label" label="What you need" required minLength={3} maxLength={160} />
          <Textarea name="why" label="Why, in plain words" required rows={2} minLength={5} />
          <Select name="addressedTo" label="Addressed to" defaultValue="customer">
            <option value="customer">Customer</option>
            <option value="hospital">Hospital</option>
            <option value="garage">Garage</option>
          </Select>
          <div className="pg-actions"><SubmitButton variant="primary" pendingLabel="Sending…">Send query</SubmitButton></div>
        </form>
      ) : null}

      {canFlag ? (
        <form action={flag} className="pg-stack pg-stack--tight">
          <p className="pg-section-title">Flag priority</p>
          <input type="hidden" name="claimNo" value={claimNo} />
          {flagError ? <Alert tone="critical" role="alert" compact>{flagError}</Alert> : null}
          <Textarea name="reason" label="Reason" required rows={2} minLength={5} />
          <div className="pg-actions"><SubmitButton variant="secondary" pendingLabel="Saving…">Flag for priority</SubmitButton></div>
        </form>
      ) : null}

      {canReassign ? (
        <form action={reassign} className="pg-stack pg-stack--tight">
          <p className="pg-section-title">Reassign</p>
          <input type="hidden" name="claimNo" value={claimNo} />
          {reassignError ? <Alert tone="critical" role="alert" compact>{reassignError}</Alert> : null}
          <Select name="userId" label="Assign to" required placeholder="Choose a staff member">
            {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
          <Textarea name="reason" label="Reason" required rows={2} minLength={5} />
          <div className="pg-actions"><SubmitButton variant="secondary" pendingLabel="Saving…">Reassign</SubmitButton></div>
        </form>
      ) : null}
    </div>
  );
}
