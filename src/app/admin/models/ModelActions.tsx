'use client';

import { useActionState, useState } from 'react';
import { Alert, Checkbox, Input, Select, SubmitButton } from '@/ui';
import { promoteModelAction, endorseModelAction } from './actions';

const STAGES = ['shadow', 'challenger', 'champion', 'retired'] as const;

/**
 * Stage change and endorsement for one model. Promotion to champion is sensitive: it replaces the live champion and
 * (for your own model) needs another owner's endorsement — so it requires a reason and an explicit typed confirm.
 * Validation reports and four-eyes are re-checked server-side.
 */
export function ModelActions({ id, stage }: { id: string; stage: string }) {
  const [promoteError, submitPromote] = useActionState(promoteModelAction, null);
  const [endorseError, submitEndorse] = useActionState(endorseModelAction, null);
  const [nextStage, setNextStage] = useState<string>('challenger');
  const [confirmed, setConfirmed] = useState(false);
  const champion = nextStage === 'champion';

  return (
    <div className="pg-stack pg-stack--tight">
      <details>
        <summary className="pg-small">Change stage</summary>
        <form action={submitPromote} className="pg-stack pg-stack--tight" style={{ marginTop: '0.5rem' }}>
          {promoteError ? <Alert tone="critical" role="alert">{promoteError}</Alert> : null}
          <input type="hidden" name="modelId" value={id} />
          <Select name="stage" label="New stage" value={nextStage} onChange={(e) => setNextStage(e.target.value)}>
            {STAGES.filter((s) => s !== stage).map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
          <Input name="note" label="Reason" required minLength={5} placeholder="Why this change" />
          {champion ? (
            <Checkbox
              name="confirm"
              label="I understand this replaces the current champion for this model."
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
          ) : null}
          <div className="pg-actions">
            <SubmitButton size="sm" variant={champion ? 'danger' : 'primary'} disabled={champion && !confirmed} pendingLabel="Saving…">
              {champion ? 'Promote to champion' : 'Change stage'}
            </SubmitButton>
          </div>
        </form>
      </details>

      <details>
        <summary className="pg-small">Endorse</summary>
        <form action={submitEndorse} className="pg-stack pg-stack--tight" style={{ marginTop: '0.5rem' }}>
          {endorseError ? <Alert tone="critical" role="alert">{endorseError}</Alert> : null}
          <input type="hidden" name="modelId" value={id} />
          <Input name="note" label="Endorsement note" required minLength={5} placeholder="Basis for endorsing promotion" />
          <div className="pg-actions"><SubmitButton size="sm" variant="secondary" pendingLabel="Saving…">Endorse promotion</SubmitButton></div>
        </form>
      </details>
    </div>
  );
}
