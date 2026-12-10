'use client';

import { useActionState } from 'react';
import type { Locale } from '@/i18n/shared';
import { formatINR } from '@/server/core/money';
import { Alert } from '@/ui/Alert';
import { RadioGroup } from '@/ui/Form';
import { SubmitButton } from '@/ui/SubmitButton';
import { METHOD_COPY } from '@/app/c/renew/copy';
import { payAction } from '../../../actions';
import { stateText, type ActionState } from '../../../copy';

/**
 * Method choice, then one payment attempt with its own idempotency key. The bank or UPI app confirms the payment:
 * card numbers, PINs and one-time codes never reach us. After a decline the server returns a fresh key.
 */
export function PayForm({ proposalNo, quoteId, amountPaise, defaultMethod, requestKey, locale }: {
  proposalNo: string; quoteId: string; amountPaise: number; defaultMethod: string; requestKey: string; locale: Locale;
}) {
  const hi = locale === 'hi';
  const [state, submit] = useActionState<ActionState, FormData>(payAction, null);
  const key = state?.key ?? requestKey;
  const amount = formatINR(amountPaise, { locale });
  const failed = state && !state.ok && state.code === 'payment_failed';
  const error = state && !state.ok ? stateText(state, hi) : null;
  return (
    <form action={submit} className="pg-stack pg-stack--loose">
      <input type="hidden" name="proposalNo" value={proposalNo} />
      <input type="hidden" name="quoteId" value={quoteId} />
      <input type="hidden" name="key" value={key} />
      {error ? (
        <Alert tone="critical" role="alert" title={failed ? (hi ? 'भुगतान पूरा नहीं हुआ' : 'The payment did not go through') : undefined}>
          {error}
          {failed && state?.message ? <span className="pg-small pg-muted"> ({hi ? 'बैंक का संदेश: ' : ''}<span lang="en">{state.message}</span>)</span> : null}
        </Alert>
      ) : null}
      <RadioGroup name="method" legend={hi ? 'भुगतान का तरीका' : 'How do you want to pay?'} required cards defaultValue={defaultMethod}
        options={(['upi', 'card', 'netbanking'] as const).map((m) => ({ value: m, label: hi ? METHOD_COPY[m].hi : METHOD_COPY[m].en, hint: hi ? METHOD_COPY[m].hintHi : METHOD_COPY[m].hintEn }))} />
      <p className="pg-small pg-muted">{hi ? 'भुगतान की पुष्टि आपका बैंक करता है। हम आपका कार्ड नंबर, PIN या वन-टाइम कोड कभी नहीं माँगते।' : 'Your bank confirms the payment. We never ask for your card number, PIN or one-time code.'}</p>
      <div className="pg-actions">
        <SubmitButton variant="primary" size="lg" icon="lock" pendingLabel={hi ? 'भुगतान हो रहा है…' : 'Paying…'}>
          {failed ? (hi ? `फिर से ${amount} का भुगतान करें` : `Try again: pay ${amount}`) : (hi ? `${amount} का भुगतान करें` : `Pay ${amount}`)}
        </SubmitButton>
      </div>
    </form>
  );
}
