'use client';

import { useActionState } from 'react';
import type { Locale } from '@/i18n/shared';
import { formatINR } from '@/server/core/money';
import { Alert } from '@/ui/Alert';
import { Checkbox, Select } from '@/ui/Form';
import { SubmitButton } from '@/ui/SubmitButton';
import { requoteAction } from '../actions';
import { stateText, type ActionState } from '../copy';

type AddOn = { code: string; label: { en: string; hi: string }; selected: boolean; deltaPaise: number };
type Choices = { sumInsuredPaise: number | null; deductiblePaise: number; addOns: string[] };

function Result({ state, hi }: { state: ActionState; hi: boolean }) {
  if (!state) return null;
  if (!state.ok) return <Alert tone="critical" role="alert" compact>{stateText(state, hi)}</Alert>;
  if (state.message === 'referral') {
    return (
      <Alert tone="warning" role="status" compact>
        {hi ? 'इस विकल्प के लिए भुगतान से पहले अंडरराइटर की समीक्षा ज़रूरी है। निर्णय होते ही हम आपको बताएँगे।' : 'This choice needs an underwriter to review it before you can pay. We will tell you when they decide.'}
      </Alert>
    );
  }
  return <Alert tone="success" role="status" compact>{hi ? 'आपका कोटेशन अपडेट हो गया है।' : 'Your quote is updated.'}</Alert>;
}

/** Sum insured, deductible and add-ons the engine supports. Only last year's or the customer's own choices are ticked. */
export function QuoteOptionsForm({ renewalNo, locale, line, sumInsuredChoices, deductibles, addOns, chosen }: {
  renewalNo: string; locale: Locale; line: 'health' | 'motor'; sumInsuredChoices: number[]; deductibles: number[]; addOns: AddOn[]; chosen: Choices;
}) {
  const hi = locale === 'hi';
  const [state, submit] = useActionState<ActionState, FormData>(requoteAction, null);
  const inr = (p: number) => formatINR(p, { locale });
  return (
    <form action={submit} className="pg-stack">
      <input type="hidden" name="renewalNo" value={renewalNo} />
      <div className="pg-grid">
        {line === 'health' && chosen.sumInsuredPaise !== null && sumInsuredChoices.length ? (
          <Select name="sumInsuredPaise" label={hi ? 'बीमा राशि' : 'Sum insured'} defaultValue={String(chosen.sumInsuredPaise)}
            hint={hi ? 'बड़ी बढ़ोतरी पर भुगतान से पहले अंडरराइटर समीक्षा करते हैं।' : 'A large increase is reviewed by an underwriter before you pay.'}
            options={sumInsuredChoices.map((v) => ({ value: String(v), label: inr(v) }))} />
        ) : null}
        <Select name="deductiblePaise" label={hi ? 'कटौती योग्य राशि (डिडक्टिबल)' : 'Deductible'} defaultValue={String(chosen.deductiblePaise)}
          hint={hi ? 'हर क्लेम में यह राशि आप खुद देते हैं। ज़्यादा डिडक्टिबल पर प्रीमियम कम होता है।' : 'You pay this much of each claim yourself. A higher deductible lowers the premium.'}
          options={deductibles.map((v) => ({ value: String(v), label: v === 0 ? (hi ? 'कोई नहीं' : 'None') : inr(v) }))} />
      </div>
      {addOns.length ? (
        <fieldset className="rn-addons">
          <legend className="ui-field__label">{hi ? 'ऐड-ऑन' : 'Add-ons'}</legend>
          <p className="ui-field__hint">{hi ? 'हर ऐड-ऑन के साथ कुल प्रीमियम में बदलाव दिखाया गया है। आप जो चुनें, वही जुड़ता है।' : 'Each add-on shows what it changes on the total. Only what you tick is included.'}</p>
          {addOns.map((a) => (
            <Checkbox key={a.code} id={`addon-${a.code}`} name="addOns" value={a.code} defaultChecked={a.selected}
              label={<>{hi ? a.label.hi : a.label.en} <span className="pg-muted pg-num">({a.selected ? (hi ? 'हटाने पर' : 'removing saves') : (hi ? 'जोड़ने पर' : 'adds')} {inr(Math.abs(a.deltaPaise))})</span></>} />
          ))}
        </fieldset>
      ) : null}
      <Result state={state} hi={hi} />
      <div className="pg-actions">
        <SubmitButton variant="secondary" icon="refresh" pendingLabel={hi ? 'कोटेशन बन रहा है…' : 'Updating…'}>{hi ? 'मेरा कोटेशन अपडेट करें' : 'Update my quote'}</SubmitButton>
      </div>
    </form>
  );
}

/** Applies one cross-sell suggestion as a requote. The customer presses it; nothing is added otherwise. */
export function ApplySuggestion({ renewalNo, locale, chosen, addOn, sumInsuredPaise, label }: {
  renewalNo: string; locale: Locale; chosen: Choices; addOn?: string; sumInsuredPaise?: number; label: string;
}) {
  const hi = locale === 'hi';
  const [state, submit] = useActionState<ActionState, FormData>(requoteAction, null);
  const addOns = addOn ? [...new Set([...chosen.addOns, addOn])] : chosen.addOns;
  const si = sumInsuredPaise ?? chosen.sumInsuredPaise;
  return (
    <form action={submit} className="pg-stack pg-stack--tight">
      <input type="hidden" name="renewalNo" value={renewalNo} />
      {si !== null ? <input type="hidden" name="sumInsuredPaise" value={si} /> : null}
      <input type="hidden" name="deductiblePaise" value={chosen.deductiblePaise} />
      {addOns.map((code) => <input key={code} type="hidden" name="addOns" value={code} />)}
      <div><SubmitButton variant="secondary" size="sm" icon="plus" pendingLabel={hi ? 'जोड़ा जा रहा है…' : 'Adding…'}>{label}</SubmitButton></div>
      <Result state={state} hi={hi} />
    </form>
  );
}
