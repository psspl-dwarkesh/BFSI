'use client';

import Link from 'next/link';
import { useActionState, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Locale } from '@/i18n/shared';
import { Alert, Checkbox, Input, Select, SubmitButton, Textarea } from '@/ui';
import type { HealthFillKey, HealthFillView } from '@/server/domain/claims/photo-fill';
import { DAMAGE_PANELS, SEVERITIES, type Severity } from './panels';
import { registerCustomerClaim } from './actions';
import { DamagePhotoSuggest, HealthPhotoFill, ReadNote, type AppliedSuggestion, type NoteKind } from './PhotoFill';
import './claim-new.css';

type PolicyOption = { id: string; plan: string; policyNo: string; line: 'health' | 'motor' };
export type NetworkOption = { partnerNo: string; name: string; city: string; type: 'hospital' | 'garage' };

/** Network partners of one type as <optgroup>s by city. */
function PartnerOptions({ network, type }: { network: NetworkOption[]; type: NetworkOption['type'] }) {
  const byCity = new Map<string, NetworkOption[]>();
  for (const p of network) if (p.type === type) byCity.set(p.city, [...(byCity.get(p.city) ?? []), p]);
  return [...byCity.entries()].map(([city, list]) => (
    <optgroup key={city} label={city}>{list.map((p) => <option key={p.partnerNo} value={p.partnerNo}>{p.name}</option>)}</optgroup>
  ));
}

type Values = { incidentDate: string; dischargeDate: string; place: string; description: string; lateReason: string; claimed: string; hospitalNo: string; garageNo: string };
type FillField = 'place' | 'incidentDate' | 'dischargeDate' | 'description' | 'claimed';
const FIELD_OF: Record<HealthFillKey, FillField> = { hospitalName: 'place', admissionDate: 'incidentDate', dischargeDate: 'dischargeDate', diagnosis: 'description', billTotal: 'claimed' };
const KEY_OF = Object.fromEntries(Object.entries(FIELD_OF).map(([k, f]) => [f, k])) as Record<FillField, HealthFillKey>;

/** A read rupee figure ("45230.00") as the customer would type it ("45230"). */
function rupeesForInput(value: string): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return '';
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

