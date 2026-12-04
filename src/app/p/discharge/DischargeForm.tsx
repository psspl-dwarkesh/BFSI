'use client';

import { useActionState, useState } from 'react';
import { rupeesToPaise } from '@/server/domain/claims/bill-lines';
import { Alert, Input, Select, SubmitButton, Textarea } from '@/ui';
import { BillLinesEditor, type BillEditorStatus } from '@/app/c/claims/[claimNo]/bill/BillLinesEditor';
import { requestDischargeAction } from './actions';

type CaseOption = { claimNo: string; patient: string };

export function DischargeForm({ cases }: { cases: CaseOption[] }) {
  const [error, submit] = useActionState(requestDischargeAction, null);
  const [finalBill, setFinalBill] = useState('');
  const [status, setStatus] = useState<BillEditorStatus>({ totalPaise: 0, complete: false, matches: false });
  const target = rupeesToPaise(finalBill);
  const ready = status.matches && target !== null && target > 0;
  return (
    <form action={submit} className="pg-stack">
      {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
      <Select name="claimNo" label="Cashless admission" required defaultValue={cases[0]?.claimNo}>
        {cases.map((c) => <option key={c.claimNo} value={c.claimNo}>{c.claimNo} · {c.patient}</option>)}
      </Select>
      <div className="pg-grid">
        <Input name="finalBillRupees" label="Final bill total" inputMode="decimal" required prefix="₹" placeholder="e.g. 185000"
          pattern="[0-9,]+(\.[0-9]{1,2})?" value={finalBill} onChange={(e) => setFinalBill(e.target.value)} />
        <Input name="roomRentRupees" label="Room rent per day" type="number" min={1} step="1" inputMode="numeric" required prefix="₹" placeholder="e.g. 4500" />
        <Input name="days" label="Days admitted" type="number" min={1} max={365} step="1" inputMode="numeric" required suffix="days" />
      </div>
      <section className="pg-stack pg-stack--tight" aria-labelledby="discharge-lines-title">
        <h3 id="discharge-lines-title" className="pg-section-title">Itemised final bill</h3>
        <p className="pg-small pg-muted">Enter each line as printed on the final bill. The lines must add up to the final bill total. We settle line by line from these.</p>
        <BillLinesEditor targetPaise={target} onStatus={setStatus} />
      </section>
      <Textarea name="note" label="Note to the adjudicator" optional maxLength={2000} rows={2} placeholder="Anything the assessor should know about the final bill." />
      <details className="pg-stack pg-stack--tight">
        <summary>Confirm and submit the final bill</summary>
        <p className="pg-small pg-muted">This starts the 3-hour discharge clock and sends the itemised bill for line-level adjudication. The authorisation here is the claim decision of record.</p>
        {!ready ? <p className="pg-small pg-muted" role="note">Complete every line so the lines match the final bill total. Then you can submit.</p> : null}
        <div className="pg-actions"><SubmitButton variant="primary" pendingLabel="Submitting…" disabled={!ready}>Request discharge authorisation</SubmitButton></div>
      </details>
    </form>
  );
}
