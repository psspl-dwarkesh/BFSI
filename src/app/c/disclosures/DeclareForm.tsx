'use client';

import { useActionState } from 'react';
import type { Locale } from '@/i18n/shared';
import { Alert, Input, Select, SubmitButton } from '@/ui';
import { declareCustomerCondition } from './actions';

/** `today` is the IST calendar date from the server, so the date picker stops at today. */
export function DeclareForm({ locale, members, today }: { locale: Locale; members: Array<{ id: string; name: string; policyNo: string }>; today: string }) {
  const [state, submit] = useActionState(declareCustomerCondition, null);
  const hi = locale === 'hi';
  // After an error the form resets to these defaults, so what the person entered stays in place. After a
  // declaration it starts empty for the next one.
  const v = state?.values;
  return (
    <form action={submit} className="pg-stack">
      {state ? <Alert tone="critical" role="alert">{state.error}</Alert> : null}
      <Select name="memberId" label={hi ? 'सदस्य' : 'Member'} required defaultValue={v?.memberId ?? members[0]?.id}>
        {members.map((m) => <option key={m.id} value={m.id}>{m.name} · {m.policyNo}</option>)}
      </Select>
      <Input name="condition" label={hi ? 'स्वास्थ्य स्थिति' : 'Condition'} required minLength={3} maxLength={160} placeholder={hi ? 'जैसे: मधुमेह' : 'e.g. Diabetes'} defaultValue={v?.condition} />
      <Input type="date" name="diagnosedOn" label={hi ? 'निदान की तारीख (वैकल्पिक)' : 'Date diagnosed (optional)'} max={today} defaultValue={v?.diagnosedOn} />
      <div className="pg-actions"><SubmitButton variant="primary" pendingLabel={hi ? 'दर्ज हो रहा है…' : 'Submitting…'}>{hi ? 'घोषित करें' : 'Declare'}</SubmitButton></div>
    </form>
  );
}
