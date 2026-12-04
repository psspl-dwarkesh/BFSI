'use client';

import { useActionState, useState } from 'react';
import type { Locale } from '@/i18n/shared';
import { formatINR } from '@/server/core/money';
import { rupeesToPaise } from '@/server/domain/claims/bill-lines';
import { Alert } from '@/ui/Alert';
import { Input } from '@/ui/Form';
import { SubmitButton } from '@/ui/SubmitButton';
import { BillLinesEditor, type BillEditorLine, type BillEditorStatus } from './BillLinesEditor';
import { saveCustomerBillAction, type BillFormState } from './actions';

const START: BillFormState = { error: null, savedRevision: null };

export function BillBreakupForm({ claimNo, locale, initial, billTotalPaise, claimedPaise, revision }: {
  claimNo: string; locale: Locale; initial: BillEditorLine[]; billTotalPaise: number | null; claimedPaise: number | null; revision: number;
}) {
  const hi = locale === 'hi';
  const [state, submit] = useActionState(saveCustomerBillAction, START);
  const [total, setTotal] = useState(billTotalPaise ? (billTotalPaise / 100).toString() : '');
  const [status, setStatus] = useState<BillEditorStatus>({ totalPaise: 0, complete: false, matches: false });
  const target = rupeesToPaise(total);
  const differsFromClaim = target !== null && claimedPaise !== null && target !== claimedPaise;
  const ready = status.matches && target !== null && target > 0;
  return (
    <form action={submit} className="pg-stack">
      <input type="hidden" name="claimNo" value={claimNo} />
      <input type="hidden" name="revision" value={state.savedRevision ?? revision} />
      {state.error ? <Alert tone="critical" role="alert">{state.error}</Alert> : null}
      {state.savedRevision !== null && !state.error ? (
        <Alert tone="success" role="status">{hi ? 'बिल का ब्यौरा सहेजा गया। हमारी टीम इसे आपके अंतिम बिल से मिलाएगी।' : 'Bill break-up saved. Our team will check it against your final bill.'}</Alert>
      ) : null}
      <div className="pg-grid">
        <Input name="billTotalRupees" label={hi ? 'अंतिम बिल की कुल राशि' : 'Final bill total'} value={total} required inputMode="decimal" prefix="₹"
          pattern="[0-9,]+(\.[0-9]{1,2})?" onChange={(e) => setTotal(e.target.value)}
          hint={hi ? 'बिल के नीचे लिखी कुल राशि।' : 'The total printed at the bottom of the bill.'} />
      </div>
      {differsFromClaim ? (
        <Alert tone="info">
          {hi ? `यह आपकी क्लेम राशि ${formatINR(claimedPaise, { locale })} से अलग है। हम अंतर की जाँच करेंगे।` : `This is different from the amount you claimed, ${formatINR(claimedPaise)}. We will check the difference.`}
        </Alert>
      ) : null}
      <BillLinesEditor initial={initial} targetPaise={target} locale={locale} onStatus={setStatus} />
      {!ready ? <p className="pg-small pg-muted">{hi ? 'हर पंक्ति भरें ताकि जोड़ बिल की कुल राशि के बराबर हो। फिर सहेजें।' : 'Fill in every line so the total equals the bill total. Then save.'}</p> : null}
      <div className="pg-actions">
        <SubmitButton variant="primary" pendingLabel={hi ? 'सहेजा जा रहा है…' : 'Saving…'} disabled={!ready}>{hi ? 'बिल का ब्यौरा सहेजें' : 'Save bill break-up'}</SubmitButton>
      </div>
    </form>
  );
}
