'use client';

// Reply when the grievance officer is waiting for you, and escalate to the next level when you may.
import { useActionState } from 'react';
import type { Locale } from '@/i18n/shared';
import { Alert, SubmitButton, Textarea } from '@/ui';
import { escalateComplaint, replyToComplaint, type ComplaintActionState } from './actions';

const START: ComplaintActionState = { error: null, done: null };

export function ReplyForm({ id, locale }: { id: string; locale: Locale }) {
  const [state, submit] = useActionState(replyToComplaint, START);
  const hi = locale === 'hi';
  if (state.done) return <Alert tone="success" role="status">{state.done}</Alert>;
  return (
    <form action={submit} className="pg-stack">
      {state.error ? <Alert tone="critical" role="alert">{state.error}</Alert> : null}
      <input type="hidden" name="id" value={id} />
      <Textarea name="answer" label={hi ? 'आपका जवाब' : 'Your reply'} rows={3} required minLength={5} maxLength={2000} />
      <div><SubmitButton size="sm">{hi ? 'जवाब भेजें' : 'Send reply'}</SubmitButton></div>
    </form>
  );
}

export function EscalateForm({ id, nextLevel, locale }: { id: string; nextLevel: string; locale: Locale }) {
  const [state, submit] = useActionState(escalateComplaint, START);
  const hi = locale === 'hi';
  if (state.done) return <Alert tone="success" role="status">{state.done}</Alert>;
  return (
    <details className="cp-escalate">
      <summary>{hi ? `${nextLevel} के पास ले जाएँ` : `Take this to ${nextLevel}`}</summary>
      <form action={submit} className="pg-stack">
        {state.error ? <Alert tone="critical" role="alert">{state.error}</Alert> : null}
        <input type="hidden" name="id" value={id} />
        <Textarea name="reason" label={hi ? 'आप संतुष्ट क्यों नहीं हैं?' : 'Why are you not satisfied?'} rows={3} required minLength={5} maxLength={1000} />
        <div><SubmitButton size="sm" variant="secondary">{hi ? 'आगे भेजें' : 'Escalate'}</SubmitButton></div>
      </form>
    </details>
  );
}
