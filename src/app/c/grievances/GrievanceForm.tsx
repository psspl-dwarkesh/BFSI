'use client';

import { useActionState } from 'react';
import type { Locale } from '@/i18n/shared';
import { Alert, Button, Input, Select, Textarea } from '@/ui';
import { raiseCustomerGrievance } from './actions';

const CATEGORIES: Array<[string, string, string]> = [
  ['claim_delay', 'Claim is taking too long', 'क्लेम में बहुत देरी'],
  ['claim_rejection', 'Claim was rejected', 'क्लेम अस्वीकृत हुआ'],
  ['deduction', 'Deduction I disagree with', 'कटौती से असहमत'],
  ['renewal_premium', 'Renewal premium', 'रिन्यूअल प्रीमियम'],
  ['service', 'Service issue', 'सेवा संबंधी'],
  ['mis_selling', 'Mis-selling', 'गलत बिक्री'],
  ['payment', 'Payment issue', 'भुगतान संबंधी'],
  ['privacy', 'Privacy concern', 'निजता संबंधी'],
  ['other', 'Something else', 'कुछ और'],
];

export function GrievanceForm({ locale }: { locale: Locale }) {
  const [error, submit, pending] = useActionState(raiseCustomerGrievance, null);
  const hi = locale === 'hi';
  return (
    <form action={submit} className="pg-stack">
      {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
      <Select name="category" label={hi ? 'यह किस बारे में है?' : 'What is this about?'} required defaultValue="claim_delay">
        {CATEGORIES.map(([v, en, h]) => <option key={v} value={v}>{hi ? h : en}</option>)}
      </Select>
      <Input name="linkedRef" label={hi ? 'संबंधित क्लेम/पॉलिसी नंबर (वैकल्पिक)' : 'Related claim or policy number (optional)'} maxLength={40} placeholder="CLM-104206" />
      <Textarea name="description" label={hi ? 'क्या हुआ?' : 'What happened?'} rows={5} required minLength={10} maxLength={2000} />
      <div className="pg-actions"><Button type="submit" variant="primary" disabled={pending}>{pending ? (hi ? 'दर्ज हो रहा है…' : 'Submitting…') : (hi ? 'शिकायत दर्ज करें' : 'Submit complaint')}</Button></div>
    </form>
  );
}
