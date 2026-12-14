'use client';

import { useActionState, useState } from 'react';
import { Alert } from '@/ui/Alert';
import { Checkbox, Input, Select, Textarea } from '@/ui/Form';
import { SubmitButton } from '@/ui/SubmitButton';
import {
  adminConfigDecisionAction, adminImportDecisionAction, adminRoleDecisionAction, approveAppealAction, cashlessDenialAction, committeeDecideAction,
  decideAboveLimitAction, managerReviewAction, upholdAppealAction,
} from './actions';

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

/** Committee members present, as checkboxes that fill a hidden comma-separated field. */
function MembersPresent({ members, selected, onChange }: { members: CommitteeMember[]; selected: string[]; onChange: (next: string[]) => void }) {
  return (
    <fieldset className="pg-stack pg-stack--tight" style={{ border: 0, padding: 0, margin: 0 }}>
      <legend className="ui-field__label">Other committee members present {members.length ? '' : '(none available)'}</legend>
      {members.map((m) => (
        <Checkbox
          key={m.id} name={`_m-${m.id}`} label={m.name}
          checked={selected.includes(m.id)}
          onChange={(e) => onChange(e.target.checked ? [...selected, m.id] : selected.filter((x) => x !== m.id))}
        />
      ))}
    </fieldset>
  );
}

/** Approve an appealed claim. Above the approver's authority it goes to the approval desk. */
export function AppealApproveForm({ claimNo, suggestedRupees }: { claimNo: string; suggestedRupees: string }) {
  const [error, submit] = useActionState(approveAppealAction, null);
  return (
    <details>
      <summary className="pg-small">Approve the appeal</summary>
      <form action={submit} className="pg-stack pg-stack--tight" style={{ marginTop: 'var(--space-2)' }}>
        <input type="hidden" name="claimNo" value={claimNo} />
        {error ? <Alert tone="critical" role="alert" compact>{error}</Alert> : null}
        <Input type="number" name="amount" label="Approved amount" prefix="₹" min={0} step="0.01" defaultValue={suggestedRupees} hint="Leave as it is to approve the assessed payable." />
        <Textarea name="rationale" label="Why the appeal succeeds" required rows={3} minLength={10} hint="The customer's approval letter repeats this." />
        <div className="pg-actions"><SubmitButton variant="primary" pendingLabel="Saving…">Approve claim</SubmitButton></div>
      </form>
    </details>
  );
}

/** The review committee upholds the original decision: quorum of three and a written reason. */
export function AppealUpholdForm({ claimNo, members }: { claimNo: string; members: CommitteeMember[] }) {
  const [error, submit] = useActionState(upholdAppealAction, null);
  const [selected, setSelected] = useState<string[]>([]);
  return (
    <details>
      <summary className="pg-small">Uphold the decision</summary>
      <form action={submit} className="pg-stack pg-stack--tight" style={{ marginTop: 'var(--space-2)' }}>
        <input type="hidden" name="claimNo" value={claimNo} />
        <input type="hidden" name="memberIds" value={selected.join(',')} />
        {error ? <Alert tone="critical" role="alert" compact>{error}</Alert> : null}
        <MembersPresent members={members} selected={selected} onChange={setSelected} />
        <Textarea name="minutes" label="Reason the decision stands" required rows={3} minLength={20} hint="Recorded as the committee minutes. The letter names the committee and the escalation route." />
        <div className="pg-actions"><SubmitButton variant="secondary" pendingLabel="Saving…">Uphold decision</SubmitButton></div>
      </form>
    </details>
  );
}

/** A claims manager confirms a recommended cashless denial or returns it to the medical officers. */
export function CashlessDenialForm({ requestNo }: { requestNo: string }) {
  const [error, submit] = useActionState(cashlessDenialAction, null);
  const [decision, setDecision] = useState<'confirm' | 'return'>('confirm');
  return (
    <details>
      <summary className="pg-small">Decide</summary>
      <form action={submit} className="pg-stack pg-stack--tight" style={{ marginTop: 'var(--space-2)' }}>
        <input type="hidden" name="requestNo" value={requestNo} />
        {error ? <Alert tone="critical" role="alert" compact>{error}</Alert> : null}
        <Select name="decision" label="Decision" value={decision} onChange={(e) => setDecision(e.target.value as typeof decision)}>
          <option value="confirm">Confirm: cashless is not approved</option>
          <option value="return">Return to the medical officers</option>
        </Select>
        <Textarea name="note" required rows={3} minLength={10}
          label={decision === 'confirm' ? 'Reason the hospital and patient are sent' : 'Why you are returning it'}
          hint={decision === 'confirm' ? 'Plain words. The patient is also told they can pay and claim reimbursement.' : 'A medical officer reviews the request again within the hour.'} />
        <div className="pg-actions"><SubmitButton variant={decision === 'confirm' ? 'secondary' : 'primary'} pendingLabel="Saving…">{decision === 'confirm' ? 'Confirm' : 'Return'}</SubmitButton></div>
      </form>
    </details>
  );
}

/** Approve, or send back with a reason, an admin change that needs a second person. */
const ADMIN_ACTIONS = { config: adminConfigDecisionAction, role: adminRoleDecisionAction, import: adminImportDecisionAction } as const;
const SEND_BACK = { config: 'Send back', role: 'Refuse', import: 'Reject' } as const;
const NOTE_HINT = { config: 'Needed if you send it back.', role: 'Needed if you refuse it.', import: 'Needed if you reject it.' } as const;

export function AdminDecisionForm({ id, kind }: { id: string; kind: keyof typeof ADMIN_ACTIONS }) {
  const [error, submit] = useActionState(ADMIN_ACTIONS[kind], null);
  return (
    <form action={submit} className="pg-stack pg-stack--tight">
      <input type="hidden" name="id" value={id} />
      {error ? <Alert tone="critical" role="alert" compact>{error}</Alert> : null}
      <Textarea name="note" label="Note" hint={NOTE_HINT[kind]} rows={2} maxLength={500} />
      <div className="pg-actions">
        <SubmitButton name="decision" value="approve" variant="primary" pendingLabel="Saving…">Approve</SubmitButton>
        <SubmitButton name="decision" value="reject" variant="secondary" pendingLabel="Saving…">{SEND_BACK[kind]}</SubmitButton>
      </div>
    </form>
  );
}
