'use client';

import { useActionState, useState } from 'react';
import { formatINR } from '@/server/core/money';
import { Alert, Button, ButtonLink, Checkbox, Input, KeyValueList, RadioGroup, Select, SubmitButton, Textarea } from '@/ui';
import {
  answerPreauthQueryAction, findInsuredAction, requestEnhancementAction, requestPreauthAction,
  type AnswerQueryState, type EnhancementState, type LookupState, type NewPreauthState,
} from './actions';
import { ROOM_CATEGORIES } from './rooms';

type QueryOption = { requestNo: string; patient: string | null; claimNo: string | null; question: string | null };
type AdmissionOption = { claimNo: string; patient: string | null };

const NOT_ANSWERED: AnswerQueryState = { error: null, answered: null };
const NO_ENHANCEMENT: EnhancementState = { error: null, done: null };

export function AnswerQueryForm({ queries }: { queries: QueryOption[] }) {
  const [state, submit] = useActionState(answerPreauthQueryAction, NOT_ANSWERED);
  const [picked, setPicked] = useState(queries[0]?.requestNo ?? '');
  // After an answer the list shrinks: fall back to the first query still open.
  const selected = queries.find((q) => q.requestNo === picked) ?? queries[0];
  const done = state.answered ? (
    <Alert tone="success" title="Answer sent" role="status">
      Your answer on {state.answered} is with the medical officer. The decision clock restarts from your answer.
    </Alert>
  ) : null;
  if (!selected) {
    return (
      <div className="pg-stack">
        {done}
        <p className="pg-small pg-muted">No open queries. A query from a medical officer appears here with their question.</p>
      </div>
    );
  }
  return (
    <form action={submit} className="pg-stack" key={state.answered ?? 'open'}>
      {done}
      {state.error ? <Alert tone="critical" role="alert">{state.error}</Alert> : null}
      <Select name="requestNo" label="Open query" required value={selected.requestNo} onChange={(e) => setPicked(e.target.value)}>
        {queries.map((q) => <option key={q.requestNo} value={q.requestNo}>{q.requestNo}{q.patient ? ` · ${q.patient}` : ''}{q.claimNo ? ` · ${q.claimNo}` : ''}</option>)}
      </Select>
      <div className="pg-stack pg-stack--tight">
        <p className="pg-small pg-muted" id="preauth-query-label">The medical officer asked</p>
        <blockquote className="pp-quote" aria-labelledby="preauth-query-label">
          {selected.question?.trim() || 'The question was not recorded. Call the claims desk for the details.'}
        </blockquote>
      </div>
      <Textarea name="note" label="Your answer to the medical officer" required minLength={5} maxLength={2000} rows={3}
        placeholder="e.g. Revised discharge summary attached; stay extended for post-op observation." />
      <div className="pg-actions"><SubmitButton variant="primary" pendingLabel="Sending…">Send answer</SubmitButton></div>
    </form>
  );
}

export function EnhancementForm({ admissions }: { admissions: AdmissionOption[] }) {
  const [state, submit] = useActionState(requestEnhancementAction, NO_ENHANCEMENT);
  const d = state.done;
  return (
    <form action={submit} className="pg-stack" key={d?.requestNo ?? 'new'}>
      {d ? (
        d.status === 'approved' ? (
          <Alert tone="success" title="Enhancement authorised" role="status">
            Request {d.requestNo} is authorised for a further {formatINR(d.approvedPaise ?? 0)}.
          </Alert>
        ) : (
          <Alert tone="info" title="Sent to a medical officer" role="status">
            Request {d.requestNo} needs a medical officer&apos;s review. You can follow it on the Enhancement tab.
            {d.reasons.length ? <ul className="pg-small">{d.reasons.map((r) => <li key={r}>{r}</li>)}</ul> : null}
          </Alert>
        )
      ) : null}
      {state.error ? <Alert tone="critical" role="alert">{state.error}</Alert> : null}
      <Select name="claimNo" label="Approved admission" required defaultValue={admissions[0]?.claimNo}>
        {admissions.map((a) => <option key={a.claimNo} value={a.claimNo}>{a.claimNo}{a.patient ? ` · ${a.patient}` : ''}</option>)}
      </Select>
      <div className="pg-grid">
        <Input name="amountRupees" label="Extra amount" type="number" min={1} step="1" inputMode="numeric" required prefix="₹" placeholder="e.g. 45000" />
        <Input name="expectedDays" label="Revised stay (days)" type="number" min={1} max={120} step="1" inputMode="numeric" optional suffix="days" />
      </div>
      <Textarea name="reason" label="Clinical reason for the enhancement" required minLength={10} maxLength={2000} rows={3}
        placeholder="e.g. Intra-op finding needed an additional procedure; estimate revised." />
      <div className="pg-actions"><SubmitButton variant="primary" pendingLabel="Submitting…">Request enhancement</SubmitButton></div>
    </form>
  );
}

const NO_LOOKUP: LookupState = { error: null, found: null };
const NOT_SENT: NewPreauthState = { error: null, done: null };

