'use client';

import { useActionState } from 'react';
import type { Locale } from '@/i18n/shared';
import { Alert } from '@/ui/Alert';
import { Checkbox } from '@/ui/Form';
import { SubmitButton } from '@/ui/SubmitButton';
import { confirmReviewAction } from '../actions';
import { stateText, type ActionState } from '../copy';

/** The customer confirms the pre-filled details before payment is offered. */
export function ReviewConfirm({ renewalNo, locale, confirmed }: { renewalNo: string; locale: Locale; confirmed: boolean }) {
  const hi = locale === 'hi';
  const [state, submit] = useActionState<ActionState, FormData>(confirmReviewAction, null);
  const error = state && !state.ok ? stateText(state, hi) : null;
  return (
    <form action={submit} className="pg-stack">
      <input type="hidden" name="renewalNo" value={renewalNo} />
      <Checkbox id="confirm-details" name="confirm" defaultChecked={confirmed} required
        label={hi ? 'मैंने ऊपर दी गई जानकारी जाँच ली है और यह सही है।' : 'I have checked the details above and they are correct.'}
        hint={hi ? 'कुछ गलत हो तो पहले उसे बदलें। बदलाव से कीमत बदल सकती है।' : 'If something is wrong, change it first. A change can affect the price.'}
        error={state?.code === 'confirm' && error ? error : undefined} />
      {state && !state.ok && state.code !== 'confirm' && error ? <Alert tone="critical" role="alert" compact>{error}</Alert> : null}
      <div className="pg-actions">
        <SubmitButton variant="primary" iconEnd="arrow-right" pendingLabel={hi ? 'आगे बढ़ रहे हैं…' : 'Continuing…'}>{hi ? 'भुगतान पर जाएँ' : 'Continue to payment'}</SubmitButton>
      </div>
    </form>
  );
}
