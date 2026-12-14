'use client';

// "Assignment rules" on the manager's team page: take live rules out and add one rule in a single change, with a reason.
// The people offered follow the line and region chosen. The server builds the new version from the live rules and checks
// every person again, so this list is a convenience, not the check.
import { useActionState, useState } from 'react';
import { Alert, Checkbox, Select, SubmitButton, Textarea } from '@/ui';
import { draftAssignmentRulesAction, withdrawAssignmentRulesAction, type RulesState } from './actions';

type Person = { id: string; name: string; senior: boolean; lines: string[]; regions: string[]; openClaims: number };
type Rule = { id: string; words: string };

const CLAIM_TYPES: Record<'health' | 'motor', Array<{ value: string; label: string }>> = {
  health: [{ value: 'cashless', label: 'Cashless' }, { value: 'reimbursement', label: 'Reimbursement' }, { value: 'death', label: 'Death' }],
  motor: [{ value: 'own_damage', label: 'Own damage' }, { value: 'theft', label: 'Theft' }, { value: 'third_party', label: 'Third party' }, { value: 'death', label: 'Death' }],
};

const LANES = [
  { value: 'fast', label: 'Fast lane' }, { value: 'standard', label: 'Standard' }, { value: 'complex', label: 'Complex' }, { value: 'suspicious', label: 'Suspicious' },
];

export function AssignmentRulesForm({ rules, lines, regions, anyRegion, people }: { rules: Rule[]; lines: Array<'health' | 'motor'>; regions: string[]; anyRegion: boolean; people: Person[] }) {
  const [state, action] = useActionState<RulesState, FormData>(draftAssignmentRulesAction, null);
  const entered = state?.entered;
  const text = (k: string) => (typeof entered?.[k] === 'string' ? (entered[k] as string) : '');
  const list = (k: string) => (Array.isArray(entered?.[k]) ? (entered[k] as string[]) : []);
  const [line, setLine] = useState<string>(text('line'));
  const [region, setRegion] = useState<string>(text('region') || (anyRegion ? '' : regions[0] ?? ''));
  const offered = people.filter((p) => line && p.lines.includes(line) && (!region || !p.regions.length || p.regions.includes(region)));
  const formKey = state?.error ? `error:${state.error}` : state?.done ?? 'rules';

  return (
    <form key={formKey} action={action} className="pg-stack ops-rules__form" aria-describedby="rules-form-note">
      <p id="rules-form-note" className="pg-small pg-muted">
        Your change goes to the administrator, who tests it against recent claims and approves it. It works from the date they set.
      </p>
      {rules.length ? (
        <fieldset className="ops-rules__set">
          <legend className="pg-small">Take out</legend>
          {rules.map((r) => (
            <Checkbox key={r.id} id={`rule-remove-${r.id}`} name="remove" value={r.id} label={r.words} defaultChecked={list('remove').includes(r.id)} />
          ))}
        </fieldset>
      ) : null}

      <fieldset className="ops-rules__set">
        <legend className="pg-small">Add a rule</legend>
        <div className="ops-rules__grid">
          <Select id="rule-line" name="line" label="Line" value={line} onChange={(e) => setLine(e.target.value)} placeholder="No new rule">
            {lines.map((l) => <option key={l} value={l}>{l === 'health' ? 'Health' : 'Motor'}</option>)}
          </Select>
          <Select id="rule-region" name="region" label="Region" value={region} onChange={(e) => setRegion(e.target.value)} disabled={!line}>
            {anyRegion ? <option value="">Any region</option> : null}
            {regions.map((r) => <option key={r} value={r}>{r}</option>)}
          </Select>
          <Select id="rule-type" name="claimType" label="Claim type" defaultValue={text('claimType')} disabled={!line} key={`type:${line}`}>
            <option value="">Any type</option>
            {(line === 'health' || line === 'motor' ? CLAIM_TYPES[line] : []).map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </Select>
          <Select id="rule-lane" name="lane" label="Lane" defaultValue={text('lane')} disabled={!line}>
            <option value="">Any lane</option>
            {LANES.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
          </Select>
        </div>
        {line ? (
          offered.length ? (
            <fieldset className="ops-rules__set ops-rules__people">
              <legend className="pg-small">Give these claims first to</legend>
              {offered.map((p) => (
                <Checkbox
                  key={p.id}
                  id={`rule-person-${p.id}`}
                  name="people"
                  value={p.id}
                  defaultChecked={list('people').includes(p.id)}
                  label={p.name}
                  hint={`${p.senior ? 'Senior processor' : 'Claims processor'} · ${p.regions.length ? p.regions.join(', ') : 'every region'} · ${p.openClaims} open`}
                />
              ))}
            </fieldset>
          ) : <p className="pg-small pg-muted">Nobody on your team processes {line} claims in that region.</p>
        ) : <p className="pg-small pg-muted">Choose a line to add a rule, or only take rules out.</p>}
      </fieldset>

      <Textarea id="rule-reason" name="reason" label="Why" rows={2} required minLength={10} maxLength={1000} defaultValue={text('reason')} placeholder="For example: west region motor claims go to the two processors who know the local garages" />
      {state?.error ? <Alert tone="critical" role="alert" compact>{state.error}</Alert> : null}
      {state?.done ? <p className="pg-small" role="status">{state.done}</p> : null}
      <div className="pg-actions">
        <SubmitButton size="sm" pendingLabel="Sending…">Send to the administrator</SubmitButton>
      </div>
    </form>
  );
}

/** The manager takes back their own draft before the administrator approves it. */
export function WithdrawRulesForm({ id }: { id: string }) {
  const [error, action] = useActionState<string | null, FormData>(withdrawAssignmentRulesAction, null);
  return (
    <form action={action} className="pg-stack pg-stack--tight">
      <input type="hidden" name="id" value={id} />
      {error ? <Alert tone="critical" role="alert" compact>{error}</Alert> : null}
      <div className="pg-actions">
        <SubmitButton size="sm" variant="secondary" pendingLabel="Withdrawing…">Withdraw this draft</SubmitButton>
      </div>
    </form>
  );
}
