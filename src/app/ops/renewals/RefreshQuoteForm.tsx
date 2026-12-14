'use client';

import { useActionState } from 'react';
import { Alert } from '@/ui/Alert';
import { SubmitButton } from '@/ui/SubmitButton';
import { refreshQuoteAction } from './actions';

/** Prepares a new quote version for one renewal with the customer's current choices. The customer sees it on their renewal page. */
export function RefreshQuoteForm({ renewalNo }: { renewalNo: string }) {
  const [error, submit] = useActionState(refreshQuoteAction, null);
  return (
    <form action={submit} className="pg-stack pg-stack--tight">
      <input type="hidden" name="renewalNo" value={renewalNo} />
      {error ? <Alert tone="critical" role="alert" compact>{error}</Alert> : null}
      <SubmitButton variant="secondary" size="sm" pendingLabel="Pricing…" aria-label={`Prepare a fresh quote for ${renewalNo}`}>Fresh quote</SubmitButton>
    </form>
  );
}
