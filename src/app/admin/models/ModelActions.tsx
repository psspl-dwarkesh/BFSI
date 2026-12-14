'use client';

import { useActionState, useState } from 'react';
import { Alert, Checkbox, Input, Select, SubmitButton } from '@/ui';
import { promoteModelAction, endorseModelAction } from './actions';

const STAGES = ['shadow', 'challenger', 'champion', 'retired'] as const;
const STAGE_LABELS: Record<string, string> = { shadow: 'Shadow', challenger: 'Challenger', champion: 'Champion', retired: 'Retired' };

/**
 * Stage change and endorsement for one model. A model owner changes the stage; promotion to champion replaces the
 * live champion and, for the owner's own model, needs an endorsement from someone else first, so it asks for a reason
 * and an explicit confirm. The endorsement is offered to the compliance auditor and to model owners who do not own
 * this model. The validation report and four-eyes are re-checked on the server.
 */
export function ModelActions({ id, stage, canChangeStage, canEndorse }: { id: string; stage: string; canChangeStage: boolean; canEndorse: boolean }) {
  const [promoteError, submitPromote] = useActionState(promoteModelAction, null);
  const [endorseError, submitEndorse] = useActionState(endorseModelAction, null);
  const [nextStage, setNextStage] = useState<string>(STAGES.find((s) => s !== stage) ?? 'challenger');
  const [confirmed, setConfirmed] = useState(false);
  const champion = nextStage === 'champion';
  if (!canChangeStage && !canEndorse) return <span className="pg-small pg-muted">Read only</span>;

  return (
    <div className="pg-stack pg-stack--tight">
      {canChangeStage ? (
        <details>
          <summary className="pg-small">Change stage</summary>
          <form action={submitPromote} className="pg-stack pg-stack--tight" style={{ marginTop: 'var(--space-2)' }}>
            {promoteError ? <Alert tone="critical" role="alert">{promoteError}</Alert> : null}
            <input type="hidden" name="modelId" value={id} />
            <Select name="stage" label="New stage" value={nextStage} onChange={(e) => setNextStage(e.target.value)}>
              {STAGES.filter((s) => s !== stage).map((s) => <option key={s} value={s}>{STAGE_LABELS[s]}</option>)}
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
      ) : null}

      {canEndorse ? (
        <details>
          <summary className="pg-small">Endorse promotion</summary>
          <form action={submitEndorse} className="pg-stack pg-stack--tight" style={{ marginTop: 'var(--space-2)' }}>
            {endorseError ? <Alert tone="critical" role="alert">{endorseError}</Alert> : null}
            <input type="hidden" name="modelId" value={id} />
            <Input name="note" label="Endorsement note" required minLength={5} placeholder="What you checked before endorsing" />
            <div className="pg-actions"><SubmitButton size="sm" variant="secondary" pendingLabel="Saving…">Endorse promotion</SubmitButton></div>
          </form>
        </details>
      ) : null}
    </div>
  );
}
