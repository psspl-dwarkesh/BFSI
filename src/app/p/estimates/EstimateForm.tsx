'use client';

import { useActionState, useState, type ReactNode } from 'react';
import { formatINR } from '@/server/core/money';
import { Alert, Button, Checkbox, Input, Select, SubmitButton, Textarea } from '@/ui';
import { submitGarageEstimateAction, type EstimateState } from './actions';

type ClaimOption = { claimNo: string; customer: string; hasEstimate: boolean };
type Line = { category: 'part' | 'labour' | 'paint'; description: string; quantity: string; amountRupees: string };

const BLANK: Line = { category: 'part', description: '', quantity: '1', amountRupees: '' };
const NOT_SENT: EstimateState = { error: null, sent: null };

function EstimateSent({ sent }: { sent: NonNullable<EstimateState['sent']> }) {
  return sent.authorised ? (
    <Alert tone="success" title="Repair authorised" role="status">
      The estimate on {sent.claimNo} is within the guided estimate and the repair is authorised. You can start the repair from repairs and delivery.
    </Alert>
  ) : (
    <Alert tone="info" title="Estimate sent for review" role="status">
      An assessor reviews the estimate on {sent.claimNo}, usually within a working day. We will tell you when it is decided.
      {sent.reasons.length ? <ul className="pg-small">{sent.reasons.map((r) => <li key={r}>{r}</li>)}</ul> : null}
    </Alert>
  );
}

/** Rendered whether or not an estimate is due, so the result stays on screen after the job leaves the list. */
export function EstimateForm({ claims, empty }: { claims: ClaimOption[]; empty: ReactNode }) {
  const [state, submit] = useActionState(submitGarageEstimateAction, NOT_SENT);
  return (
    <div className="pg-stack">
      {state.sent ? <EstimateSent sent={state.sent} /> : null}
      {claims.length
        ? <EstimateFields key={state.sent ? `sent-${state.sent.claimNo}` : 'new'} claims={claims} error={state.error} submit={submit} />
        : state.sent ? null : empty}
    </div>
  );
}

function EstimateFields({ claims, error, submit }: { claims: ClaimOption[]; error: string | null; submit: (form: FormData) => void }) {
  const [lines, setLines] = useState<Line[]>([{ ...BLANK }]);

  const update = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const addLine = () => setLines((ls) => [...ls, { ...BLANK }]);
  const removeLine = (i: number) => setLines((ls) => (ls.length > 1 ? ls.filter((_, j) => j !== i) : ls));

  const ready = lines.every((l) => l.description.trim() && Number(l.amountRupees) > 0 && Number(l.quantity) > 0);
  // Each amount is the line total (quantity already included), as the assessment engine reads it.
  const totalPaise = lines.reduce((s, l) => s + Math.round((Number(l.amountRupees) || 0) * 100), 0);

  const linesJson = JSON.stringify(lines.map((l) => ({ category: l.category, description: l.description.trim(), quantity: Number(l.quantity), amountRupees: Number(l.amountRupees) })));

  return (
    <form action={submit} className="pg-stack">
      <input type="hidden" name="linesJson" value={linesJson} />
      {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
      <Select name="claimNo" label="Motor claim" required defaultValue={claims[0]?.claimNo}>
        {claims.map((c) => <option key={c.claimNo} value={c.claimNo}>{c.claimNo} · {c.customer}{c.hasEstimate ? ' (re-submit)' : ''}</option>)}
      </Select>

      <div className="pg-stack pg-stack--tight">
        <span className="pg-small pg-muted">Parts &amp; labour. Enter the total for each line.</span>
        {lines.map((l, i) => (
          <div key={i} className="pg-grid" style={{ alignItems: 'flex-end' }}>
            <Select label="Type" labelHidden value={l.category} onChange={(e) => update(i, { category: e.target.value as Line['category'] })}>
              <option value="part">Part</option>
              <option value="labour">Labour</option>
              <option value="paint">Paint</option>
            </Select>
            <Input label="Description" labelHidden placeholder="e.g. Front bumper" value={l.description} maxLength={160} onChange={(e) => update(i, { description: e.target.value })} />
            <Input label="Qty" labelHidden type="number" min={1} max={99} step="1" inputMode="numeric" value={l.quantity} onChange={(e) => update(i, { quantity: e.target.value })} />
            <Input label="Line total" labelHidden type="number" min={1} step="1" inputMode="numeric" prefix="₹" placeholder="Line total" value={l.amountRupees} onChange={(e) => update(i, { amountRupees: e.target.value })} />
            <Button type="button" variant="ghost" icon="x" aria-label={`Remove line ${i + 1}`} onClick={() => removeLine(i)} disabled={lines.length === 1} />
          </div>
        ))}
        <div className="pg-cluster pg-cluster--between">
          <Button type="button" variant="secondary" icon="plus" onClick={addLine}>Add line</Button>
          <span className="pg-small pg-muted" aria-live="polite">Estimate total {formatINR(totalPaise)}</span>
        </div>
      </div>

      <Checkbox name="supplementary" value="true" label="This is a supplementary estimate" />
      <Textarea name="note" label="Note" optional maxLength={2000} rows={2} placeholder="Anything the assessor should know about this estimate." />

      <details className="pg-stack pg-stack--tight">
        <summary>Confirm and submit the estimate</summary>
        <p className="pg-small pg-muted">The estimate is compared line by line with our guided estimate, priced from the damaged parts the customer marked. Within tolerance, the repair is authorised automatically. Otherwise an assessor reviews it.</p>
        <div className="pg-actions"><SubmitButton variant="primary" disabled={!ready} pendingLabel="Submitting…">Submit estimate</SubmitButton></div>
      </details>
    </form>
  );
}
