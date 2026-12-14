'use client';

import { useActionState, useState, type ReactNode } from 'react';
import { rupeesToPaise } from '@/server/domain/claims/bill-lines';
import { Alert, Input, Select, SubmitButton, Textarea } from '@/ui';
import { BillLinesEditor, type BillEditorStatus } from '@/app/c/claims/[claimNo]/bill/BillLinesEditor';
import { requestDischargeAction, type DischargeState } from './actions';

type CaseOption = { claimNo: string; patient: string };

const NOT_SENT: DischargeState = { error: null, sent: null };

function DischargeSent({ sent }: { sent: NonNullable<DischargeState['sent']> }) {
  return sent.status === 'approved' ? (
    <Alert tone="success" title="Discharge authorised" role="status">
      Request {sent.requestNo} on claim {sent.claimNo} is authorised. You can discharge the patient.
    </Alert>
  ) : (
    <Alert tone="info" title="Final bill sent" role="status">
      Request {sent.requestNo} on claim {sent.claimNo} is with a medical officer. We decide within 3 hours. You can follow it under discharge requests.
    </Alert>
  );
}

/**
 * Rendered whether or not an admission is ready, so the confirmation stays on screen after the last admission
 * leaves the list. `empty` is shown when there is nothing to discharge.
 */
export function DischargeForm({ cases, empty }: { cases: CaseOption[]; empty: ReactNode }) {
  const [state, submit] = useActionState(requestDischargeAction, NOT_SENT);
  return (
    <div className="pg-stack">
      {state.sent ? <DischargeSent sent={state.sent} /> : null}
      {cases.length
        ? <DischargeFields key={state.sent?.requestNo ?? 'new'} cases={cases} error={state.error} submit={submit} />
        : state.sent ? null : empty}
    </div>
  );
}

function DischargeFields({ cases, error, submit }: { cases: CaseOption[]; error: string | null; submit: (form: FormData) => void }) {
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
        <p className="pg-small pg-muted">We check each line of the bill against the policy and tell you within 3 hours what we will pay. The amount we approve here is the amount we settle with you.</p>
        {!ready ? <p className="pg-small pg-muted" role="note">Complete every line so the lines match the final bill total. Then you can submit.</p> : null}
        <div className="pg-actions"><SubmitButton variant="primary" pendingLabel="Submitting…" disabled={!ready}>Request discharge authorisation</SubmitButton></div>
      </details>
    </form>
  );
}
