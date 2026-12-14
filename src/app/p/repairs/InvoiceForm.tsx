'use client';

import { useActionState, type ReactNode } from 'react';
import { formatINR } from '@/server/core/money';
import { Alert, Input, Select, SubmitButton } from '@/ui';
import { markReadyAction, startRepairAction, submitFinalInvoiceAction, type InvoiceState, type StageState } from './actions';

type ClaimOption = { claimNo: string; customer: string };

const IDLE: StageState = { error: null, done: false };
const NOT_SENT: InvoiceState = { error: null, sent: null };

/** "Start repair" with any refusal from the domain shown beside the button. */
export function StartRepairForm({ claimNo }: { claimNo: string }) {
  const [state, submit] = useActionState(startRepairAction, IDLE);
  return (
    <form action={submit} className="pg-stack pg-stack--tight">
      {state.error ? <Alert tone="critical" role="alert" compact>{state.error}</Alert> : null}
      <input type="hidden" name="claimNo" value={claimNo} />
      <div className="pg-actions"><SubmitButton icon="wrench" pendingLabel="Starting repair…">Start repair</SubmitButton></div>
    </form>
  );
}

/** "Mark ready for delivery" with an optional ready date; refusals are shown, not swallowed. */
export function MarkReadyForm({ claimNo }: { claimNo: string }) {
  const [state, submit] = useActionState(markReadyAction, IDLE);
  return (
    <form action={submit} className="pg-stack pg-stack--tight">
      {state.error ? <Alert tone="critical" role="alert" compact>{state.error}</Alert> : null}
      <input type="hidden" name="claimNo" value={claimNo} />
      <div className="pg-cluster" style={{ alignItems: 'flex-end' }}>
        <Input name="readyDate" type="date" label="Ready date" optional />
        <SubmitButton icon="check-circle" pendingLabel="Marking ready…">Mark ready for delivery</SubmitButton>
      </div>
    </form>
  );
}

function InvoiceSent({ sent }: { sent: NonNullable<InvoiceState['sent']> }) {
  return sent.approved ? (
    <Alert tone="success" title="Invoice accepted" role="status">
      Invoice {sent.invoiceNo} on {sent.claimNo} is approved for {formatINR(sent.payablePaise)}. You can follow the payment under payments.
    </Alert>
  ) : (
    <Alert tone="info" title="Invoice sent for review" role="status">
      Invoice {sent.invoiceNo} on {sent.claimNo} is above the authorised amount, so an assessor reviews the difference. Up to {formatINR(sent.payablePaise)} is covered by the authorisation.
    </Alert>
  );
}

/** Rendered whether or not an invoice is due, so the outcome stays on screen after the job leaves the list. */
export function InvoiceForm({ claims, empty }: { claims: ClaimOption[]; empty: ReactNode }) {
  const [state, submit] = useActionState(submitFinalInvoiceAction, NOT_SENT);
  return (
    <div className="pg-stack">
      {state.sent ? <InvoiceSent sent={state.sent} /> : null}
      {claims.length ? (
        <form action={submit} className="pg-stack" key={state.sent?.invoiceNo ?? 'new'}>
          {state.error ? <Alert tone="critical" role="alert">{state.error}</Alert> : null}
          <Select name="claimNo" label="Authorised repair" required defaultValue={claims[0]?.claimNo}>
            {claims.map((c) => <option key={c.claimNo} value={c.claimNo}>{c.claimNo} · {c.customer}</option>)}
          </Select>
          <div className="pg-grid">
            <Input name="invoiceNo" label="Invoice number" required maxLength={60} placeholder="e.g. INV-2026-0912" />
            <Input name="invoiceRupees" label="Invoice total" type="number" min={1} step="1" inputMode="numeric" required prefix="₹" placeholder="e.g. 62000" />
          </div>
          <details className="pg-stack pg-stack--tight">
            <summary>Confirm and submit the final invoice</summary>
            <p className="pg-small pg-muted">Within tolerance of the authorisation, the settlement is approved automatically. Above it, an assessor reviews the difference.</p>
            <div className="pg-actions"><SubmitButton variant="primary" pendingLabel="Submitting…">Submit final invoice</SubmitButton></div>
          </details>
        </form>
      ) : state.sent ? null : empty}
    </div>
  );
}
