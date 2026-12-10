'use client';

// C15: a customer raises a policy-change request. Kinds are correction, add-on/endorsement, cancellation and
// reinstatement. On success the form resets and the page shows the new request. Bilingual.
import { useActionState, useEffect, useRef } from 'react';
import { Alert, Button, Select, Textarea } from '@/ui';
import { raisePolicyChangeAction, type RequestState } from './actions';

type PolicyOption = { policyNo: string; label: string };

export function PolicyChangeForm({ policies, locale }: { policies: PolicyOption[]; locale: 'en' | 'hi' }) {
  const hi = locale === 'hi';
  const [state, action, pending] = useActionState<RequestState | null, FormData>(raisePolicyChangeAction, null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => { if (state?.ok) formRef.current?.reset(); }, [state?.ok]);

  const kinds: Array<[string, string]> = hi
    ? [['correction', 'किसी जानकारी में सुधार'], ['endorsement', 'सदस्य, वाहन या ऐड-ऑन जोड़ें'], ['cancellation', 'पॉलिसी रद्द करें'], ['reinstatement', 'पॉलिसी दोबारा चालू करें']]
    : [['correction', 'Correct a detail'], ['endorsement', 'Add a member, vehicle or add-on'], ['cancellation', 'Cancel the policy'], ['reinstatement', 'Reinstate the policy']];

  if (!policies.length) {
    return <Alert tone="info">{hi ? 'बदलाव का अनुरोध दर्ज करने के लिए आपके खाते में कोई पॉलिसी नहीं है।' : 'There is no policy on your account to raise a change for.'}</Alert>;
  }

  return (
    <form ref={formRef} action={action} className="pg-stack">
      <Select name="policyNo" label={hi ? 'पॉलिसी' : 'Policy'} required>
        <option value="">{hi ? 'पॉलिसी चुनें' : 'Choose a policy'}</option>
        {policies.map((p) => <option key={p.policyNo} value={p.policyNo}>{p.label}</option>)}
      </Select>
      <Select name="kind" label={hi ? 'आप क्या बदलना चाहते हैं?' : 'What do you want to change?'} required defaultValue="correction">
        {kinds.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </Select>
      <Textarea name="summary" label={hi ? 'विवरण' : 'Details'} rows={4} maxLength={2000} required
        placeholder={hi ? 'जैसे: मेरा पता बदल गया है, कृपया अपडेट करें।' : 'e.g. My address has changed, please update it.'} />
      {state?.error ? <Alert tone="critical" role="alert">{state.error}</Alert> : null}
      {state?.ok ? <Alert tone="success" role="status">{hi ? 'आपका अनुरोध दर्ज हो गया। हम जल्द ही आगे बढ़ेंगे।' : 'Your request is in. We will take it forward shortly.'}</Alert> : null}
      <div className="pg-actions">
        <Button type="submit" variant="primary" icon="arrow-right" disabled={pending}>{hi ? 'अनुरोध भेजें' : 'Send request'}</Button>
      </div>
    </form>
  );
}
