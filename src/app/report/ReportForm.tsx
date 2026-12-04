'use client';

import { useActionState } from 'react';
import { Alert, Button, Card, CardBody, Input, RadioGroup, Textarea } from '@/ui';
import { submitThirdPartyReport } from './actions';

export function ReportForm() {
  const [state, submit, pending] = useActionState(submitThirdPartyReport, null);

  if (state?.ok) {
    return (
      <Alert tone="success" title="Report received" role="status">
        <p>Thank you. Your reference is <strong>{state.reportNo}</strong>. Our team will be in touch if we need anything. Keep this number for your records.</p>
      </Alert>
    );
  }

  return (
    <Card>
      <CardBody>
        <form action={submit} className="pg-stack">
          {state && !state.ok ? <Alert tone="critical" role="alert">{state.error}</Alert> : null}
          <div className="pg-grid">
            <Input name="name" label="Your name" required minLength={2} maxLength={120} />
            <Input name="mobile" label="Your mobile number" required inputMode="numeric" placeholder="10 digits" />
            <Input name="vehicleNo" label="The other vehicle's number" required placeholder="e.g. MH12AB1234" />
            <Input type="date" name="incidentDate" label="Date of the accident" required />
            <Input name="place" label="Where it happened" required minLength={2} maxLength={160} />
          </div>
          <Textarea name="description" label="What happened?" rows={4} required minLength={10} maxLength={2000} />
          <RadioGroup
            name="injury"
            legend="Was anyone injured?"
            options={[{ value: 'no', label: 'No' }, { value: 'yes', label: 'Yes' }]}
            defaultValue="no"
          />
          <div className="pg-actions">
            <Button type="submit" variant="primary" disabled={pending}>{pending ? 'Submitting…' : 'Submit report'}</Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
