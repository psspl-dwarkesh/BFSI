'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { formatDate, type Locale } from '@/i18n/shared';
import type { Plan } from '@/server/domain/sales/catalogue';
import type { Bilingual } from '@/server/engines/types';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { Checkbox, Input, RadioGroup, Select } from '@/ui/Form';
import { SubmitButton } from '@/ui/SubmitButton';
import { startAction } from '../../actions';
import { GENDER_COPY, RELATION_COPY, rupeesText, stateText, t, type ActionState } from '../../copy';

type AddOn = { code: string; label: Bilingual; effect: Bilingual | null; ratePercent: number };
type Prefill = { name: string; dob: string | null; gender: string | null };
type Row = { id: number; name: string; relation: string; dob: string; gender: string };

const NOMINEES = ['spouse', 'son', 'daughter', 'father', 'mother', 'brother', 'sister', 'other'];

/**
 * Choose the options and who or what to cover, then get a price. Nothing is pre-selected beyond the plan's reference
 * sum insured; add-ons are never ticked for the customer. Each submit carries its own request key.
 */
export function BuyForm({ plan, addOns, prefill, today, requestKey, locale }: {
  plan: Plan; addOns: AddOn[]; prefill: Prefill; today: string; requestKey: string; locale: Locale;
}) {
  const hi = locale === 'hi';
  const [state, submit] = useActionState<ActionState, FormData>(startAction, null);
  const key = state?.key ?? requestKey;
  const error = state && !state.ok ? stateText(state, hi) : null;
  const errorRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error, state]);

  return (
    // React resets a form after its action. Success moves on to the application, so the only reset that ever lands
    // is after an error, where it would wipe every member, vehicle and nominee detail. Cancelling it keeps them.
    <form action={submit} onReset={(event) => event.preventDefault()} className="pg-stack pg-stack--loose">
      <input type="hidden" name="planCode" value={plan.code} />
      <input type="hidden" name="line" value={plan.line} />
      <input type="hidden" name="key" value={key} />
      {error ? (
        <div ref={errorRef} tabIndex={-1}>
          <Alert tone="critical" role="alert" title={hi ? 'कीमत नहीं बन सकी' : 'We could not price this yet'}>{error}</Alert>
        </div>
      ) : null}
      {plan.line === 'health' ? <HealthFields plan={plan} addOns={addOns} prefill={prefill} today={today} hi={hi} locale={locale} /> : <MotorFields plan={plan} addOns={addOns} today={today} hi={hi} locale={locale} />}

      <fieldset className="pl-fieldset">
        <legend>{hi ? 'नामित व्यक्ति (वैकल्पिक)' : 'Nominee (optional)'}</legend>
        <p className="pg-small pg-muted">{hi ? 'जिसे आपके न रहने पर क्लेम की राशि मिलेगी।' : 'The person who receives a claim payment if you are not there.'}</p>
        <div className="pl-row">
          <Input name="nomineeName" label={hi ? 'नाम' : 'Name'} autoComplete="off" maxLength={80} />
          <Select name="nomineeRelation" label={hi ? 'आपसे रिश्ता' : 'Relation to you'} placeholder={hi ? 'चुनें' : 'Choose'}
            options={NOMINEES.map((r) => ({ value: r, label: t(RELATION_COPY[r], hi) }))} />
        </div>
      </fieldset>

      <div className="pg-actions">
        <SubmitButton variant="primary" size="lg" iconEnd="arrow-right" pendingLabel={hi ? 'कीमत निकाली जा रही है…' : 'Working out your price…'}>
          {hi ? 'मेरी कीमत देखें' : 'See my price'}
        </SubmitButton>
      </div>
      <p className="pg-small pg-muted">{hi ? 'कीमत देखने से कोई भुगतान नहीं होता। अगले चरण में आप कुछ सवालों के जवाब देंगे।' : 'Seeing your price does not commit you to anything. Next, you answer a few questions.'}</p>
    </form>
  );
}

function AddOnFields({ addOns, hi, hint }: { addOns: AddOn[]; hi: boolean; hint?: string }) {
  if (!addOns.length) return null;
  return (
    <fieldset className="pl-fieldset">
      <legend>{hi ? 'ऐड-ऑन (वैकल्पिक)' : 'Add-ons (optional)'}</legend>
      {hint ? <p className="pg-small pg-muted">{hint}</p> : null}
      {addOns.map((a) => (
        <Checkbox key={a.code} id={`addon-${a.code}`} name="addOns" value={a.code}
          label={hi ? `${a.label.hi} (प्रीमियम का +${a.ratePercent}%)` : `${a.label.en} (+${a.ratePercent}% of premium)`}
          hint={a.effect ? t(a.effect, hi) : undefined} />
      ))}
    </fieldset>
  );
}

