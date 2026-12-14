'use client';

import { useActionState } from 'react';
import { Alert, Input, SubmitButton, Textarea } from '@/ui';
import { saveTemplateDraftAction } from './actions';

type Text = { subject: string; body: string };

/**
 * English and Hindi text of one template. Placeholders such as {{claim_no}} must appear in both languages. Without
 * `draftId` it starts a new draft and asks why; with it, it edits the signed-in person's own draft.
 */
export function TemplateEditForm({ configKey, en, hi, draftId }: { configKey: string; en: Text; hi: Text; draftId: string | null }) {
  const [state, submit] = useActionState(saveTemplateDraftAction, null);
  const k = `${configKey}-${draftId ?? 'live'}`;
  return (
    <form action={submit} className="pg-stack">
      {state?.error ? <Alert tone="critical" role="alert">{state.error}</Alert> : null}
      {state?.saved ? <Alert tone="success" role="status">{state.saved}</Alert> : null}
      <input type="hidden" name="key" value={configKey} />
      <input type="hidden" name="draftId" value={draftId ?? ''} />
      <div className="ad-fields">
        <fieldset className="pg-stack pg-stack--tight ad-fieldset">
          <legend className="pg-section-title">English</legend>
          <Input key={`${k}-es`} name="enSubject" label="English subject" defaultValue={en.subject} maxLength={200} />
          <Textarea key={`${k}-eb`} name="enBody" label="English message" defaultValue={en.body} rows={6} required maxLength={2000} />
        </fieldset>
        <fieldset className="pg-stack pg-stack--tight ad-fieldset" lang="hi">
          <legend className="pg-section-title">Hindi</legend>
          <Input key={`${k}-hs`} name="hiSubject" label="Hindi subject" defaultValue={hi.subject} maxLength={200} />
          <Textarea key={`${k}-hb`} name="hiBody" label="Hindi message" defaultValue={hi.body} rows={6} required maxLength={2000} />
        </fieldset>
      </div>
      <p className="pg-small pg-muted">Keep every {'{{placeholder}}'} in both languages. Words that rush the customer, such as &ldquo;last chance&rdquo;, are refused.</p>
      {draftId ? null : (
        <Textarea name="reason" label="Why this change" rows={2} required minLength={10} maxLength={500} hint="The claims manager reads this before approving." />
      )}
      <div className="pg-actions">
        <SubmitButton pendingLabel="Saving…">{draftId ? 'Save draft' : 'Save as a new draft'}</SubmitButton>
      </div>
    </form>
  );
}
