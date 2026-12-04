'use client';

import { useActionState, useState } from 'react';
import { Alert } from '@/ui/Alert';
import { Select, Textarea } from '@/ui/Form';
import { SubmitButton } from '@/ui/SubmitButton';
import { dispositionAlertAction } from './actions';

/** Disposition an open fraud alert. Dismiss/open-case are sensitive, so a reason is always required before submit. */
export function FraudDispositionForm({ alertNo }: { alertNo: string }) {
  const [error, submit] = useActionState(dispositionAlertAction, null);
  const [action, setAction] = useState<'accept' | 'dismiss' | 'open_case'>('open_case');
  return (
    <details>
      <summary className="pg-small">Disposition</summary>
      <form action={submit} className="pg-stack pg-stack--tight" style={{ marginTop: 'var(--space-2)', minWidth: '16rem' }}>
        <input type="hidden" name="alertNo" value={alertNo} />
        {error ? <Alert tone="critical" role="alert" compact>{error}</Alert> : null}
        <Select name="action" label="Action" value={action} required onChange={(e) => setAction(e.target.value as typeof action)}>
          <option value="accept">Accept (flag the claim)</option>
          <option value="dismiss">Dismiss as a false positive</option>
          <option value="open_case">Open an SIU case</option>
        </Select>
        <Textarea name="reason" label="Reason" required rows={2} minLength={10} />
        {action === 'open_case' ? <Textarea name="brief" label="Case brief" required rows={3} minLength={20} hint="What to verify and why." /> : null}
        <div className="pg-actions"><SubmitButton variant="primary" pendingLabel="Saving…">Record</SubmitButton></div>
      </form>
    </details>
  );
}
