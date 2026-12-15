'use client';

import { useActionState } from 'react';
import { Alert } from '@/ui/Alert';
import { Input, Textarea } from '@/ui/Form';
import { SubmitButton } from '@/ui/SubmitButton';
import { checkWithBankAction, confirmPaymentAction, failPaymentAction, reissuePaymentAction, releasePaymentAction, resolveBreakAction } from './actions';

/** Release, confirm, fail or reissue a payment from the O8 queue, chosen by its status. */
export function PaymentRowActions({ paymentNo, status, createdByMe }: { paymentNo: string; status: string; createdByMe: boolean }) {
  const [releaseError, release] = useActionState(releasePaymentAction, null);
  const [confirmError, confirm] = useActionState(confirmPaymentAction, null);
  const [failError, fail] = useActionState(failPaymentAction, null);
  const [reissueError, reissue] = useActionState(reissuePaymentAction, null);
  const [bankError, askBank] = useActionState(checkWithBankAction, null);

  if (status === 'awaiting_release' && createdByMe) {
    return <span className="pg-small pg-muted">You created it. Another finance officer releases it.</span>;
  }
  if (status === 'failed' || status === 'returned') {
    return (
      <details>
        <summary className="pg-small">Reissue</summary>
        <form action={reissue} className="pg-stack pg-stack--tight" style={{ marginTop: 'var(--space-2)', minWidth: '16rem' }}>
          <input type="hidden" name="paymentNo" value={paymentNo} />
          {reissueError ? <Alert tone="critical" role="alert" compact>{reissueError}</Alert> : null}
          <p className="pg-small pg-muted">Creates a new payment to the payee&rsquo;s current verified account. A different finance officer then releases it.</p>
          <div className="pg-actions"><SubmitButton variant="primary" pendingLabel="Reissuing…">Reissue payment</SubmitButton></div>
        </form>
      </details>
    );
  }
  if (status === 'awaiting_release') {
    return (
      <details>
        <summary className="pg-small">Release</summary>
        <form action={release} className="pg-stack pg-stack--tight" style={{ marginTop: 'var(--space-2)' }}>
          <input type="hidden" name="paymentNo" value={paymentNo} />
          {releaseError ? <Alert tone="critical" role="alert" compact>{releaseError}</Alert> : null}
          <p className="pg-small pg-muted">Releasing instructs the bank. You cannot release a payment you created.</p>
          <div className="pg-actions"><SubmitButton variant="danger" pendingLabel="Releasing…">Release now</SubmitButton></div>
        </form>
      </details>
    );
  }
  if (status === 'instructed' || status === 'unknown') {
    return (
      <details>
        <summary className="pg-small">Reconcile</summary>
        <div className="pg-stack pg-stack--tight" style={{ marginTop: 'var(--space-2)', minWidth: '16rem' }}>
          <form action={askBank} className="pg-stack pg-stack--tight">
            <input type="hidden" name="paymentNo" value={paymentNo} />
            {bankError ? <Alert tone="critical" role="alert" compact>{bankError}</Alert> : null}
            <p className="pg-small pg-muted">Ask the bank for its record of this payment. If it was paid, its reference confirms the payment and closes the break.</p>
            <div className="pg-actions"><SubmitButton variant="primary" pendingLabel="Asking the bank…">Ask the bank</SubmitButton></div>
          </form>
          <form action={confirm} className="pg-stack pg-stack--tight">
            <input type="hidden" name="paymentNo" value={paymentNo} />
            {confirmError ? <Alert tone="critical" role="alert" compact>{confirmError}</Alert> : null}
            <Input name="bankRef" label="Bank reference" required minLength={3} maxLength={60} placeholder="UTR / bank ref" />
            <div className="pg-actions"><SubmitButton variant="secondary" pendingLabel="Saving…">Confirm paid</SubmitButton></div>
          </form>
          <form action={fail} className="pg-stack pg-stack--tight">
            <input type="hidden" name="paymentNo" value={paymentNo} />
            {failError ? <Alert tone="critical" role="alert" compact>{failError}</Alert> : null}
            <Input name="reason" label="Reason for marking failed" minLength={5} maxLength={200} placeholder="e.g. account closed" />
            <div className="pg-actions"><SubmitButton variant="secondary" pendingLabel="Saving…">Mark failed</SubmitButton></div>
          </form>
        </div>
      </details>
    );
  }
  return <span className="pg-muted pg-small">—</span>;
}

/** Resolve an open reconciliation break. */
export function ResolveBreakForm({ breakId }: { breakId: string }) {
  const [error, submit] = useActionState(resolveBreakAction, null);
  return (
    <details>
      <summary className="pg-small">Resolve break</summary>
      <form action={submit} className="pg-stack pg-stack--tight" style={{ marginTop: 'var(--space-2)' }}>
        <input type="hidden" name="breakId" value={breakId} />
        {error ? <Alert tone="critical" role="alert" compact>{error}</Alert> : null}
        <Textarea name="resolution" label="How was it resolved?" required rows={2} minLength={10} />
        <div className="pg-actions"><SubmitButton variant="primary" pendingLabel="Saving…">Resolve</SubmitButton></div>
      </form>
    </details>
  );
}
