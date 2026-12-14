'use client';

import { useActionState, useState } from 'react';
import { Alert } from '@/ui/Alert';
import { Checkbox, Input, Select, Textarea } from '@/ui/Form';
import { SubmitButton } from '@/ui/SubmitButton';
import { adminConfigDecisionAction, adminImportDecisionAction, adminRoleDecisionAction, committeeDecideAction, decideAboveLimitAction, managerReviewAction } from './actions';

type CommitteeMember = { id: string; name: string };

/** Approve or return a pending above-limit recommendation (maker-checker). */
export function DecideAboveLimitForm({ recommendationId }: { recommendationId: string }) {
  const [error, submit] = useActionState(decideAboveLimitAction, null);
  const [approve, setApprove] = useState(true);
  return (
    <details>
      <summary className="pg-small">Decide</summary>
      <form action={submit} className="pg-stack pg-stack--tight" style={{ marginTop: 'var(--space-2)' }}>
        <input type="hidden" name="recommendationId" value={recommendationId} />
        <input type="hidden" name="approve" value={String(approve)} />
        {error ? <Alert tone="critical" role="alert" compact>{error}</Alert> : null}
        <Select name="_approve" label="Decision" value={String(approve)} onChange={(e) => setApprove(e.target.value === 'true')}>
          <option value="true">Approve</option>
          <option value="false">Return to the recommender</option>
        </Select>
        <Textarea name="rationale" label="Rationale" required rows={3} minLength={1} />
        <div className="pg-actions"><SubmitButton variant={approve ? 'primary' : 'secondary'} pendingLabel="Saving…">{approve ? 'Approve' : 'Return'}</SubmitButton></div>
      </form>
    </details>
  );
}

/** Manager forwards a rejection/reduction to the committee, or returns it for more work. */
export function ManagerReviewForm({ recommendationId }: { recommendationId: string }) {
  const [error, submit] = useActionState(managerReviewAction, null);
  const [forward, setForward] = useState(true);
  return (
    <details>
      <summary className="pg-small">Review</summary>
      <form action={submit} className="pg-stack pg-stack--tight" style={{ marginTop: 'var(--space-2)' }}>
        <input type="hidden" name="recommendationId" value={recommendationId} />
        <input type="hidden" name="forward" value={String(forward)} />
        {error ? <Alert tone="critical" role="alert" compact>{error}</Alert> : null}
        <Select name="_forward" label="Decision" value={String(forward)} onChange={(e) => setForward(e.target.value === 'true')}>
          <option value="true">Forward to the committee</option>
          <option value="false">Return to the recommender</option>
        </Select>
        <Textarea name="note" label="Review note" required rows={3} minLength={10} />
        <div className="pg-actions"><SubmitButton variant="primary" pendingLabel="Saving…">{forward ? 'Forward' : 'Return'}</SubmitButton></div>
      </form>
    </details>
  );
}

/** Committee decides a forwarded recommendation; non-approval outcomes need a quorum of three. */
export function CommitteeDecideForm({ recommendationId, members }: { recommendationId: string; members: CommitteeMember[] }) {
  const [error, submit] = useActionState(committeeDecideAction, null);
  const [outcome, setOutcome] = useState<'approved' | 'partly_approved' | 'rejected' | 'returned'>('partly_approved');
  const [selected, setSelected] = useState<string[]>([]);
  const showAmount = outcome === 'approved' || outcome === 'partly_approved';
  const needsQuorum = outcome !== 'approved';

  return (
    <details>
      <summary className="pg-small">Committee decision</summary>
      <form action={submit} className="pg-stack pg-stack--tight" style={{ marginTop: 'var(--space-2)' }}>
        <input type="hidden" name="recommendationId" value={recommendationId} />
        <input type="hidden" name="memberIds" value={selected.join(',')} />
        {error ? <Alert tone="critical" role="alert" compact>{error}</Alert> : null}
        <Select name="outcome" label="Outcome" value={outcome} required onChange={(e) => setOutcome(e.target.value as typeof outcome)}>
          <option value="approved">Approve in full</option>
          <option value="partly_approved">Partly approve</option>
          <option value="rejected">Reject (upholds the recommendation)</option>
          <option value="returned">Return for more work</option>
        </Select>
        {showAmount ? <Input type="number" name="amount" label="Approved amount (optional)" prefix="₹" min={0} step="0.01" /> : null}
        {needsQuorum ? (
          <fieldset className="pg-stack pg-stack--tight" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="ui-field__label">Other committee members present {members.length ? '' : '(none available)'}</legend>
            {members.map((m) => (
              <Checkbox
                key={m.id} name={`_m-${m.id}`} label={m.name}
                checked={selected.includes(m.id)}
                onChange={(e) => setSelected((prev) => (e.target.checked ? [...prev, m.id] : prev.filter((x) => x !== m.id)))}
              />
            ))}
          </fieldset>
        ) : null}
        <Textarea name="minutes" label="Minutes" required rows={3} minLength={20} hint="Record the discussion. The letter repeats the clause and the appeal route." />
        <div className="pg-actions"><SubmitButton variant="primary" pendingLabel="Saving…">Record decision</SubmitButton></div>
      </form>
    </details>
  );
}

/** Approve, or send back with a reason, an admin change that needs a second person. */
const ADMIN_ACTIONS = { config: adminConfigDecisionAction, role: adminRoleDecisionAction, import: adminImportDecisionAction } as const;
const SEND_BACK = { config: 'Send back', role: 'Refuse', import: 'Reject' } as const;

export function AdminDecisionForm({ id, kind }: { id: string; kind: keyof typeof ADMIN_ACTIONS }) {
  const [error, submit] = useActionState(ADMIN_ACTIONS[kind], null);
  return (
    <form action={submit} className="pg-stack pg-stack--tight">
      <input type="hidden" name="id" value={id} />
      {error ? <Alert tone="critical" role="alert" compact>{error}</Alert> : null}
      <Textarea name="note" label="Note" hint={`Needed if you ${SEND_BACK[kind].toLowerCase()} it.`} rows={2} maxLength={500} />
      <div className="pg-actions">
        <SubmitButton name="decision" value="approve" variant="primary" pendingLabel="Saving…">Approve</SubmitButton>
        <SubmitButton name="decision" value="reject" variant="secondary" pendingLabel="Saving…">{SEND_BACK[kind]}</SubmitButton>
      </div>
    </form>
  );
}
