'use client';

import { useActionState, useState } from 'react';
import { Alert } from '@/ui/Alert';
import { Input, Select, Textarea } from '@/ui/Form';
import { SubmitButton } from '@/ui/SubmitButton';
import { decideRenewalReferralAction } from './actions';

type Code = { code: string; label: string };

/**
 * The underwriter's decision on a referred renewal: accept, accept with a loading, or decline. A loading or a decline
 * needs a permitted reason code. Claims are never a reason. The customer reads the note if the renewal is declined.
 */
export function RenewalReferralForm({ referralId, loadingCodes, declineCodes, canDecline }: {
  referralId: string; loadingCodes: Code[]; declineCodes: Code[]; canDecline: boolean;
}) {
  const [error, submit] = useActionState(decideRenewalReferralAction, null);
  const [outcome, setOutcome] = useState<'accepted' | 'accepted_with_loading' | 'declined'>('accepted');
  const codes = outcome === 'declined' ? declineCodes : outcome === 'accepted_with_loading' ? loadingCodes : [];
  return (
    <details>
      <summary className="pg-small">Decide</summary>
      <form action={submit} className="pg-stack pg-stack--tight" style={{ marginTop: 'var(--space-2)' }}>
        <input type="hidden" name="referralId" value={referralId} />
        {error ? <Alert tone="critical" role="alert" compact>{error}</Alert> : null}
        <Select name="outcome" label="Decision" value={outcome} required onChange={(e) => setOutcome(e.target.value as typeof outcome)}>
          <option value="accepted">Accept on standard terms</option>
          <option value="accepted_with_loading">Accept with a premium loading</option>
          {canDecline ? <option value="declined">Decline the renewal</option> : null}
        </Select>
        {outcome === 'accepted_with_loading'
          ? <Input name="loadingPercent" label="Loading" type="number" min={1} max={100} required suffix="%" hint="Added to this year's premium. The customer sees it with your reason." />
          : null}
        {codes.length ? (
          <Select key={outcome} name="reasonCode" label="Reason code" required defaultValue="">
            <option value="" disabled>Choose a reason</option>
            {codes.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
          </Select>
        ) : null}
        <Textarea
          name="note" required rows={3} minLength={15} maxLength={2000}
          label={outcome === 'declined' ? 'Reason the customer is sent' : 'Note on file'}
          hint={outcome === 'declined'
            ? 'Plain words. The customer reads this with the complaint and porting routes. Claims are never a reason.'
            : 'Why you accepted, and on what terms. Claims are never a reason for a loading.'}
        />
        <div className="pg-actions">
          <SubmitButton variant={outcome === 'declined' ? 'secondary' : 'primary'} pendingLabel="Recording…">
            {outcome === 'declined' ? 'Decline renewal' : outcome === 'accepted_with_loading' ? 'Accept with loading' : 'Accept renewal'}
          </SubmitButton>
        </div>
      </form>
    </details>
  );
}