function HealthFields({ plan, addOns, prefill, today, hi, locale }: { plan: Extract<Plan, { line: 'health' }>; addOns: AddOn[]; prefill: Prefill; today: string; hi: boolean; locale: Locale }) {
  const relations = [...plan.members.adultRelations, ...plan.members.childRelations];
  const max = plan.members.maxAdults + plan.members.maxChildren;
  // Start with the buyer when they fit the plan's joining ages (a senior plan is often bought for a parent).
  const buyerAge = prefill.dob ? ageOn(prefill.dob, today) : null;
  const buyerFits = buyerAge === null || (buyerAge >= plan.entryAge.adultMin && buyerAge <= plan.entryAge.adultMax);
  const firstRelation = plan.members.adultRelations.includes('self') && (buyerFits || plan.members.selfRequired)
    ? 'self'
    : plan.members.adultRelations.find((r) => r === 'father') ?? plan.members.adultRelations.find((r) => r !== 'self') ?? plan.members.adultRelations[0];
  const startsWithSelf = firstRelation === 'self';
  const [rows, setRows] = useState<Row[]>([{
    id: 1, name: startsWithSelf ? prefill.name : '', relation: firstRelation, dob: startsWithSelf ? prefill.dob ?? '' : '', gender: startsWithSelf ? prefill.gender ?? '' : '',
  }]);
  const [focusId, setFocusId] = useState<number | null>(null);
  useEffect(() => {
    if (focusId !== null) document.getElementById(`member-name-${focusId}`)?.focus();
  }, [focusId]);
  const add = () => {
    const id = Math.max(...rows.map((r) => r.id)) + 1;
    const used = new Set(rows.map((r) => r.relation));
    const next = relations.find((r) => !used.has(r) || plan.members.childRelations.includes(r)) ?? relations[0];
    setRows([...rows, { id, name: '', relation: next, dob: '', gender: '' }]);
    setFocusId(id);
  };
  const remove = (id: number) => {
    setRows(rows.filter((r) => r.id !== id));
    setFocusId(null);
    document.getElementById('member-add')?.focus();
  };
  const si = plan.sumInsuredOptionsPaise;

  return (
    <>
      <fieldset className="pl-fieldset">
        <legend>{hi ? 'आपका कवर' : 'Your cover'}</legend>
        <Select name="sumInsuredPaise" label={hi ? 'बीमा राशि' : 'Sum insured'} required defaultValue={String(plan.referenceSumInsuredPaise)}
          hint={plan.cover === 'floater' ? (hi ? 'पूरे परिवार के लिए हर साल एक साझा राशि।' : 'One shared amount for everyone, each year.') : (hi ? 'हर पॉलिसी साल के लिए।' : 'For each policy year.')}
          options={si.map((p) => ({ value: String(p), label: rupeesText(p, hi) }))} />
        {plan.deductibleOptionsPaise.length > 1 ? (
          <RadioGroup name="deductiblePaise" inline defaultValue="0"
            legend={hi ? 'कटौती योग्य राशि' : 'Deductible'}
            hint={hi ? 'हर साल क्लेम का पहला हिस्सा आप देते हैं, बदले में प्रीमियम कम होता है।' : 'You pay the first part of claims each year, and your premium is lower.'}
            options={plan.deductibleOptionsPaise.map((d) => ({ value: String(d), label: d === 0 ? (hi ? 'कोई नहीं' : 'None') : rupeesText(d, hi) }))} />
        ) : <input type="hidden" name="deductiblePaise" value="0" />}
      </fieldset>

      <AddOnFields addOns={addOns} hi={hi} />

      <fieldset className="pl-fieldset">
        <legend>{hi ? 'किसे कवर करना है' : 'Who to cover'}</legend>
        <p className="pg-small pg-muted">
          {plan.cover === 'individual'
            ? (hi ? `एक व्यक्ति, जुड़ते समय उम्र ${plan.entryAge.adultMin} से ${plan.entryAge.adultMax} साल।` : `One person, aged ${plan.entryAge.adultMin} to ${plan.entryAge.adultMax} when they join.`)
            : plan.members.maxChildren > 0
              ? (hi ? `${plan.members.maxAdults} वयस्क और ${plan.members.maxChildren} बच्चे तक। आप स्वयं ज़रूर शामिल हों।` : `Up to ${plan.members.maxAdults} adults and ${plan.members.maxChildren} children. You must be one of them.`)
              : (hi ? `${plan.members.maxAdults} लोग तक, जुड़ते समय उम्र ${plan.entryAge.adultMin} से ${plan.entryAge.adultMax} साल।` : `Up to ${plan.members.maxAdults} people, aged ${plan.entryAge.adultMin} to ${plan.entryAge.adultMax} when they join.`)}
          {' '}{hi ? 'उम्र सीमा से बाहर होने पर एक अंडरराइटर देखते हैं।' : 'Outside these ages, an underwriter takes a look.'}
        </p>
        {rows.map((r, i) => (
          <div key={r.id} className="pl-member pg-stack" role="group" aria-labelledby={`member-title-${r.id}`}>
            <div className="pl-member__head">
              <h3 id={`member-title-${r.id}`} className="pl-member__title">{hi ? `व्यक्ति ${i + 1}` : `Person ${i + 1}`}</h3>
              {i > 0 ? (
                <Button size="sm" variant="ghost" icon="trash" onClick={() => remove(r.id)}>
                  {hi ? 'हटाएँ' : 'Remove'}<span className="visually-hidden"> {hi ? `व्यक्ति ${i + 1}` : `person ${i + 1}`}</span>
                </Button>
              ) : null}
            </div>
            <div className="pl-row">
              <Input id={`member-name-${r.id}`} name="memberName" label={hi ? 'पूरा नाम' : 'Full name'} required minLength={2} maxLength={80} defaultValue={r.name} autoComplete={i === 0 && r.relation === 'self' ? 'name' : 'off'} />
              <Select id={`member-rel-${r.id}`} name="memberRelation" label={hi ? 'आपसे रिश्ता' : 'Relation to you'} required defaultValue={r.relation}
                options={relations.map((rel) => ({ value: rel, label: t(RELATION_COPY[rel] ?? { en: rel, hi: rel }, hi) }))} />
              <Input id={`member-dob-${r.id}`} name="memberDob" type="date" label={hi ? 'जन्म तिथि' : 'Date of birth'} required max={today} min="1900-01-01" defaultValue={r.dob}
                autoComplete={i === 0 && r.relation === 'self' ? 'bday' : 'off'} />
              <Select id={`member-gender-${r.id}`} name="memberGender" label={hi ? 'लिंग (वैकल्पिक)' : 'Gender (optional)'} defaultValue={r.gender} placeholder={hi ? 'नहीं बताना' : 'Prefer not to say'}
                options={Object.entries(GENDER_COPY).map(([value, label]) => ({ value, label: t(label, hi) }))} />
            </div>
          </div>
        ))}
        {rows.length < max ? (
          <div>
            <Button id="member-add" size="sm" icon="plus" onClick={add}>{hi ? 'एक व्यक्ति जोड़ें' : 'Add a person'}</Button>
          </div>
        ) : <p className="pg-small pg-muted" id="member-add" tabIndex={-1}>{hi ? 'इस प्लान में इतने ही लोग हो सकते हैं।' : 'This plan covers this many people at most.'}</p>}
        <p className="pg-small pg-muted">{hi ? `कीमत हर व्यक्ति की ${formatDate(today, locale)} की उम्र से तय होती है।` : `Prices use each person's age on ${formatDate(today, locale)}.`}</p>
      </fieldset>
    </>
  );
}

