'use client';

import { useActionState, useState } from 'react';
import type { Locale } from '@/i18n/shared';
import { Alert, Checkbox, Input, Select, SubmitButton, Textarea } from '@/ui';
import { DAMAGE_PANELS, SEVERITIES, type Severity } from './panels';
import { registerCustomerClaim } from './actions';
import './claim-new.css';

type PolicyOption = { id: string; plan: string; policyNo: string; line: 'health' | 'motor' };

export function ClaimForm({ policies, requestKey, locale }: { policies: PolicyOption[]; requestKey: string; locale: Locale }) {
  const [error, submit] = useActionState(registerCustomerClaim, null);
  const [policyId, setPolicyId] = useState(policies[0].id);
  const [claimType, setClaimType] = useState(policies[0].line === 'health' ? 'reimbursement' : 'own_damage');
  const [incidentDate, setIncidentDate] = useState('');
  const [place, setPlace] = useState('');
  const [description, setDescription] = useState('');
  const [lateReason, setLateReason] = useState('');
  const [claimed, setClaimed] = useState('');
  const [panels, setPanels] = useState<Record<string, Severity>>({});
  const health = policies.find((policy) => policy.id === policyId)?.line === 'health';
  const hi = locale === 'hi';
  const panelList = Object.entries(panels).map(([panel, severity]) => ({ panel, severity }));

  const togglePanel = (key: string, on: boolean) => setPanels((all) => {
    const next = { ...all };
    if (on) next[key] = next[key] ?? 'minor';
    else delete next[key];
    return next;
  });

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
        {health ? (
          <Input name="claimedRupees" label={hi ? 'अस्पताल के अंतिम बिल की कुल राशि' : 'Final hospital bill total'} value={claimed} required inputMode="decimal" prefix="₹"
            pattern="[0-9,]+(\.[0-9]{1,2})?" placeholder={hi ? 'जैसे 85000' : 'e.g. 85000'} onChange={(event) => setClaimed(event.target.value)}
            hint={hi ? 'जितनी राशि का आप क्लेम कर रहे हैं।' : 'The amount you are claiming.'} />
        ) : null}
      </div>
      <Textarea name="description" label={hi ? 'क्या हुआ?' : 'What happened?'} value={description} rows={4} required minLength={5} maxLength={2000} onChange={(event) => setDescription(event.target.value)} />

      {!health && claimType === 'own_damage' ? (
        <fieldset className="cn-panels">
          <legend className="cn-panels__legend">{hi ? 'किन हिस्सों को नुकसान हुआ?' : 'Which parts are damaged?'}</legend>
          <p className="pg-small pg-muted">{hi ? 'सही हिस्से चुनने से हम जल्दी अनुमान दे पाते हैं, और छोटे नुकसान पर तुरंत नकद निपटान का विकल्प भी।' : 'Marking the parts helps us give a quick estimate, and for small damage an instant cash settlement option.'}</p>
          <input type="hidden" name="panelsJson" value={JSON.stringify(panelList)} />
          <ul className="cn-panels__list" role="list">
            {DAMAGE_PANELS.map((p) => {
              const on = Boolean(panels[p.key]);
              return (
                <li key={p.key} className="cn-panel">
                  <Checkbox id={`panel-${p.key}`} label={hi ? p.hi : p.en} checked={on} onChange={(e) => togglePanel(p.key, e.target.checked)} />
                  {on ? (
                    <Select id={`sev-${p.key}`} label={hi ? `${p.hi}: नुकसान कितना` : `${p.en}: how bad`} labelHidden value={panels[p.key]}
                      onChange={(e) => setPanels((all) => ({ ...all, [p.key]: e.target.value as Severity }))}
                      options={SEVERITIES.map((s) => ({ value: s.value, label: hi ? s.hi : s.en }))} fieldClassName="cn-panel__sev" />
                  ) : null}
                </li>
              );
            })}
          </ul>
        </fieldset>
      ) : null}

      <Textarea name="lateReason" label={hi ? 'अगर क्लेम देर से दर्ज कर रहे हैं, तो वजह बताएँ' : 'If you are filing late, give the reason'} value={lateReason} rows={2} maxLength={500} onChange={(event) => setLateReason(event.target.value)} />
      <div className="pg-actions"><SubmitButton variant="primary" pendingLabel={hi ? 'दर्ज हो रहा है…' : 'Submitting…'}>{hi ? 'क्लेम दर्ज करें' : 'Submit claim'}</SubmitButton></div>
    </form>
  );
}
