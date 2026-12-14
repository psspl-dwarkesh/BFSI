'use client';

import { useActionState, useState } from 'react';
import { Alert } from '@/ui/Alert';
import { Checkbox, Input, Select, Textarea } from '@/ui/Form';
import { SubmitButton } from '@/ui/SubmitButton';
import { flagPriorityAction, moveLaneAction, raiseQueryAction, reassignClaimAction, reopenClaimAction } from './actions';

type StaffOption = { id: string; name: string };
type DraftItem = { code: string; label: string; why: string };

const LANES = [['fast', 'Fast lane'], ['standard', 'Standard'], ['complex', 'Complex'], ['suspicious', 'Suspicious']] as const;

/**
 * Case actions on Claim 360: raise a query, flag priority, reassign, change lane and reopen. Each is shown only to a
 * role that may use it, and only while the claim's status allows it.
 * The query form offers the drafted checklist items (they carry Hindi) and asks for Hindi wording on anything typed
 * when the customer reads Hindi.
 */
export function CaseActions({ claimNo, canFlag, canQuery, canReassign, staff, queryItems = [], customerReadsHindi = false, canReopen = false, canMoveLane = false, lane = null }: {
  claimNo: string; canFlag: boolean; canQuery: boolean; canReassign: boolean; staff: StaffOption[];
  queryItems?: DraftItem[]; customerReadsHindi?: boolean; canReopen?: boolean; canMoveLane?: boolean; lane?: string | null;
}) {
  const [flagError, flag] = useActionState(flagPriorityAction, null);
  const [queryError, query] = useActionState(raiseQueryAction, null);
  const [reassignError, reassign] = useActionState(reassignClaimAction, null);
  const [laneError, changeLane] = useActionState(moveLaneAction, null);
  const [reopenError, reopen] = useActionState(reopenClaimAction, null);
  const [addressedTo, setAddressedTo] = useState('customer');
  const askHindi = customerReadsHindi && addressedTo === 'customer';

  return (
    <div className="ops-caseacts">
      {canQuery ? (
        <form action={query} className="pg-stack pg-stack--tight">
          <p className="pg-section-title">Raise a query</p>
          <input type="hidden" name="claimNo" value={claimNo} />
          {queryError ? <Alert tone="critical" role="alert" compact>{queryError}</Alert> : null}
          {queryItems.length ? (
            <fieldset className="pg-stack pg-stack--tight">
              <legend className="pg-small">Missing or unclear documents</legend>
              {queryItems.map((item) => (
                <Checkbox key={item.code} id={`query-item-${item.code}`} name="item" value={item.code} label={item.label} hint={item.why} defaultChecked />
              ))}
            </fieldset>
          ) : null}
          <Input name="label" label={queryItems.length ? 'Anything else you need' : 'What you need'} required={!queryItems.length} optional={queryItems.length > 0}
            minLength={3} maxLength={160} />
          <Textarea name="why" label="Why, in plain words" rows={2} minLength={5} optional={queryItems.length > 0} />
          {askHindi ? (
            <>
              <Alert tone="info" compact>This customer reads Hindi. Write anything you typed above in Hindi too. Listed documents already have Hindi wording.</Alert>
              <Input name="labelHi" label="What you need, in Hindi" lang="hi" maxLength={160} optional />
              <Textarea name="whyHi" label="Why, in Hindi" lang="hi" rows={2} optional />
            </>
          ) : null}
          <Select name="addressedTo" label="Addressed to" value={addressedTo} onChange={(event) => setAddressedTo(event.target.value)}>
            <option value="customer">Customer</option>
            <option value="hospital">Hospital</option>
            <option value="garage">Garage</option>
          </Select>
          <div className="pg-actions"><SubmitButton variant="primary" pendingLabel="Sending…">Send query</SubmitButton></div>
        </form>
      ) : null}

      {canFlag ? (
        <form action={flag} className="pg-stack pg-stack--tight">
          <p className="pg-section-title">Flag priority</p>
          <input type="hidden" name="claimNo" value={claimNo} />
          {flagError ? <Alert tone="critical" role="alert" compact>{flagError}</Alert> : null}
          <Textarea name="reason" label="Reason" required rows={2} minLength={5} />
          <div className="pg-actions"><SubmitButton variant="secondary" pendingLabel="Saving…">Flag for priority</SubmitButton></div>
        </form>
      ) : null}

      {canReassign ? (
        <form action={reassign} className="pg-stack pg-stack--tight">
          <p className="pg-section-title">Reassign</p>
          <input type="hidden" name="claimNo" value={claimNo} />
          {reassignError ? <Alert tone="critical" role="alert" compact>{reassignError}</Alert> : null}
          <Select name="userId" label="Assign to" required placeholder="Choose a staff member">
            {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
          <Textarea name="reason" label="Reason" required rows={2} minLength={5} />
          <div className="pg-actions"><SubmitButton variant="secondary" pendingLabel="Saving…">Reassign</SubmitButton></div>
        </form>
      ) : null}

      {canMoveLane ? (
        <form action={changeLane} className="pg-stack pg-stack--tight">
          <p className="pg-section-title">Change lane</p>
          <input type="hidden" name="claimNo" value={claimNo} />
          {laneError ? <Alert tone="critical" role="alert" compact>{laneError}</Alert> : null}
          <Select name="lane" label="Move to" required defaultValue={LANES.find(([value]) => value !== lane)?.[0]}>
            {LANES.filter(([value]) => value !== lane).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
          <Textarea name="reason" label="Reason" required rows={2} minLength={10} hint="Lane changes are reviewed every month." />
          <div className="pg-actions"><SubmitButton variant="secondary" pendingLabel="Saving…">Change lane</SubmitButton></div>
        </form>
      ) : null}

      {canReopen ? (
        <form action={reopen} className="pg-stack pg-stack--tight">
          <p className="pg-section-title">Reopen claim</p>
          <input type="hidden" name="claimNo" value={claimNo} />
          {reopenError ? <Alert tone="critical" role="alert" compact>{reopenError}</Alert> : null}
          <Textarea name="reason" label="Reason" required rows={2} minLength={10} hint="For example: documents arrived, a supplementary bill, or an ombudsman order. The claim goes back to validation when the documents or bill are in." />
          <div className="pg-actions"><SubmitButton variant="secondary" pendingLabel="Reopening…">Reopen claim</SubmitButton></div>
        </form>
      ) : null}
    </div>
  );
}
