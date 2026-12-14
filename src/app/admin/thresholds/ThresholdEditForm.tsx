'use client';

import { useActionState } from 'react';
import { Alert, Input, SubmitButton, Textarea } from '@/ui';
import type { ThresholdField } from '@/server/domain/admin-config-form';
import { saveThresholdDraftAction } from './actions';

/**
 * The values of one threshold set as a form. Without `draftId` it starts a new draft from the live version and asks
 * why; with it, it edits the signed-in person's own draft. Amounts are typed in rupees.
 */
export function ThresholdEditForm({ configKey, fields, draftId }: { configKey: string; fields: ThresholdField[]; draftId: string | null }) {
  const [state, submit] = useActionState(saveThresholdDraftAction, null);
  const groups = [...new Set(fields.map((f) => f.group))];

  return (
    <form action={submit} className="pg-stack">
      {state?.error ? <Alert tone="critical" role="alert">{state.error}</Alert> : null}
      {state?.saved ? <Alert tone="success" role="status">{state.saved}</Alert> : null}
      <input type="hidden" name="key" value={configKey} />
      <input type="hidden" name="draftId" value={draftId ?? ''} />
      {groups.map((group) => (
        <fieldset key={group ?? 'main'} className="pg-stack pg-stack--tight ad-fieldset">
          {group ? <legend className="pg-section-title">{group}</legend> : <legend className="sr-only">Values</legend>}
          <div className="ad-fields">
            {fields.filter((f) => f.group === group).map((f) => (
              <Input
                key={`${draftId ?? 'live'}-${f.path}`}
                name={`f:${f.path}`}
                label={f.label}
                defaultValue={f.value}
                inputMode={f.unit === 'list' ? 'text' : 'decimal'}
                prefix={f.unit === 'rupees' ? '₹' : undefined}
                suffix={f.unit === 'percent' ? '%' : f.unit === 'days' ? 'days' : undefined}
                hint={f.unit === 'list' ? 'Numbers separated by commas' : undefined}
                required
              />
            ))}
          </div>
        </fieldset>
      ))}
      {draftId ? null : (
        <Textarea name="reason" label="Why this change" rows={2} required minLength={10} maxLength={500} hint="The claims manager reads this before approving." />
      )}
      <div className="pg-actions">
        <SubmitButton pendingLabel="Saving…">{draftId ? 'Save draft' : 'Save as a new draft'}</SubmitButton>
      </div>
    </form>
  );
}
