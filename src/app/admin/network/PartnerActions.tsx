'use client';

import { sentence } from '../labels';
import { useActionState, useState } from 'react';
import { Alert, Checkbox, Input, Select, SubmitButton } from '@/ui';
import { setPartnerStatusAction } from './actions';

/**
 * Change a partner's empanelment and/or cashless status. Suspending or delisting is sensitive (the partner is
 * notified and cashless stops), so it needs a reason and an explicit confirm. The reason length is re-checked server-side.
 */
export function PartnerActions({ id, empanelment, cashless }: { id: string; empanelment: string; cashless: string }) {
  const [error, submit] = useActionState(setPartnerStatusAction, null);
  const [nextEmpanelment, setNextEmpanelment] = useState('');
  const [nextCashless, setNextCashless] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const sensitive = nextEmpanelment === 'suspended' || nextEmpanelment === 'delisted' || nextCashless === 'suspended';

  return (
    <details>
      <summary className="pg-small">Change status</summary>
      <form action={submit} className="pg-stack pg-stack--tight" style={{ marginTop: '0.5rem' }}>
        {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
        <input type="hidden" name="partnerId" value={id} />
        <Select name="empanelment" label="Empanelment" value={nextEmpanelment} onChange={(e) => setNextEmpanelment(e.target.value)}>
          <option value="">Keep ({sentence(empanelment)})</option>
          <option value="pipeline">Pipeline</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="delisted">Delisted</option>
        </Select>
        <Select name="cashless" label="Cashless" value={nextCashless} onChange={(e) => setNextCashless(e.target.value)}>
          <option value="">Keep ({sentence(cashless)})</option>
          <option value="live">Live</option>
          <option value="suspended">Suspended</option>
        </Select>
        <Input name="reason" label="Reason (shown to partner)" required minLength={10} placeholder="Why this change" />
        {sensitive ? (
          <Checkbox
            name="confirm"
            label="I confirm this suspension/delisting. The partner will be notified and cashless may stop."
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
          />
        ) : null}
        <div className="pg-actions">
          <SubmitButton size="sm" variant={sensitive ? 'danger' : 'primary'} disabled={sensitive && !confirmed} pendingLabel="Saving…">
            Apply status change
          </SubmitButton>
        </div>
      </form>
    </details>
  );
}
