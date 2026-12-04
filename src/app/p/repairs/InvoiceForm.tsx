'use client';

import { useActionState } from 'react';
import { Alert, Button, Input, Select } from '@/ui';
import { submitFinalInvoiceAction } from './actions';

type ClaimOption = { claimNo: string; customer: string };

export function InvoiceForm({ claims }: { claims: ClaimOption[] }) {
  const [error, submit, pending] = useActionState(submitFinalInvoiceAction, null);
  return (
    <form action={submit} className="pg-stack">
      {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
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
        <div className="pg-actions"><Button type="submit" variant="primary" disabled={pending}>{pending ? 'Submitting…' : 'Submit final invoice'}</Button></div>
      </details>
    </form>
  );
}
