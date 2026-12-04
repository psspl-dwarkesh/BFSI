'use client';

import { useActionState } from 'react';
import type { Locale } from '@/i18n/shared';
import { Alert, Button, Input, Select } from '@/ui';
import { declareCustomerCondition } from './actions';

export function DeclareForm({ locale, members }: { locale: Locale; members: Array<{ id: string; name: string; policyNo: string }> }) {
  const [error, submit, pending] = useActionState(declareCustomerCondition, null);
  const hi = locale === 'hi';
  return (
    <form action={submit} className="pg-stack">
      {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
      <Select name="memberId" label={hi ? 'सदस्य' : 'Member'} required defaultValue={members[0]?.id}>
        {members.map((m) => <option key={m.id} value={m.id}>{m.name} · {m.policyNo}</option>)}
      </Select>
      <Input name="condition" label={hi ? 'स्वास्थ्य स्थिति' : 'Condition'} required minLength={2} maxLength={160} placeholder={hi ? 'जैसे: मधुमेह' : 'e.g. Diabetes'} />
      <Input type="date" name="diagnosedOn" label={hi ? 'निदान की तारीख (वैकल्पिक)' : 'Date diagnosed (optional)'} />
      <div className="pg-actions"><Button type="submit" variant="primary" disabled={pending}>{pending ? (hi ? 'दर्ज हो रहा है…' : 'Submitting…') : (hi ? 'घोषित करें' : 'Declare')}</Button></div>
    </form>
  );
}
