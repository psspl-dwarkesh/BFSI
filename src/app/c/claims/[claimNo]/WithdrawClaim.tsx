'use client';

// Withdraw a claim before we decide it. Opens only when asked, and says plainly what withdrawing means.
import { useActionState } from 'react';
import type { Locale } from '@/i18n/shared';
import { Alert, SubmitButton, Textarea } from '@/ui';
import { withdrawClaimAction, type WithdrawState } from './withdraw-action';

const START: WithdrawState = { error: null, done: false };

export function WithdrawClaim({ claimNo, locale }: { claimNo: string; locale: Locale }) {
  const [state, submit] = useActionState(withdrawClaimAction, START);
  const hi = locale === 'hi';
  if (state.done) return <Alert tone="success" role="status">{hi ? 'क्लेम वापस ले लिया गया।' : 'Your claim is withdrawn.'}</Alert>;
  return (
    <details className="cp-escalate">
      <summary>{hi ? 'यह क्लेम वापस लें' : 'Withdraw this claim'}</summary>
      <form action={submit} className="pg-stack">
        <p className="pg-small pg-muted">{hi ? 'वापस लेने पर हम इस क्लेम पर काम बंद कर देंगे। ज़रूरत हो तो आप नया क्लेम दर्ज कर सकते हैं।' : 'We stop work on this claim. You can start a new claim later if you need to.'}</p>
        {state.error ? <Alert tone="critical" role="alert">{state.error}</Alert> : null}
        <input type="hidden" name="claimNo" value={claimNo} />
        <Textarea name="reason" label={hi ? 'कारण' : 'Reason'} rows={2} required minLength={5} maxLength={500} />
        <div><SubmitButton size="sm" variant="secondary">{hi ? 'क्लेम वापस लें' : 'Withdraw claim'}</SubmitButton></div>
      </form>
    </details>
  );
}
