'use client';

import { useActionState } from 'react';
import { Alert, Button, Input, Textarea, Select } from '@/ui';
import { requestDischargeAction } from './actions';

type CaseOption = { claimNo: string; patient: string };

export function DischargeForm({ cases }: { cases: CaseOption[] }) {
  const [error, submit, pending] = useActionState(requestDischargeAction, null);
  return (
    <form action={submit} className="pg-stack">
      {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
      <Select name="claimNo" label="Cashless admission" required defaultValue={cases[0]?.claimNo}>
        {cases.map((c) => <option key={c.claimNo} value={c.claimNo}>{c.claimNo} · {c.patient}</option>)}
      </Select>
      <div className="pg-grid">
        <Input name="finalBillRupees" label="Final bill total" type="number" min={1} step="1" inputMode="numeric" required prefix="₹" placeholder="e.g. 185000" />
        <Input name="roomRentRupees" label="Room rent per day" type="number" min={1} step="1" inputMode="numeric" required prefix="₹" placeholder="e.g. 4500" />
        <Input name="days" label="Days admitted" type="number" min={1} max={365} step="1" inputMode="numeric" required suffix="days" />
      </div>
      <Textarea name="note" label="Note to the adjudicator" optional maxLength={2000} rows={2} placeholder="Anything the assessor should know about the final bill." />
      <details className="pg-stack pg-stack--tight">
        <summary>Confirm and submit the final bill</summary>
        <p className="pg-small pg-muted">This starts the 3-hour discharge clock and sends the final bill for line-level adjudication — the authorisation here is the claim decision of record.</p>
        <div className="pg-actions"><Button type="submit" variant="primary" disabled={pending}>{pending ? 'Submitting…' : 'Request discharge authorisation'}</Button></div>
      </details>
    </form>
  );
}
