'use client';

import { useActionState } from 'react';
import type { Locale } from '@/i18n/shared';
import { formatINR } from '@/server/core/money';
import { Alert } from '@/ui/Alert';
import { Checkbox, RadioGroup } from '@/ui/Form';
import { SubmitButton } from '@/ui/SubmitButton';
import { payAction } from '../../actions';
import { METHOD_COPY, stateText, type ActionState } from '../../copy';

/**
 * Method choice (UPI, card, net banking) and an unticked auto-debit option. Each attempt carries its own
 * idempotency key; after a decline the server returns a fresh key, so "Try again" is a new attempt.
 */
export function PayForm({ renewalNo, quoteId, amountPaise, defaultMethod, requestKey, autoDebitAvailable, locale }: {
  renewalNo: string; quoteId: string; amountPaise: number; defaultMethod: string; requestKey: string; autoDebitAvailable: boolean; locale: Locale;
}) {
  const hi = locale === 'hi';
  const [state, submit] = useActionState<ActionState, FormData>(payAction, null);
  const key = state?.key ?? requestKey;
  const amount = formatINR(amountPaise, { locale });
  const failed = state && !state.ok && state.code === 'payment_failed';
  const error = state && !state.ok ? stateText(state, hi) : null;
  return (
    <form action={submit} className="pg-stack pg-stack--loose">
      <input type="hidden" name="renewalNo" value={renewalNo} />
      <input type="hidden" name="quoteId" value={quoteId} />
      <input type="hidden" name="key" value={key} />
      {error ? (
        <Alert tone="critical" role="alert" title={failed ? (hi ? 'भुगतान पूरा नहीं हुआ' : 'The payment did not go through') : undefined}>
          {error}
          {failed && state?.message ? (
            <span className="pg-small pg-muted"> ({hi ? 'बैंक का संदेश: ' : ''}<span lang="en">{state.message}</span>)</span>
          ) : null}
        </Alert>
      ) : null}
      <RadioGroup name="method" legend={hi ? 'भुगतान का तरीका' : 'How do you want to pay?'} required cards className="rn-methods" defaultValue={defaultMethod}
        options={(['upi', 'card', 'netbanking'] as const).map((m) => ({ value: m, label: hi ? METHOD_COPY[m].hi : METHOD_COPY[m].en, hint: hi ? METHOD_COPY[m].hintHi : METHOD_COPY[m].hintEn }))} />
      {autoDebitAvailable ? (
        <Checkbox id="auto-debit" name="autoDebit"
          label={hi ? 'अगले साल के लिए ऑटो-डेबिट चालू करें' : 'Set up auto-debit for next year'}
          hint={hi
            ? 'हर कटौती से कम से कम 24 घंटे पहले हम राशि और तारीख बताएँगे। आप इसे कभी भी रोक या रद्द कर सकते हैं।'
            : 'We tell you the amount and date at least 24 hours before each debit. You can pause or cancel it at any time.'} />
      ) : null}
      <p className="pg-small pg-muted">{hi ? 'भुगतान की पुष्टि आपका बैंक करता है। हम आपका कार्ड नंबर, PIN या वन-टाइम कोड कभी नहीं माँगते।' : 'Your bank confirms the payment. We never ask for your card number, PIN or one-time code.'}</p>
      <div className="pg-actions">
        <SubmitButton variant="primary" size="lg" icon="lock" pendingLabel={hi ? 'भुगतान हो रहा है…' : 'Paying…'}>
          {failed ? (hi ? `फिर से ${amount} का भुगतान करें` : `Try again: pay ${amount}`) : (hi ? `${amount} का भुगतान करें` : `Pay ${amount}`)}
        </SubmitButton>
      </div>
    </form>
  );
}
