'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import type { Locale } from '@/i18n/shared';
import type { Bilingual } from '@/server/engines/types';
import { Alert } from '@/ui/Alert';
import { Checkbox, RadioGroup, Select, Textarea } from '@/ui/Form';
import { SubmitButton } from '@/ui/SubmitButton';
import { cancelAction, declareAction, refreshAction, requoteAction, retryIssuanceAction } from '../../actions';
import { rupeesText, stateText, t, type ActionState } from '../../copy';

function useFocusOnError(state: ActionState) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (state && !state.ok) ref.current?.focus(); }, [state]);
  return ref;
}

function ErrorBox({ state, hi, title }: { state: ActionState; hi: boolean; title?: string }) {
  const ref = useFocusOnError(state);
  const error = state && !state.ok ? stateText(state, hi) : null;
  if (!error) return null;
  return <div ref={ref} tabIndex={-1}><Alert tone="critical" role="alert" title={title}>{error}</Alert></div>;
}

type AddOn = { code: string; label: Bilingual; effect: Bilingual | null; ratePercent: number };

/** Change the sum insured, deductible or add-ons. A new quote version replaces the shown one. */
export function ChoicesForm({ proposalNo, line, sumInsuredOptions, deductibleOptions, addOns, chosen, locale }: {
  proposalNo: string; line: 'health' | 'motor'; sumInsuredOptions: number[]; deductibleOptions: number[]; addOns: AddOn[];
  chosen: { sumInsuredPaise: number | null; deductiblePaise: number; addOns: string[] }; locale: Locale;
}) {
  const hi = locale === 'hi';
  const [state, submit] = useActionState<ActionState, FormData>(requoteAction, null);
  return (
    // React resets a form after its action; after an error that would undo the change the customer just made.
    // After a save the defaults are the saved choice anyway, so cancelling the reset loses nothing.
    <form action={submit} onReset={(event) => event.preventDefault()} className="pg-stack">
      <input type="hidden" name="proposalNo" value={proposalNo} />
      <ErrorBox state={state} hi={hi} />
      {state?.ok ? <Alert tone="success" role="status" compact>{hi ? 'नई कीमत ऊपर दिख रही है।' : 'The new price is shown above.'}</Alert> : null}
      {line === 'health' && sumInsuredOptions.length ? (
        <Select name="sumInsuredPaise" label={hi ? 'बीमा राशि' : 'Sum insured'} defaultValue={String(chosen.sumInsuredPaise ?? '')}
          options={sumInsuredOptions.map((p) => ({ value: String(p), label: rupeesText(p, hi) }))} />
      ) : null}
      {deductibleOptions.length > 1 ? (
        <RadioGroup name="deductiblePaise" inline defaultValue={String(chosen.deductiblePaise)}
          legend={line === 'health' ? (hi ? 'कटौती योग्य राशि' : 'Deductible') : (hi ? 'आपकी चुनी कटौती' : 'Voluntary deductible')}
          options={deductibleOptions.map((d) => ({ value: String(d), label: d === 0 ? (hi ? 'कोई नहीं' : 'None') : rupeesText(d, hi) }))} />
      ) : <input type="hidden" name="deductiblePaise" value={String(chosen.deductiblePaise)} />}
      {addOns.length ? (
        <fieldset className="pl-fieldset">
          <legend>{hi ? 'ऐड-ऑन (वैकल्पिक)' : 'Add-ons (optional)'}</legend>
          {addOns.map((a) => (
            <Checkbox key={a.code} id={`choice-${a.code}`} name="addOns" value={a.code} defaultChecked={chosen.addOns.includes(a.code)}
              label={hi ? `${a.label.hi} (प्रीमियम का +${a.ratePercent}%)` : `${a.label.en} (+${a.ratePercent}% of premium)`}
              hint={a.effect ? t(a.effect, hi) : undefined} />
          ))}
        </fieldset>
      ) : null}
      <div className="pg-actions">
        <SubmitButton variant="secondary" icon="refresh" pendingLabel={hi ? 'कीमत बदली जा रही है…' : 'Updating the price…'}>{hi ? 'कीमत बदलें' : 'Update the price'}</SubmitButton>
      </div>
    </form>
  );
}

