'use client';

import { useActionState, useId, useRef, useState } from 'react';
import { Alert, Button, Checkbox, Input, SubmitButton, Textarea } from '@/ui';
import { setClockOffsetAction, declareCatastropheAction, endCatastropheAction, setKillSwitchAction } from './actions';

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

/**
 * Pause or resume one decision point. A native dialog asks why and for the typed confirmation; the reason goes into
 * the kill switch record and the audit trail, and a refusal from the server shows in the dialog.
 */
export function KillSwitchDialog({ decisionPoint, scope, active, label, effect }: { decisionPoint: string; scope: string; active: boolean; label: string; effect: string | null }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const pausing = !active;
  const phrase = pausing ? 'PAUSE' : 'RESUME';
  const [typed, setTyped] = useState('');
  const [error, submit, pending] = useActionState(async (previous: string | null, form: FormData) => {
    const result = await setKillSwitchAction(previous, form);
    if (!result) ref.current?.close();
    return result;
  }, null);
  return (
    <>
      <Button variant={pausing ? 'danger' : 'secondary'} size="sm" icon="power" onClick={() => { setTyped(''); ref.current?.showModal(); }}>
        {pausing ? 'Pause' : 'Resume'}
      </Button>
      <dialog ref={ref} className="ui-dialog ui-dialog--sm ui-dialog--danger" aria-labelledby={`${id}-title`}>
        <form action={submit} className="ui-dialog__panel">
          <header className="ui-dialog__header">
            <h2 id={`${id}-title`} className="ui-dialog__title">{pausing ? 'Pause' : 'Resume'}: {label}</h2>
            <Button variant="ghost" size="sm" icon="x" aria-label="Close" onClick={() => ref.current?.close()} />
          </header>
          <div className="ui-dialog__desc">
            <p>{pausing ? (effect ?? 'Automatic decisions at this point stop until resumed. Every case goes to a person.') : 'Automatic decisions at this point start again.'}</p>
          </div>
          {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
          <input type="hidden" name="decisionPoint" value={decisionPoint} />
          <input type="hidden" name="scope" value={scope} />
          <input type="hidden" name="active" value={String(pausing)} />
          <Textarea name="reason" label="Why" rows={2} required minLength={10} maxLength={500} hint="Kept with the switch and in the audit trail." />
          <Input name="confirmation" label={`Type ${phrase} to confirm`} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} required />
          <footer className="ui-dialog__footer">
            <Button variant="ghost" onClick={() => ref.current?.close()}>Cancel</Button>
            <Button type="submit" variant={pausing ? 'danger' : 'primary'} disabled={typed.trim() !== phrase || pending}>
              {pending ? 'Saving…' : pausing ? 'Pause' : 'Resume'}
            </Button>
          </footer>
        </form>
      </dialog>
    </>
  );
}

/** End an active catastrophe event, with the reason; a refusal from the server shows inline. */
export function EndCatastropheForm({ code }: { code: string }) {
  const [error, submit] = useActionState(endCatastropheAction, null);
  return (
    <details>
      <summary className="pg-small">End this event</summary>
      <form action={submit} className="pg-stack pg-stack--tight" style={{ marginTop: 'var(--space-2)' }}>
        {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
        <input type="hidden" name="code" value={code} />
        <Input name="reason" label="Why it is over" required minLength={10} maxLength={500} />
        <div className="pg-actions"><SubmitButton size="sm" variant="secondary" pendingLabel="Ending…">End catastrophe</SubmitButton></div>
      </form>
    </details>
  );
}
