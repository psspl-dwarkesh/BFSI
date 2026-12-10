'use client';

import { useActionState, useState } from 'react';
import { Alert } from '@/ui/Alert';
import { Input, Textarea } from '@/ui/Form';
import { SubmitButton } from '@/ui/SubmitButton';
import { decideProposalAction } from './actions';

/**
 * The underwriter's decision on a referred application: accept (with an optional loading) or decline with a reason.
 * Automation can only refer, so this is the one place a person settles it.
 */
export function DecideForm({ proposalNo }: { proposalNo: string }) {
  const [error, submit] = useActionState(decideProposalAction, null);
  const [outcome, setOutcome] = useState('accept');
  return (
    <form action={submit} className="pg-stack">
      <input type="hidden" name="proposalNo" value={proposalNo} />
      {error ? <Alert tone="critical" role="alert" compact>{error}</Alert> : null}
      <fieldset className="ui-radios ui-radios--inline">
        <legend className="ui-field__label">Decision</legend>
        <div className="ui-radios__options">
          <div className="ui-check ui-radio">
            <input type="radio" id="uw-accept" name="outcome" value="accept" className="ui-check__input" checked={outcome === 'accept'} onChange={() => setOutcome('accept')} />
            <span className="ui-check__text"><label htmlFor="uw-accept" className="ui-check__label">Accept</label></span>
          </div>
          <div className="ui-check ui-radio">
            <input type="radio" id="uw-decline" name="outcome" value="decline" className="ui-check__input" checked={outcome === 'decline'} onChange={() => setOutcome('decline')} />
            <span className="ui-check__text"><label htmlFor="uw-decline" className="ui-check__label">Decline</label></span>
          </div>
        </div>
      </fieldset>
      {outcome === 'accept' ? (
        <Input
          name="loadingPercent"
          label="Premium loading"
          type="number"
          min={0}
          max={100}
          defaultValue={0}
          suffix="%"
          hint="Extra premium for the declared risk. Leave at 0 to accept on standard terms."
        />
      ) : null}
      <Textarea
        name="note"
        label={outcome === 'decline' ? 'Reason the customer is sent' : 'Note on file'}
        required
        rows={3}
        minLength={20}
        hint={outcome === 'decline' ? 'Written in plain words. The customer reads this.' : 'Why you accepted, and on what terms. Kept on the application.'}
      />
      <div className="pg-actions">
        <SubmitButton variant="primary" pendingLabel="Recording…">
          {outcome === 'decline' ? 'Decline application' : 'Accept application'}
        </SubmitButton>
      </div>
    </form>
  );
}