export function ClaimForm({ policies, network, preselect, requestKey, locale, photoSuggestions }: {
  policies: PolicyOption[]; network: NetworkOption[]; preselect: NetworkOption | null; requestKey: string; locale: Locale; photoSuggestions: boolean;
}) {
  const [error, submit] = useActionState(registerCustomerClaim, null);
  // Coming from "Start a claim here" in the network finder: open on a policy of the matching line.
  const first = policies.find((p) => p.line === (preselect?.type === 'garage' ? 'motor' : 'health')) ?? policies[0];
  const [policyId, setPolicyId] = useState(preselect ? first.id : policies[0].id);
  const [claimType, setClaimType] = useState((preselect ? first : policies[0]).line === 'health' ? 'reimbursement' : 'own_damage');
  const [values, setValues] = useState<Values>({
    incidentDate: '', dischargeDate: '', place: '', description: '', lateReason: '', claimed: '',
    hospitalNo: preselect?.type === 'hospital' ? preselect.partnerNo : '', garageNo: preselect?.type === 'garage' ? preselect.partnerNo : '',
  });
  // Values the photo reader put in a field. A field keeps its "read from your photo" note while it still holds that value.
  const [applied, setApplied] = useState<Partial<Record<FillField | 'hospitalNo', string>>>({});
  const [fill, setFill] = useState<HealthFillView | null>(null);
  const [panels, setPanels] = useState<Record<string, Severity>>({});
  const [suggestion, setSuggestion] = useState<AppliedSuggestion | null>(null);
  const [photosBusy, setPhotosBusy] = useState(false);
  const health = policies.find((policy) => policy.id === policyId)?.line === 'health';
  const hi = locale === 'hi';
  const panelList = Object.entries(panels).map(([panel, severity]) => ({ panel, severity }));
  const set = (field: keyof Values) => (event: { target: { value: string } }) => setValues((v) => ({ ...v, [field]: event.target.value }));
  const suggested = suggestion?.status === 'suggested' ? new Map(suggestion.panels.map((p) => [p.panel, p.severity as Severity])) : null;

  const togglePanel = (key: string, on: boolean) => setPanels((all) => {
    const next = { ...all };
    if (on) next[key] = next[key] ?? suggested?.get(key) ?? 'minor';
    else delete next[key];
    return next;
  });

  // A photo is read while the customer may keep typing: the fill works from what the form holds when it arrives.
  const latest = useRef({ values, applied });
  useEffect(() => { latest.current = { values, applied }; }, [values, applied]);

  /** Puts what the photos read into the fields the customer has not typed in themselves. */
  const applyFill = (view: HealthFillView | null) => {
    const { values: current, applied: before } = latest.current;
    const nextApplied: typeof applied = {};
    const nextValues = { ...current };
    for (const key of Object.keys(FIELD_OF) as HealthFillKey[]) {
      const field = FIELD_OF[key];
      const untouched = nextValues[field] === '' || nextValues[field] === before[field];
      const slot = view?.slots[key];
      const read = slot?.state === 'filled' ? (key === 'billTotal' ? rupeesForInput(slot.value) : slot.value) : '';
      if (untouched) {
        nextValues[field] = read;
        if (read) nextApplied[field] = read;
      }
    }
    const partner = view?.hospitalPartnerNo ?? '';
    if (current.hospitalNo === '' || current.hospitalNo === before.hospitalNo) {
      nextValues.hospitalNo = partner;
      if (partner) nextApplied.hospitalNo = partner;
    }
    latest.current = { values: nextValues, applied: nextApplied };
    setValues(nextValues);
    setApplied(nextApplied);
    setFill(view);
  };

  const anyReadable = Boolean(fill?.photos.some((p) => p.readable));
  const noteFor = (field: FillField): NoteKind | null => {
    if (!fill || !health) return null;
    if (applied[field] && values[field] === applied[field]) return 'from_photo';
    if (values[field] !== '' || !anyReadable) return null;
    const state = fill.slots[KEY_OF[field]].state;
    return state === 'filled' ? null : state;
  };
  const hint = (field: FillField, base?: ReactNode) => {
    const kind = noteFor(field);
    if (!kind) return base;
    return <>{base ? <>{base} </> : null}<ReadNote kind={kind} locale={locale} /></>;
  };

  const applySuggestion = (next: AppliedSuggestion | null) => {
    setSuggestion(next);
    if (next?.status !== 'suggested') return;
    setPanels((all) => {
      const merged = { ...all };
      for (const p of next.panels) if (!merged[p.panel]) merged[p.panel] = p.severity as Severity;
      return merged;
    });
  };
  const motorDamage = !health && claimType === 'own_damage';

  return (
    <form action={submit} className="pg-stack">
      <input type="hidden" name="key" value={requestKey} />
      {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
      <div className="pg-grid">
        <Select name="policyId" label={hi ? 'पॉलिसी' : 'Policy'} value={policyId} required onChange={(event) => {
          const next = event.target.value;
          const nextHealth = policies.find((policy) => policy.id === next)?.line === 'health';
          setPolicyId(next);
          setClaimType(nextHealth ? 'reimbursement' : 'own_damage');
          // Photos belong to one kind of claim. Values already in the form stay, without the "read from your photo" notes.
          if (nextHealth !== health) { setFill(null); setApplied({}); setSuggestion(null); }
        }}>
          {policies.map((policy) => <option key={policy.id} value={policy.id}>{policy.plan} · {policy.policyNo}</option>)}
        </Select>
        <Select name="claimType" label={hi ? 'क्लेम का प्रकार' : 'Claim type'} value={claimType} required onChange={(event) => {
          setClaimType(event.target.value);
          if (event.target.value !== 'own_damage') setSuggestion(null);
        }}>
          {health ? <option value="reimbursement">{hi ? 'अस्पताल खर्च की प्रतिपूर्ति' : 'Hospital reimbursement'}</option> : (
            <>
              <option value="own_damage">{hi ? 'वाहन को नुकसान' : 'Damage to your vehicle'}</option>
              <option value="theft">{hi ? 'वाहन चोरी' : 'Vehicle theft'}</option>
            </>
          )}
        </Select>
      </div>

      {health ? <HealthPhotoFill locale={locale} onFill={applyFill} onBusy={setPhotosBusy} /> : null}

      <div className="pg-grid">
        <Input type="date" name="incidentDate" label={hi ? 'घटना या अस्पताल में भर्ती की तारीख' : 'Incident or admission date'} value={values.incidentDate} required
          onChange={set('incidentDate')} hint={hint('incidentDate')} />
        {health ? (
          <Input type="date" name="dischargeDate" label={hi ? 'डिस्चार्ज की तारीख' : 'Discharge date'} value={values.dischargeDate} min={values.incidentDate || undefined}
            optional onChange={set('dischargeDate')} hint={hint('dischargeDate')} />
        ) : null}
        <Input name="place" label={health ? (hi ? 'अस्पताल का नाम और जगह' : 'Hospital name and place') : (hi ? 'स्थान' : 'Location')} value={values.place} required minLength={2} maxLength={160}
          onChange={set('place')} hint={health ? hint('place') : undefined} />
        {health ? (
          <Select name="hospitalNo" label={hi ? 'जिस अस्पताल में इलाज हुआ' : 'Hospital where you were treated'} value={values.hospitalNo}
            onChange={set('hospitalNo')}
            hint={<>{hi ? 'अगर अस्पताल हमारे नेटवर्क में नहीं है, तो पहला विकल्प चुनें।' : 'If the hospital is not in our network, keep the first option.'}
              {applied.hospitalNo && values.hospitalNo === applied.hospitalNo ? <> <ReadNote kind="from_photo" locale={locale} /></> : null}</>}>
            <option value="">{hi ? 'नेटवर्क अस्पताल नहीं' : 'Not a network hospital'}</option>
            <PartnerOptions network={network} type="hospital" />
          </Select>
        ) : claimType === 'own_damage' ? (
          <Select name="garageNo" label={hi ? 'मरम्मत के लिए नेटवर्क गैराज' : 'Network garage for repairs'} value={values.garageNo}
            onChange={set('garageNo')}
            hint={<>{hi ? 'नेटवर्क गैराज में कैशलेस मरम्मत: पॉलिसी की कटौतियाँ छोड़कर बिल हम सीधे चुकाते हैं। ' : 'Cashless repair at a network garage: we pay the garage directly, apart from policy deductions. '}<Link href="/c/network?type=garage">{hi ? 'नक्शे पर गैराज देखें' : 'See garages on the map'}</Link></>}>
            <option value="">{hi ? 'बाद में चुनूँगा' : 'I will choose later'}</option>
            <PartnerOptions network={network} type="garage" />
          </Select>
        ) : null}
        {health ? (
          <Input name="claimedRupees" label={hi ? 'अस्पताल के अंतिम बिल की कुल राशि' : 'Final hospital bill total'} value={values.claimed} required inputMode="decimal" prefix="₹"
            pattern="[0-9,]+(\.[0-9]{1,2})?" placeholder={hi ? 'जैसे 85000' : 'e.g. 85000'} onChange={set('claimed')}
            hint={hint('claimed', hi ? 'जितनी राशि का आप क्लेम कर रहे हैं।' : 'The amount you are claiming.')} />
        ) : null}
      </div>
      <Textarea name="description" label={health ? (hi ? 'क्या हुआ? निदान या भर्ती का कारण' : 'What happened? The diagnosis or reason for admission') : (hi ? 'क्या हुआ?' : 'What happened?')}
        value={values.description} rows={4} required minLength={5} maxLength={2000} onChange={set('description')} hint={health ? hint('description') : undefined} />

      {motorDamage ? (
        <fieldset className="cn-panels">
          <legend className="cn-panels__legend">{hi ? 'किन हिस्सों को नुकसान हुआ?' : 'Which parts are damaged?'}</legend>
          <p className="pg-small pg-muted">{hi ? 'सही हिस्से चुनने से हम जल्दी अनुमान दे पाते हैं, और छोटे नुकसान पर तुरंत नकद निपटान का विकल्प भी।' : 'Marking the parts helps us give a quick estimate, and for small damage an instant cash settlement option.'}</p>
          {photoSuggestions ? <DamagePhotoSuggest locale={locale} suggestion={suggestion} onSuggestion={applySuggestion} onBusy={setPhotosBusy} /> : null}
          <input type="hidden" name="panelsJson" value={JSON.stringify(panelList)} />
          <ul className="cn-panels__list" role="list">
            {DAMAGE_PANELS.map((p) => {
              const on = Boolean(panels[p.key]);
              const from = on ? suggested?.get(p.key) : undefined;
              const fromLabel = from ? SEVERITIES.find((s) => s.value === from) : undefined;
              return (
                <li key={p.key} className="cn-panel">
                  <Checkbox id={`panel-${p.key}`} label={hi ? p.hi : p.en} checked={on} onChange={(e) => togglePanel(p.key, e.target.checked)}
                    hint={fromLabel ? <span className="cn-read cn-read--photo">{hi ? `आपकी फ़ोटो से सुझाया गया: ${fromLabel.hi.split(' (')[0]}` : `Suggested from your photos: ${fromLabel.en.split(' (')[0].toLowerCase()}`}</span> : undefined} />
                  {on ? (
                    <Select id={`sev-${p.key}`} label={hi ? `${p.hi}: नुकसान कितना` : `${p.en}: how bad`} labelHidden value={panels[p.key]}
                      onChange={(e) => setPanels((all) => ({ ...all, [p.key]: e.target.value as Severity }))}
                      options={SEVERITIES.map((s) => ({ value: s.value, label: hi ? s.hi : s.en }))} fieldClassName="cn-panel__sev" />
                  ) : null}
                </li>
              );
            })}
          </ul>
          {suggestion?.status === 'suggested' && suggestion.panels.length ? (
            <Checkbox name="photoConfirmed" id="photo-confirmed" required
              label={hi ? 'मैंने नुकसान वाले हिस्से अपने वाहन से मिलाकर जाँच लिए हैं और जो गलत था उसे बदल दिया है।' : 'I checked the damaged parts against my vehicle and changed anything that was wrong.'} />
          ) : null}
        </fieldset>
      ) : null}

      <Textarea name="lateReason" label={hi ? 'अगर क्लेम देर से दर्ज कर रहे हैं, तो वजह बताएँ' : 'If you are filing late, give the reason'} value={values.lateReason} rows={2} maxLength={500} onChange={set('lateReason')} />
      {photosBusy ? <p className="pg-small pg-muted" role="status">{hi ? 'आपकी फ़ोटो का काम पूरा होने तक रुकें।' : 'Wait for your photos to finish.'}</p> : null}
      <div className="pg-actions"><SubmitButton variant="primary" disabled={photosBusy} pendingLabel={hi ? 'दर्ज हो रहा है…' : 'Submitting…'}>{hi ? 'क्लेम दर्ज करें' : 'Submit claim'}</SubmitButton></div>
    </form>
  );
}
