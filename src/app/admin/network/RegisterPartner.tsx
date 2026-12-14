'use client';

// A6: register a hospital or garage with the services it offers and, if the partner sent one, its Google Maps link.
// It starts in the pipeline, off the customer map, until empanelment is complete and it is marked active.

import { useActionState } from 'react';
import { Alert, Input, RadioGroup, Select, SubmitButton } from '@/ui';
import { registerPartnerAction, type RegisterState } from './actions';

const SERVICE_OPTIONS = [
  { value: 'cashless', label: 'Cashless', hint: 'We pay the hospital or garage directly. The customer pays nothing up front.' },
  { value: 'reimbursement', label: 'Reimbursement', hint: 'The customer pays, then claims the money back from us.' },
  { value: 'both', label: 'Both', hint: 'Offers either.' },
];

export function RegisterPartner({ regions }: { regions: string[] }) {
  const [state, register] = useActionState<RegisterState, FormData>(registerPartnerAction, { error: null, done: null });
  return (
    <form action={register} className="pg-stack">
      {state.error ? <Alert tone="critical" role="alert">{state.error}</Alert> : null}
      {state.done ? (
        <Alert tone="success" role="status">
          Registered {state.done.partnerNo}. It stays in the pipeline, off the customer map, until you mark it active.
          {state.done.pinned ? '' : ' It has no map pin yet: the partner can set one from their profile.'}
        </Alert>
      ) : null}
      <div className="pg-grid">
        <Select name="type" label="Type" required defaultValue="">
          <option value="" disabled>Choose</option>
          <option value="hospital">Hospital</option>
          <option value="garage">Garage</option>
        </Select>
        <Input name="name" label="Name" required minLength={3} maxLength={120} autoComplete="organization" />
        <Input name="city" label="City" required minLength={2} maxLength={60} autoComplete="address-level2" />
        <Select name="region" label="Region" required defaultValue={regions.length === 1 ? regions[0] : ''}>
          {regions.length === 1 ? null : <option value="" disabled>Choose</option>}
          {regions.map((r) => <option key={r} value={r}>{r.replace(/^./, (c) => c.toUpperCase())}</option>)}
        </Select>
      </div>
      <Input name="address" label="Address" required minLength={5} maxLength={300} autoComplete="street-address" />
      <RadioGroup name="services" legend="Services offered" options={SERVICE_OPTIONS} cards inline required />
      <Input name="link" type="url" inputMode="url" label="Google Maps link" optional maxLength={2000}
        hint="The link the partner shared from Google Maps. We read the pin from it. Short links work too." placeholder="https://maps.app.goo.gl/…" />
      <div className="pg-actions">
        <SubmitButton pendingLabel="Registering…" icon="plus">Register partner</SubmitButton>
      </div>
    </form>
  );
}