/** The quote has expired: get today's price for the same choices. */
export function RefreshForm({ proposalNo, locale }: { proposalNo: string; locale: Locale }) {
  const hi = locale === 'hi';
  const [state, submit] = useActionState<ActionState, FormData>(refreshAction, null);
  return (
    <form action={submit} className="pg-stack">
      <input type="hidden" name="proposalNo" value={proposalNo} />
      <ErrorBox state={state} hi={hi} />
      <div><SubmitButton variant="primary" size="sm" icon="refresh" pendingLabel={hi ? 'कीमत ली जा रही है…' : 'Getting the price…'}>{hi ? 'आज की कीमत लें' : 'Get today\'s price'}</SubmitButton></div>
    </form>
  );
}

type Question = { key: string; text: Bilingual };

/**
 * The declarations and consent. Nothing is pre-answered. A yes on a health question asks who it is about and what
 * it is; the answers go to the acceptance rules, which accept or pass the application to an underwriter.
 */
export function DeclareForm({ proposalNo, quoteId, line, questions, members, locale }: {
  proposalNo: string; quoteId: string; line: 'health' | 'motor'; questions: Question[]; members: Array<{ index: number; name: string }>; locale: Locale;
}) {
  const hi = locale === 'hi';
  const [state, submit] = useActionState<ActionState, FormData>(declareAction, null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const needsDetail = line === 'health' && ['conditions', 'hospitalised', 'medicines'].some((k) => answers[k] === 'yes');
  return (
    // React resets a form after its action. After an error that would clear every answer, the condition details and
    // the three agreements, while `answers` still shows the details box. Cancelling the reset keeps them in step.
    <form action={submit} className="pg-stack pg-stack--loose" onReset={(event) => event.preventDefault()}
      onChange={(e) => {
        const el = e.target;
        if (el instanceof HTMLInputElement && el.type === 'radio' && questions.some((q) => q.key === el.name)) setAnswers((a) => ({ ...a, [el.name]: el.value }));
      }}>
      <input type="hidden" name="proposalNo" value={proposalNo} />
      <input type="hidden" name="quoteId" value={quoteId} />
      <input type="hidden" name="line" value={line} />
      <ErrorBox state={state} hi={hi} title={hi ? 'जवाब सेव नहीं हुए' : 'Your answers were not saved'} />
      {state?.ok && state.message === 'referred' ? (
        <Alert tone="info" role="status">{hi ? 'धन्यवाद। एक अंडरराइटर आपका आवेदन देखेंगे।' : 'Thank you. An underwriter will look at your application.'}</Alert>
      ) : null}
      {questions.map((q) => (
        <RadioGroup key={q.key} name={q.key} legend={t(q.text, hi)} required inline
          options={[{ value: 'yes', label: hi ? 'हाँ' : 'Yes' }, { value: 'no', label: hi ? 'नहीं' : 'No' }]} />
      ))}
      {needsDetail ? (
        <fieldset className="pl-fieldset">
          <legend>{hi ? 'हमें थोड़ा और बताएँ' : 'Tell us a little more'}</legend>
          <p className="pg-small pg-muted">{hi ? 'जिस व्यक्ति के बारे में हाँ कहा है, उसके लिए बीमारी, भर्ती या दवा और कब से, लिखें। बाकी खाली छोड़ दें।' : 'For each person your yes is about, write the condition, hospital stay or medicine and since when. Leave the others empty.'}</p>
          {members.map((m) => (
            <Textarea key={m.index} id={`cond-${m.index}`} name={`memberCondition_${m.index}`} label={m.name} rows={2} maxLength={500}
              hint={hi ? 'जैसे: 2021 से टाइप 2 डायबिटीज़, रोज़ दवा' : 'For example: type 2 diabetes since 2021, daily medicine'} />
          ))}
        </fieldset>
      ) : null}
      <fieldset className="pl-fieldset">
        <legend>{hi ? 'आपकी सहमति' : 'Your agreement'}</legend>
        <Checkbox id="truthful" name="truthful" required
          label={hi ? 'मेरे जवाब सही और पूरे हैं। मैं समझता/समझती हूँ कि गलत जानकारी से क्लेम पर असर पड़ सकता है।' : 'My answers are true and complete. I understand that wrong information can affect a claim.'} />
        <Checkbox id="dataUse" name="dataUse" required
          label={hi ? 'मैं इस आवेदन और पॉलिसी के लिए अपनी और परिवार की स्वास्थ्य, पहचान और संपर्क जानकारी के उपयोग की सहमति देता/देती हूँ।' : 'I agree that my own and my family\'s health, identity and contact details can be used for this application and policy.'} />
        <Checkbox id="cis" name="cis" required
          label={hi ? 'मैंने ऊपर दी गई मुख्य बातें (ग्राहक सूचना पत्र) पढ़ ली हैं।' : 'I have read the key facts above (the customer information sheet).'} />
      </fieldset>
      <div className="pg-actions">
        <SubmitButton variant="primary" size="lg" iconEnd="arrow-right" pendingLabel={hi ? 'जाँच हो रही है…' : 'Checking…'}>{hi ? 'जवाब भेजें' : 'Send my answers'}</SubmitButton>
      </div>
    </form>
  );
}

/** Withdraw an unpaid application. */
export function CancelForm({ proposalNo, locale }: { proposalNo: string; locale: Locale }) {
  const hi = locale === 'hi';
  const [state, submit] = useActionState<ActionState, FormData>(cancelAction, null);
  return (
    <form action={submit} className="pg-stack">
      <input type="hidden" name="proposalNo" value={proposalNo} />
      <ErrorBox state={state} hi={hi} />
      <Checkbox id="cancel-confirm" name="confirm" label={hi ? 'हाँ, यह आवेदन रद्द करें' : 'Yes, cancel this application'}
        hint={hi ? 'कोई भुगतान नहीं हुआ है, इसलिए कुछ वापस नहीं होना है।' : 'Nothing has been paid, so there is nothing to refund.'} />
      <div><SubmitButton variant="secondary" size="sm" icon="x" pendingLabel={hi ? 'रद्द हो रहा है…' : 'Cancelling…'}>{hi ? 'आवेदन रद्द करें' : 'Cancel application'}</SubmitButton></div>
    </form>
  );
}

/** Paid but not yet issued: try again now. */
export function RetryIssuanceForm({ proposalNo, locale }: { proposalNo: string; locale: Locale }) {
  const hi = locale === 'hi';
  const [state, submit] = useActionState<ActionState, FormData>(retryIssuanceAction, null);
  return (
    <form action={submit} className="pg-stack">
      <input type="hidden" name="proposalNo" value={proposalNo} />
      <ErrorBox state={state} hi={hi} />
      {state?.ok && state.message === 'pending' ? (
        <Alert tone="info" role="status" compact>{hi ? 'अभी भी तैयार हो रही है। तैयार होते ही हम आपको बताएँगे।' : 'Still being prepared. We will tell you as soon as it is ready.'}</Alert>
      ) : null}
      {state?.ok && state.message === 'issued' ? (
        <Alert tone="success" role="status" compact>{hi ? 'आपकी पॉलिसी जारी हो गई है।' : 'Your policy is issued.'}</Alert>
      ) : null}
      <div><SubmitButton variant="secondary" size="sm" icon="refresh" pendingLabel={hi ? 'जाँच हो रही है…' : 'Checking…'}>{hi ? 'फिर से जाँचें' : 'Check again'}</SubmitButton></div>
    </form>
  );
}
