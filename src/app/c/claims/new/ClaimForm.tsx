'use client';

import { useActionState, useState } from 'react';
import type { Locale } from '@/i18n/shared';
import { Alert, Button, Input, Select, Textarea } from '@/ui';
import { registerCustomerClaim } from './actions';

type PolicyOption = { id: string; plan: string; policyNo: string; line: 'health' | 'motor' };

export function ClaimForm({ policies, requestKey, locale }: { policies: PolicyOption[]; requestKey: string; locale: Locale }) {
  const [error, submit, pending] = useActionState(registerCustomerClaim, null);
  const [policyId, setPolicyId] = useState(policies[0].id);
  const [claimType, setClaimType] = useState(policies[0].line === 'health' ? 'reimbursement' : 'own_damage');
  const [incidentDate, setIncidentDate] = useState('');
  const [place, setPlace] = useState('');
  const [description, setDescription] = useState('');
  const [lateReason, setLateReason] = useState('');
  const health = policies.find((policy) => policy.id === policyId)?.line === 'health';
  const hi = locale === 'hi';

  return (
    <form action={submit} className="pg-stack">
      <input type="hidden" name="key" value={requestKey} />
      {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
      <div className="pg-grid">
        <Select name="policyId" label={hi ? 'पॉलिसी' : 'Policy'} value={policyId} required onChange={(event) => {
          const next = event.target.value;
          setPolicyId(next);
          setClaimType(policies.find((policy) => policy.id === next)?.line === 'health' ? 'reimbursement' : 'own_damage');
        }}>
          {policies.map((policy) => <option key={policy.id} value={policy.id}>{policy.plan} · {policy.policyNo}</option>)}
        </Select>
        <Select name="claimType" label={hi ? 'क्लेम का प्रकार' : 'Claim type'} value={claimType} required onChange={(event) => setClaimType(event.target.value)}>
          {health ? <option value="reimbursement">{hi ? 'अस्पताल खर्च की प्रतिपूर्ति' : 'Hospital reimbursement'}</option> : (
            <>
              <option value="own_damage">{hi ? 'वाहन को नुकसान' : 'Damage to your vehicle'}</option>
              <option value="theft">{hi ? 'वाहन चोरी' : 'Vehicle theft'}</option>
            </>
          )}
        </Select>
        <Input type="date" name="incidentDate" label={hi ? 'घटना या अस्पताल में भर्ती की तारीख' : 'Incident or admission date'} value={incidentDate} required onChange={(event) => setIncidentDate(event.target.value)} />
        <Input name="place" label={hi ? 'स्थान' : 'Location'} value={place} required minLength={2} maxLength={160} onChange={(event) => setPlace(event.target.value)} />
      </div>
      <Textarea name="description" label={hi ? 'क्या हुआ?' : 'What happened?'} value={description} rows={4} required minLength={5} maxLength={2000} onChange={(event) => setDescription(event.target.value)} />
      <Textarea name="lateReason" label={hi ? 'अगर क्लेम देर से दर्ज कर रहे हैं, तो वजह बताएँ' : 'If you are filing late, give the reason'} value={lateReason} rows={2} maxLength={500} onChange={(event) => setLateReason(event.target.value)} />
      <div className="pg-actions"><Button type="submit" variant="primary" disabled={pending}>{pending ? (hi ? 'दर्ज हो रहा है…' : 'Submitting…') : (hi ? 'क्लेम दर्ज करें' : 'Submit claim')}</Button></div>
    </form>
  );
}
