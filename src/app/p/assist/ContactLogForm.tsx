'use client';

import { useActionState } from 'react';
import { Alert, Button, Checkbox, Input, Select, Textarea } from '@/ui';
import { logContactAction } from './actions';

type CustomerOption = { claimNo: string; customer: string };

export function ContactLogForm({ customers }: { customers: CustomerOption[] }) {
  const [error, submit, pending] = useActionState(logContactAction, null);
  return (
    <form action={submit} className="pg-stack">
      {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
      <div className="pg-grid">
        <Select name="claimNo" label="Customer" required defaultValue={customers[0]?.claimNo}>
          {customers.map((c) => <option key={c.claimNo} value={c.claimNo}>{c.customer} · {c.claimNo}</option>)}
        </Select>
        <Select name="channel" label="Channel" required defaultValue="call">
          <option value="call">Call</option>
          <option value="whatsapp">WhatsApp</option>
          <option value="app">App</option>
          <option value="email">Email</option>
        </Select>
      </div>
      <Input name="topic" label="Topic" required minLength={3} maxLength={160} placeholder="e.g. Claim status query" />
      <Textarea name="note" label="Note" optional maxLength={2000} rows={2} placeholder="What was discussed, and any follow-up." />
      <Checkbox name="resolved" value="true" label="Resolved on this contact" />
      <div className="pg-actions"><Button type="submit" variant="primary" disabled={pending}>{pending ? 'Logging…' : 'Log contact'}</Button></div>
    </form>
  );
}
