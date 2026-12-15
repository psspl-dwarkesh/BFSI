'use client';

import { useActionState } from 'react';
import type { Locale } from '@/i18n/shared';
import { Alert, Card, CardBody, Input, RadioGroup, SubmitButton, Textarea } from '@/ui';
import { submitThirdPartyReport } from './actions';

const COPY = {
  en: {
    receivedTitle: 'Report received',
    received: (no: string) => <>Thank you. Your reference is <strong>{no}</strong>. Our team will be in touch if we need anything. Keep this number for your records.</>,
    name: 'Your name', mobile: 'Your mobile number', mobileHint: '10 digits', vehicle: "The other vehicle's number", vehicleHint: 'For example MH12AB1234',
    date: 'Date of the accident', place: 'Where it happened', what: 'What happened?', injured: 'Was anyone injured?', no: 'No', yes: 'Yes',
    submit: 'Submit report', submitting: 'Submitting…',
  },
  hi: {
    receivedTitle: 'सूचना मिल गई',
    received: (no: string) => <>धन्यवाद। आपका रेफ़रेंस नंबर <strong>{no}</strong> है। ज़रूरत होने पर हमारी टीम आपसे संपर्क करेगी। यह नंबर संभाल कर रखें।</>,
    name: 'आपका नाम', mobile: 'आपका मोबाइल नंबर', mobileHint: '10 अंक', vehicle: 'दूसरे वाहन का नंबर', vehicleHint: 'उदाहरण: MH12AB1234',
    date: 'दुर्घटना की तारीख', place: 'यह कहाँ हुआ', what: 'क्या हुआ?', injured: 'क्या कोई घायल हुआ?', no: 'नहीं', yes: 'हाँ',
    submit: 'सूचना भेजें', submitting: 'भेजा जा रहा है…',
  },
} as const;

/** `today` is the IST calendar date from the server, so the date picker stops at today. */
export function ReportForm({ locale = 'en', today }: { locale?: Locale; today: string }) {
  const [state, submit] = useActionState(submitThirdPartyReport, null);
  const t = COPY[locale === 'hi' ? 'hi' : 'en'];
  // After an error the form resets to these defaults, so what the person typed stays in place.
  const v = state && !state.ok ? state.values : undefined;

  if (state?.ok) {
    return (
      <Alert tone="success" title={t.receivedTitle} role="status">
        <p>{t.received(state.reportNo)}</p>
      </Alert>
    );
  }

  return (
    <Card>
      <CardBody>
        <form action={submit} className="pg-stack">
          {state && !state.ok ? <Alert tone="critical" role="alert">{state.error}</Alert> : null}
          <div className="pg-grid">
            <Input name="name" label={t.name} required minLength={2} maxLength={120} autoComplete="name" defaultValue={v?.name} />
            <Input name="mobile" label={t.mobile} required inputMode="numeric" pattern="[0-9]{10}" maxLength={10} title={t.mobileHint} placeholder={t.mobileHint} autoComplete="tel-national" defaultValue={v?.mobile} />
            <Input name="vehicleNo" label={t.vehicle} required minLength={4} maxLength={20} placeholder={t.vehicleHint} defaultValue={v?.vehicleNo} />
            <Input type="date" name="incidentDate" label={t.date} required max={today} defaultValue={v?.incidentDate} />
            <Input name="place" label={t.place} required minLength={2} maxLength={160} defaultValue={v?.place} />
          </div>
          <Textarea name="description" label={t.what} rows={4} required minLength={10} maxLength={2000} defaultValue={v?.description} />
          <RadioGroup
            name="injury"
            legend={t.injured}
            options={[{ value: 'no', label: t.no }, { value: 'yes', label: t.yes }]}
            defaultValue={v?.injury === 'yes' ? 'yes' : 'no'}
          />
          <div className="pg-actions">
            <SubmitButton variant="primary" pendingLabel={t.submitting}>{t.submit}</SubmitButton>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
