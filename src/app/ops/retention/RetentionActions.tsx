'use client';

import { useActionState } from 'react';
import { Alert } from '@/ui/Alert';
import { Checkbox, Input, Select, Textarea } from '@/ui/Form';
import { SubmitButton } from '@/ui/SubmitButton';
import { closeRetentionCaseAction, logRetentionContactAction, reclassifyAction } from './actions';

/** Log a save contact, close the case as saved or lost, and recompute the retention class for a case's customer. */
export function RetentionActions({ caseId, canLog, canClose }: { caseId: string; canLog: boolean; canClose: boolean }) {
  const [logError, logContact] = useActionState(logRetentionContactAction, null);
  const [closeError, close] = useActionState(closeRetentionCaseAction, null);
  const [reclassError, reclass] = useActionState(reclassifyAction, null);
  return (
    <details>
      <summary className="pg-small">Act</summary>
      <div className="pg-stack pg-stack--tight" style={{ marginTop: 'var(--space-2)', minWidth: '16rem' }}>
        {canLog ? (
          <form action={logContact} className="pg-stack pg-stack--tight">
            <input type="hidden" name="caseId" value={caseId} />
            {logError ? <Alert tone="critical" role="alert" compact>{logError}</Alert> : null}
            <Select name="channel" label="Contact channel" defaultValue="call" required>
              <option value="call">Call</option>
              <option value="app">App</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="email">Email</option>
            </Select>
            <Input name="topic" label="Topic" required minLength={2} maxLength={160} placeholder="e.g. renewal discount offer" />
            <Textarea name="note" label="Note (optional)" rows={2} maxLength={2000} />
            <Checkbox name="resolved" value="true" label="Concern resolved on this contact" />
            <div className="pg-actions"><SubmitButton variant="primary" pendingLabel="Saving…">Log contact</SubmitButton></div>
          </form>
        ) : null}
        {canClose ? (
          <form action={close} className="pg-stack pg-stack--tight">
            <input type="hidden" name="caseId" value={caseId} />
            {closeError ? <Alert tone="critical" role="alert" compact>{closeError}</Alert> : null}
            <Select name="outcome" label="Close the case as" defaultValue="renewed" required>
              <option value="renewed">Saved: the customer is renewing</option>
              <option value="lapsed">Lost: the policy is lapsing</option>
              <option value="ported_out">Lost: moving to another insurer</option>
            </Select>
            <Textarea name="reason" label="Reason" required rows={2} minLength={10} maxLength={2000} />
            <div className="pg-actions"><SubmitButton variant="secondary" pendingLabel="Closing…">Close case</SubmitButton></div>
          </form>
        ) : null}
        <form action={reclass}>
          <input type="hidden" name="caseId" value={caseId} />
          {reclassError ? <Alert tone="critical" role="alert" compact>{reclassError}</Alert> : null}
          <div className="pg-actions"><SubmitButton variant="secondary" pendingLabel="Recomputing…">Recompute risk</SubmitButton></div>
        </form>
      </div>
    </details>
  );
}