/** P2 new admission. Remounted with a new key for each request so every round starts clean. */
export function NewPreauthCard() {
  const [round, setRound] = useState(0);
  return <NewPreauthFlow key={round} onAgain={() => setRound((n) => n + 1)} />;
}

function NewPreauthFlow({ onAgain }: { onAgain: () => void }) {
  const [lookup, find] = useActionState(findInsuredAction, NO_LOOKUP);
  const [sent, submit] = useActionState(requestPreauthAction, NOT_SENT);
  const [procedure, setProcedure] = useState('');
  const found = lookup.found;

  if (sent.done) {
    const d = sent.done;
    return (
      <div className="pg-stack" role="status">
        {d.status === 'approved' ? (
          <Alert tone="success" title="Cashless authorised">
            Request {d.requestNo} on claim {d.claimNo} is authorised for {formatINR(d.approvedPaise ?? 0)} under the agreed package. Admit the patient.
            When the patient is ready to go home, raise the discharge request with the final bill.
          </Alert>
        ) : (
          <Alert tone="info" title="Sent to a medical officer">
            Request {d.requestNo} on claim {d.claimNo} needs a medical officer&apos;s review. The 1-hour decision clock has started.
          </Alert>
        )}
        {d.reasons.length ? (
          <div className="pg-stack pg-stack--tight">
            <p className="pg-small pg-muted">Why it needs a person:</p>
            <ul className="pg-small">{d.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
          </div>
        ) : null}
        <div className="pg-actions">
          <Button variant="primary" icon="plus" onClick={onAgain}>Raise another request</Button>
          {d.status === 'approved' ? <ButtonLink href="/p/discharge" variant="secondary">Go to discharge</ButtonLink> : null}
        </div>
      </div>
    );
  }

  const pkg = found?.packages.find((p) => p.code === procedure);
  return (
    <div className="pg-stack">
      <form action={find} className="pg-stack">
        {lookup.error ? <Alert tone="critical" role="alert">{lookup.error}</Alert> : null}
        <div className="pg-grid">
          <Input name="ref" label="E-card or policy number" required minLength={4} maxLength={40} autoComplete="off" spellCheck={false}
            hint="As printed on the patient's health card." defaultValue={found?.ref} />
        </div>
        <div className="pg-actions"><SubmitButton variant={found ? 'secondary' : 'primary'} pendingLabel="Checking…">{found ? 'Check another card' : 'Find the patient'}</SubmitButton></div>
      </form>

      {found ? (
        <form action={submit} className="pg-stack">
          {sent.error ? <Alert tone="critical" role="alert">{sent.error}</Alert> : null}
          <input type="hidden" name="ref" value={found.ref} />
          <KeyValueList columns={3} dense items={[
            { label: 'Policy', value: found.policyNo },
            { label: 'Plan', value: found.planName },
            { label: 'Policyholder', value: found.holder },
          ]} />
          <RadioGroup name="memberId" legend="Patient" required cards
            defaultValue={found.matchedMemberId ?? found.members[0]?.id}
            options={found.members.map((m) => ({ value: m.id, label: m.name, hint: `${m.relation}, ${m.age} years` }))} />
          <Select name="procedureCode" label="Procedure" value={procedure} onChange={(e) => setProcedure(e.target.value)}
            hint={pkg ? `Agreed package rate ${formatINR(pkg.ratePaise)}. Usual stay ${pkg.normalStayDays} day${pkg.normalStayDays === 1 ? '' : 's'}.` : 'Without an agreed package, a medical officer reviews the tariff.'}>
            <option value="">Other treatment (no agreed package)</option>
            {found.packages.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
          </Select>
          <div className="pg-grid">
            <Input name="diagnosis" label="Diagnosis" required minLength={3} maxLength={200} placeholder="e.g. Dengue fever with low platelets" />
            <Select name="roomCategory" label="Room category" required defaultValue="general">
              {ROOM_CATEGORIES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </Select>
          </div>
          <Textarea name="treatmentPlan" label="Planned treatment" required minLength={5} maxLength={2000} rows={2}
            placeholder="e.g. Admit for IV fluids, platelet monitoring and supportive care." />
          <div className="pg-grid">
            <Input name="expectedDays" label="Expected stay" type="number" min={1} max={90} step="1" inputMode="numeric" required suffix="days"
              key={`days-${procedure}`} defaultValue={pkg ? String(Math.max(1, pkg.normalStayDays)) : undefined} />
            <Input name="estimateRupees" label="Estimate" inputMode="decimal" required prefix="₹" pattern="[0-9,]+(\.[0-9]{1,2})?"
              key={`est-${procedure}`} defaultValue={pkg ? String(pkg.ratePaise / 100) : undefined} placeholder="e.g. 45000" />
          </div>
          <Checkbox name="emergency" label="Emergency admission" hint="The patient was admitted before this request." />
          <div className="pg-actions"><SubmitButton variant="primary" pendingLabel="Sending…">Send cashless request</SubmitButton></div>
        </form>
      ) : null}
    </div>
  );
}
