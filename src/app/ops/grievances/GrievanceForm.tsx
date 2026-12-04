'use client';

import { useActionState, useState } from 'react';
import { Alert } from '@/ui/Alert';
import { Checkbox, Input, Select, Textarea } from '@/ui/Form';
import { SubmitButton } from '@/ui/SubmitButton';
import { escalateGrievanceAction, requestGrievanceInfoAction, resolveGrievanceAction } from './actions';

/** Grievance desk actions for a complaint: resolve, ask for information, or escalate up the ladder. */
export function GrievanceForm({ complaintNo }: { complaintNo: string }) {
  const [resolveError, resolve] = useActionState(resolveGrievanceAction, null);
  const [infoError, requestInfo] = useActionState(requestGrievanceInfoAction, null);
  const [escalateError, escalate] = useActionState(escalateGrievanceAction, null);
  const [action, setAction] = useState<'resolve' | 'request_info' | 'escalate'>('resolve');
  const submit = action === 'resolve' ? resolve : action === 'request_info' ? requestInfo : escalate;
  const error = action === 'resolve' ? resolveError : action === 'request_info' ? infoError : escalateError;

  return (
    <details>
      <summary className="pg-small">Action</summary>
      <form action={submit} className="pg-stack pg-stack--tight" style={{ marginTop: 'var(--space-2)', minWidth: '18rem' }}>
        <input type="hidden" name="complaintNo" value={complaintNo} />
        {error ? <Alert tone="critical" role="alert" compact>{error}</Alert> : null}
        <Select name="_action" label="Action" value={action} onChange={(e) => setAction(e.target.value as typeof action)}>
          <option value="resolve">Resolve</option>
          <option value="request_info">Ask the customer for information</option>
          <option value="escalate">Escalate up the ladder</option>
        </Select>
        {action === 'resolve' ? (
          <>
            <Textarea name="resolution" label="Resolution letter" required rows={4} minLength={30} />
            <Input name="rootCause" label="Root cause" required maxLength={120} placeholder="e.g. delayed assessment" />
            <Checkbox name="upheld" value="true" label="We agree with the complaint (upheld)" />
          </>
        ) : null}
        {action === 'request_info' ? <Textarea name="question" label="Question to the customer" required rows={3} minLength={10} /> : null}
        {action === 'escalate' ? <Textarea name="reason" label="Reason for escalation" required rows={2} minLength={5} /> : null}
        <div className="pg-actions">
          <SubmitButton variant="primary" pendingLabel="Saving…">
            {action === 'resolve' ? 'Resolve' : action === 'request_info' ? 'Send question' : 'Escalate'}
          </SubmitButton>
        </div>
      </form>
    </details>
  );
}
