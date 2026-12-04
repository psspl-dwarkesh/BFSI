'use client';

import { useActionState } from 'react';
import { Alert, Button, Input, Select, Textarea } from '@/ui';
import { answerPreauthQueryAction, requestEnhancementAction } from './actions';

type QueryOption = { requestNo: string; patient: string | null; claimNo: string | null };
type AdmissionOption = { claimNo: string; patient: string | null };

export function AnswerQueryForm({ queries }: { queries: QueryOption[] }) {
  const [error, submit, pending] = useActionState(answerPreauthQueryAction, null);
  return (
    <form action={submit} className="pg-stack">
      {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
      <Select name="requestNo" label="Open query" required defaultValue={queries[0]?.requestNo}>
        {queries.map((q) => <option key={q.requestNo} value={q.requestNo}>{q.requestNo}{q.patient ? ` · ${q.patient}` : ''}{q.claimNo ? ` · ${q.claimNo}` : ''}</option>)}
      </Select>
      <Textarea name="note" label="Your answer to the medical officer" required minLength={5} maxLength={2000} rows={3}
        placeholder="e.g. Revised discharge summary attached; stay extended for post-op observation." />
      <div className="pg-actions"><Button type="submit" variant="primary" disabled={pending}>{pending ? 'Sending…' : 'Send answer'}</Button></div>
    </form>
  );
}

export function EnhancementForm({ admissions }: { admissions: AdmissionOption[] }) {
  const [error, submit, pending] = useActionState(requestEnhancementAction, null);
  return (
    <form action={submit} className="pg-stack">
      {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
      <Select name="claimNo" label="Approved admission" required defaultValue={admissions[0]?.claimNo}>
        {admissions.map((a) => <option key={a.claimNo} value={a.claimNo}>{a.claimNo}{a.patient ? ` · ${a.patient}` : ''}</option>)}
      </Select>
      <div className="pg-grid">
        <Input name="amountRupees" label="Extra amount" type="number" min={1} step="1" inputMode="numeric" required prefix="₹" placeholder="e.g. 45000" />
        <Input name="expectedDays" label="Revised stay (days)" type="number" min={1} max={120} step="1" inputMode="numeric" optional suffix="days" />
      </div>
      <Textarea name="reason" label="Clinical reason for the enhancement" required minLength={10} maxLength={2000} rows={3}
        placeholder="e.g. Intra-op finding needed an additional procedure; estimate revised." />
      <div className="pg-actions"><Button type="submit" variant="primary" disabled={pending}>{pending ? 'Submitting…' : 'Request enhancement'}</Button></div>
    </form>
  );
}
