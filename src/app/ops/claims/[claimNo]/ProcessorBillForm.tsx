'use client';

// Processor form to enter, correct or confirm a health claim's itemised bill lines. Saving confirms the set; lines
// left as they were keep their source, edited and new lines become the processor's. A reason is needed when
// earlier lines change, and it is kept with the audit trail.

import { useActionState, useState } from 'react';
import { formatINR } from '@/server/core/money';
import { rupeesToPaise } from '@/server/domain/claims/bill-lines';
import { Alert } from '@/ui/Alert';
import { Input, Textarea } from '@/ui/Form';
import { SubmitButton } from '@/ui/SubmitButton';
import { BillLinesEditor, type BillEditorLine, type BillEditorStatus } from '@/app/c/claims/[claimNo]/bill/BillLinesEditor';
import { saveBillLinesAction, type BillLinesFormState } from './actions';

const START: BillLinesFormState = { error: null, savedRevision: null };

export function ProcessorBillForm({ claimNo, initial, billTotalPaise, claimedPaise, finalBillPaise, revision }: {
  claimNo: string; initial: BillEditorLine[]; billTotalPaise: number | null; claimedPaise: number | null; finalBillPaise: number | null; revision: number;
}) {
  const [state, submit] = useActionState(saveBillLinesAction, START);
  const [total, setTotal] = useState(billTotalPaise ? (billTotalPaise / 100).toString() : '');
  const [status, setStatus] = useState<BillEditorStatus>({ totalPaise: 0, complete: false, matches: false });
  const target = rupeesToPaise(total);
  const ready = status.matches && target !== null && target > 0;
  const refs = [
    claimedPaise !== null && target !== null && claimedPaise !== target ? `claimed amount ${formatINR(claimedPaise)}` : null,
    finalBillPaise !== null && target !== null && finalBillPaise !== target ? `final bill on file ${formatINR(finalBillPaise)}` : null,
  ].filter(Boolean);
  return (
    <form action={submit} className="pg-stack">
      <input type="hidden" name="claimNo" value={claimNo} />
      <input type="hidden" name="revision" value={state.savedRevision ?? revision} />
      {state.error ? <Alert tone="critical" role="alert" compact>{state.error}</Alert> : null}
      {state.savedRevision !== null && !state.error ? <Alert tone="success" role="status" compact>Bill lines saved and confirmed. The bill was adjudicated again from these lines.</Alert> : null}
      <div className="pg-grid">
        <Input name="billTotalRupees" label="Final bill total" value={total} required inputMode="decimal" prefix="₹" pattern="[0-9,]+(\.[0-9]{1,2})?"
          onChange={(e) => setTotal(e.target.value)} hint="As printed on the hospital's final bill." />
      </div>
      {refs.length ? <Alert tone="warning" compact>This bill total differs from the {refs.join(' and the ')}. The difference stays flagged on the claim.</Alert> : null}
      <BillLinesEditor initial={initial} targetPaise={target} showSource onStatus={setStatus} />
      <Textarea name="note" label="Reason for the change" optional rows={2} maxLength={2000}
        hint={initial.length ? 'Needed when you change lines that were already entered. Kept with the audit trail.' : 'Optional when you enter the lines for the first time.'} />
      <div className="pg-actions">
        <SubmitButton variant="primary" pendingLabel="Saving…" disabled={!ready}>{initial.length ? 'Save and confirm lines' : 'Save the lines'}</SubmitButton>
      </div>
    </form>
  );
}
