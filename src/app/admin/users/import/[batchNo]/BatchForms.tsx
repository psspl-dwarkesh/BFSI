'use client';
// Decide, withdraw and reveal controls on an import batch. Who may do what is enforced on the server: the uploader
// cannot approve or reject (four-eyes), only the uploader can withdraw, and every reveal is logged with its reason.

import { useActionState, useState } from 'react';
import { Alert } from '@/ui/Alert';
import { Input, Select } from '@/ui/Form';
import { MaskedField } from '@/ui/MaskedField';
import { SubmitButton } from '@/ui/SubmitButton';
import { decidePolicyholderImport, revealImportRowAction, withdrawPolicyholderImportAction } from '../actions';

export function DecideBatch({ batchNo, ready }: { batchNo: string; ready: number }) {
  const [error, submit] = useActionState(decidePolicyholderImport, null);
  return (
    <form action={submit} className="pg-stack">
      {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
      <input type="hidden" name="batchNo" value={batchNo} />
      <Input name="note" label="Decision note" maxLength={500} hint="Needed when you reject. Optional when you approve." />
      <div className="pg-actions">
        <SubmitButton name="decision" value="approve" variant="primary" icon="check" pendingLabel="Importing…">
          {`Approve and import ${ready} ${ready === 1 ? 'row' : 'rows'}`}
        </SubmitButton>
        <SubmitButton name="decision" value="reject" variant="secondary" pendingLabel="Saving…">Reject batch</SubmitButton>
      </div>
    </form>
  );
}

export function WithdrawBatch({ batchNo }: { batchNo: string }) {
  const [error, submit] = useActionState(withdrawPolicyholderImportAction, null);
  return (
    <form action={submit} className="pg-stack">
      {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
      <input type="hidden" name="batchNo" value={batchNo} />
      <Input name="note" label="Why you are withdrawing it" optional maxLength={500} />
      <div className="pg-actions"><SubmitButton variant="secondary" pendingLabel="Withdrawing…">Withdraw batch</SubmitButton></div>
    </form>
  );
}

export function RevealRow({ batchNo, rows }: { batchNo: string; rows: Array<{ rowNo: number; label: string; masked: string }> }) {
  const [rowNo, setRowNo] = useState(rows[0]?.rowNo ?? 0);
  const row = rows.find((r) => r.rowNo === rowNo);
  if (!rows.length) return <p className="pg-small pg-muted">No row has contact details to show.</p>;
  return (
    <div className="pg-stack">
      <Select label="Row" value={String(rowNo)} onChange={(e) => setRowNo(Number(e.target.value))}>
        {rows.map((r) => <option key={r.rowNo} value={r.rowNo}>{`Row ${r.rowNo} · ${r.label}`}</option>)}
      </Select>
      {row ? (
        <MaskedField
          key={row.rowNo}
          label="Mobile, email and date of birth"
          maskedValue={row.masked}
          onReveal={revealImportRowAction.bind(null, batchNo, row.rowNo)}
        />
      ) : null}
    </div>
  );
}
