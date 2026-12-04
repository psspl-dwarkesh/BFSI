'use client';

import { useActionState } from 'react';
import type { Locale } from '@/i18n/shared';
import { Alert } from '@/ui/Alert';
import { Amount } from '@/ui/Amount';
import { Dialog } from '@/ui/Dialog';
import { SubmitButton } from '@/ui/SubmitButton';
import { oneStepAction } from './actions';
import { methodLabel, stateText, type ActionState } from './copy';

/**
 * "Renew in one step" (green path): one dialog that states the amount and the method, then quote + pay + issue in
 * one command. The idempotency key changes after a declined attempt so a retry is a new attempt.
 */
export function OneStepRenew({ renewalNo, quoteId, amountPaise, method, requestKey, plan, locale, size = 'sm' }: {
  renewalNo: string; quoteId: string; amountPaise: number; method: 'upi' | 'card' | 'netbanking'; requestKey: string; plan: string; locale: Locale; size?: 'sm' | 'md';
}) {
  const hi = locale === 'hi';
  const [state, submit] = useActionState<ActionState, FormData>(oneStepAction, null);
  const key = state?.key ?? requestKey;
  const error = state && !state.ok ? stateText(state, hi) : null;
  return (
    <Dialog
      triggerLabel={hi ? 'एक कदम में रिन्यू करें' : 'Renew in one step'}
      triggerVariant="primary" triggerIcon="zap" triggerSize={size}
      title={hi ? 'एक कदम में रिन्यू करें' : 'Renew in one step'}
      description={hi ? `${plan} को उसी कवर और विकल्पों के साथ रिन्यू करें।` : `Renew ${plan} with the same cover and choices.`}
      closeLabel={hi ? 'बंद करें' : 'Close'}
      size="sm"
    >
      <form action={submit} className="pg-stack">
        <input type="hidden" name="renewalNo" value={renewalNo} />
        <input type="hidden" name="quoteId" value={quoteId} />
        <input type="hidden" name="method" value={method} />
        <input type="hidden" name="key" value={key} />
        <dl className="cp-facts">
          <div><dt>{hi ? 'राशि' : 'Amount'}</dt><dd><Amount paise={amountPaise} locale={locale} strong size="lg" /></dd></div>
          <div><dt>{hi ? 'भुगतान का तरीका' : 'Payment method'}</dt><dd>{methodLabel(method, hi)}</dd></div>
        </dl>
        <p className="pg-small pg-muted">
          {hi
            ? 'पुष्टि करने पर हम यह राशि लेंगे और आपकी नई पॉलिसी तुरंत जारी करेंगे। विकल्प बदलने हों तो पूरा रिन्यूअल खोलें।'
            : 'When you confirm, we take this amount and issue your new policy straight away. To change anything, open the full renewal instead.'}
        </p>
        {error ? <Alert tone="critical" role="alert" compact>{error}</Alert> : null}
        <div className="pg-actions">
          <SubmitButton variant="primary" pendingLabel={hi ? 'भुगतान हो रहा है…' : 'Paying…'}>
            {hi ? 'पुष्टि करें और भुगतान करें' : 'Confirm and pay'}
          </SubmitButton>
        </div>
      </form>
    </Dialog>
  );
}
