'use client';

import { useActionState, useState } from 'react';
import { Alert, Checkbox, Input, SubmitButton } from '@/ui';
import { setClockOffsetAction, declareCatastropheAction } from './actions';

/** Demo time travel: shift the demo clock by a number of days so ageing and the scheduler can be shown live. */
export function ClockOffsetForm() {
  const [error, submit] = useActionState(setClockOffsetAction, null);
  return (
    <form action={submit} className="pg-stack pg-stack--tight">
      {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
      <Input type="number" name="days" label="Shift the system clock by (days)" defaultValue="0" step="1" min={-400} max={400} suffix="days" hint="0 resets to real time. Up to 400 days either way." />
      <div className="pg-actions"><SubmitButton size="sm" pendingLabel="Shifting…">Apply clock shift</SubmitButton></div>
    </form>
  );
}

/** Declare catastrophe mode (sensitive): needs affected perils/regions, a duration and an explicit confirm. */
export function DeclareCatastropheForm() {
  const [error, submit] = useActionState(declareCatastropheAction, null);
  const [confirmed, setConfirmed] = useState(false);
  return (
    <details>
      <summary className="pg-small">Declare catastrophe mode</summary>
      <form action={submit} className="pg-stack pg-stack--tight" style={{ marginTop: '0.5rem' }}>
        {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
        <Input name="code" label="Code" required placeholder="e.g. CYC-2026-01" maxLength={32} />
        <Input name="name" label="Name" required placeholder="e.g. Cyclone Mithi" maxLength={120} />
        <Input name="perils" label="Perils (comma-separated)" required placeholder="cyclone, flood" />
        <Input name="regions" label="Regions (comma-separated)" required placeholder="MH, GJ" />
        <Input type="number" name="days" label="Active for (days)" defaultValue="7" min={1} max={365} suffix="days" />
        <Checkbox name="confirm" label="I confirm declaring catastrophe mode. Relaxations apply in the affected regions." checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
        <div className="pg-actions"><SubmitButton size="sm" variant="danger" disabled={!confirmed} pendingLabel="Declaring…">Declare catastrophe</SubmitButton></div>
      </form>
    </details>
  );
}