/** Whole years between a date of birth and a day (both YYYY-MM-DD). */
function ageOn(dob: string, day: string): number {
  const [by, bm, bd] = dob.split('-').map(Number);
  const [y, m, d] = day.split('-').map(Number);
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}

function MotorFields({ plan, addOns, today, hi }: { plan: Extract<Plan, { line: 'motor' }>; addOns: AddOn[]; today: string; hi: boolean; locale: Locale }) {
  const year = Number(today.slice(0, 4));
  const comprehensive = plan.cover === 'comprehensive';
  return (
    <>
      <fieldset className="pl-fieldset">
        <legend>{hi ? 'आपकी कार' : 'Your car'}</legend>
        <div className="pl-row">
          <Input name="regNo" label={hi ? 'पंजीकरण नंबर' : 'Registration number'} required minLength={4} maxLength={14} autoComplete="off" autoCapitalize="characters" spellCheck={false}
            hint={hi ? 'जैसे MH12AB1234' : 'For example MH12AB1234'} />
          <Input name="make" label={hi ? 'कंपनी' : 'Make'} required minLength={2} maxLength={40} hint={hi ? 'जैसे Maruti' : 'For example Maruti'} />
          <Input name="model" label={hi ? 'मॉडल' : 'Model'} required minLength={2} maxLength={40} hint={hi ? 'जैसे Baleno' : 'For example Baleno'} />
        </div>
        <div className="pl-row">
          <Input name="manufactureYear" type="number" inputMode="numeric" label={hi ? 'निर्माण वर्ष' : 'Year made'} required min={1980} max={year} step={1} />
          <Input name="cc" type="number" inputMode="numeric" label={hi ? 'इंजन (cc)' : 'Engine size (cc)'} required min={600} max={7000} step={1} hint={hi ? 'आरसी पर लिखा होता है' : 'Shown on your registration certificate'} />
          {comprehensive ? (
            <Input name="exShowroomRupees" type="number" inputMode="numeric" label={hi ? 'नई कार की शोरूम कीमत' : 'Showroom price when new'} prefix="₹" required min={100000} max={50000000} step={1}
              hint={hi ? 'इससे बीमित मूल्य (IDV) तय होता है' : 'This sets the insured value (IDV)'} />
          ) : null}
        </div>
      </fieldset>

      <fieldset className="pl-fieldset">
        <legend>{hi ? 'आपकी मौजूदा पॉलिसी' : 'Your current policy'}</legend>
        <p className="pg-small pg-muted">{hi ? 'किसी भी बीमा कंपनी की। अगर कार नई है, तो इसे खाली छोड़ दें।' : 'With any insurer. Leave this empty if the car is new.'}</p>
        <div className="pl-row">
          <Input name="previousPolicyEnd" type="date" label={hi ? 'समाप्ति तिथि (वैकल्पिक)' : 'End date (optional)'} hint={hi ? 'नई पॉलिसी उसके अगले दिन से शुरू होगी।' : 'Your new policy starts the day after.'} />
          {comprehensive ? (
            <Select name="previousNcbPercent" label={hi ? 'मौजूदा नो-क्लेम बोनस' : 'Current no-claim bonus'} defaultValue="0"
              options={[0, 20, 25, 35, 45, 50].map((n) => ({ value: String(n), label: n === 0 ? (hi ? 'कोई नहीं' : 'None') : `${n}%` }))} />
          ) : <input type="hidden" name="previousNcbPercent" value="0" />}
        </div>
        {comprehensive ? (
          <RadioGroup name="claimedLastYear" inline defaultValue="no" legend={hi ? 'क्या आपने पिछले पॉलिसी साल में क्लेम किया?' : 'Did you claim in the last policy year?'}
            hint={hi ? 'क्लेम होने पर नो-क्लेम बोनस आगे नहीं जाता।' : 'A claim means the no-claim bonus does not carry over.'}
            options={[{ value: 'no', label: hi ? 'नहीं' : 'No' }, { value: 'yes', label: hi ? 'हाँ' : 'Yes' }]} />
        ) : <input type="hidden" name="claimedLastYear" value="no" />}
        <Input name="financier" label={hi ? 'लोन देने वाला बैंक (वैकल्पिक)' : 'Loan from (optional)'} maxLength={80} hint={hi ? 'अगर कार लोन पर है' : 'If the car is on a loan'} />
      </fieldset>

      {comprehensive ? (
        <fieldset className="pl-fieldset">
          <legend>{hi ? 'आपका कवर' : 'Your cover'}</legend>
          <RadioGroup name="deductiblePaise" inline defaultValue="0" legend={hi ? 'आपकी चुनी कटौती' : 'Voluntary deductible'}
            hint={hi ? 'हर क्लेम पर यह राशि आप देते हैं, बदले में प्रीमियम कम होता है।' : 'You pay this much of each claim, and your premium is lower.'}
            options={plan.voluntaryDeductibleOptionsPaise.map((d) => ({ value: String(d), label: d === 0 ? (hi ? 'कोई नहीं' : 'None') : rupeesText(d, hi) }))} />
        </fieldset>
      ) : <input type="hidden" name="deductiblePaise" value="0" />}

      <AddOnFields addOns={addOns} hi={hi}
        hint={comprehensive ? (hi ? `ज़ीरो डेप्रिसिएशन ${plan.zeroDepreciationMaxAgeYears} साल से नई कारों के लिए है।` : `Zero depreciation is for cars under ${plan.zeroDepreciationMaxAgeYears} years old.`) : undefined} />
    </>
  );
}
