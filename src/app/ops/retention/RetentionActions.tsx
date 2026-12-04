'use client';

import { useActionState } from 'react';
import { Alert } from '@/ui/Alert';
import { Checkbox, Input, Select, Textarea } from '@/ui/Form';
import { SubmitButton } from '@/ui/SubmitButton';
import { logServiceContactAction, reclassifyAction } from './actions';

/** Log a save contact and recompute the retention class for a case's customer. */
export function RetentionActions({ caseId, canLog }: { caseId: string; canLog: boolean }) {
  const [logError, logContact] = useActionState(logServiceContactAction, null);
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
        <form action={reclass}>
          <input type="hidden" name="caseId" value={caseId} />
          {reclassError ? <Alert tone="critical" role="alert" compact>{reclassError}</Alert> : null}
          <div className="pg-actions"><SubmitButton variant="secondary" pendingLabel="Recomputing…">Recompute risk</SubmitButton></div>
        </form>
      </div>
    </details>
  );
}
