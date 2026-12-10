'use client';

import { useActionState, useState } from 'react';
import { Alert, Button, Checkbox, Input, Select, SubmitButton, Textarea } from '@/ui';
import { submitGarageEstimateAction } from './actions';

type ClaimOption = { claimNo: string; customer: string; hasEstimate: boolean };
type Line = { category: 'part' | 'labour' | 'paint'; description: string; quantity: string; amountRupees: string };

const BLANK: Line = { category: 'part', description: '', quantity: '1', amountRupees: '' };

export function EstimateForm({ claims }: { claims: ClaimOption[] }) {
  const [error, submit] = useActionState(submitGarageEstimateAction, null);
  const [lines, setLines] = useState<Line[]>([{ ...BLANK }]);

  const update = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const addLine = () => setLines((ls) => [...ls, { ...BLANK }]);
  const removeLine = (i: number) => setLines((ls) => (ls.length > 1 ? ls.filter((_, j) => j !== i) : ls));

  const ready = lines.every((l) => l.description.trim() && Number(l.amountRupees) > 0 && Number(l.quantity) > 0);
  const total = lines.reduce((s, l) => s + (Number(l.amountRupees) || 0) * (Number(l.quantity) || 0), 0);

  const linesJson = JSON.stringify(lines.map((l) => ({ category: l.category, description: l.description.trim(), quantity: Number(l.quantity), amountRupees: Number(l.amountRupees) })));

  return (
    <form action={submit} className="pg-stack">
      <input type="hidden" name="linesJson" value={linesJson} />
      {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
      <Select name="claimNo" label="Motor claim" required defaultValue={claims[0]?.claimNo}>
        {claims.map((c) => <option key={c.claimNo} value={c.claimNo}>{c.claimNo} · {c.customer}{c.hasEstimate ? ' (re-submit)' : ''}</option>)}
      </Select>

      <div className="pg-stack pg-stack--tight">
        <span className="pg-small pg-muted">Parts &amp; labour</span>
        {lines.map((l, i) => (
          <div key={i} className="pg-grid" style={{ alignItems: 'flex-end' }}>
            <Select label="Type" labelHidden value={l.category} onChange={(e) => update(i, { category: e.target.value as Line['category'] })}>
              <option value="part">Part</option>
              <option value="labour">Labour</option>
              <option value="paint">Paint</option>
            </Select>
            <Input label="Description" labelHidden placeholder="e.g. Front bumper" value={l.description} maxLength={160} onChange={(e) => update(i, { description: e.target.value })} />
            <Input label="Qty" labelHidden type="number" min={1} max={99} step="1" inputMode="numeric" value={l.quantity} onChange={(e) => update(i, { quantity: e.target.value })} />
            <Input label="Amount" labelHidden type="number" min={1} step="1" inputMode="numeric" prefix="₹" placeholder="Amount" value={l.amountRupees} onChange={(e) => update(i, { amountRupees: e.target.value })} />
            <Button type="button" variant="ghost" icon="x" aria-label={`Remove line ${i + 1}`} onClick={() => removeLine(i)} disabled={lines.length === 1} />
          </div>
        ))}
        <div className="pg-cluster pg-cluster--between">
          <Button type="button" variant="secondary" icon="plus" onClick={addLine}>Add line</Button>
          <span className="pg-small pg-muted">Estimate total ₹{total.toLocaleString('en-IN')}</span>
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
