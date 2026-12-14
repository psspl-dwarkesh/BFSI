'use client';

import { useActionState } from 'react';
import { Alert, Input, Select, SubmitButton, Textarea } from '@/ui';
import { acceptSurveyAction, declineSurveyAction, scheduleInspectionAction, submitSurveyReportAction } from './actions';

export function OfferedActions({ claimNo }: { claimNo: string }) {
  const [error, submit] = useActionState(declineSurveyAction, null);
  const [acceptError, accept] = useActionState(acceptSurveyAction, null);
  return (
    <div className="pg-stack">
      <form action={accept} className="pg-stack pg-stack--tight">
        {acceptError ? <Alert tone="critical" role="alert">{acceptError}</Alert> : null}
        <input type="hidden" name="claimNo" value={claimNo} />
        <div className="pg-actions"><SubmitButton variant="primary" icon="check-circle" pendingLabel="Accepting…">Accept allocation</SubmitButton></div>
      </form>
      <details className="pg-stack pg-stack--tight">
        <summary>Decline this allocation</summary>
        <form action={submit} className="pg-stack">
          {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
          <input type="hidden" name="claimNo" value={claimNo} />
          <Select name="conflict" label="Reason" defaultValue="false">
            <option value="false">Cannot take it on right now</option>
            <option value="true">Conflict of interest</option>
          </Select>
          <Textarea name="note" label="Note" optional maxLength={2000} rows={2} placeholder="Required if you are declaring a conflict." />
          <div className="pg-actions"><SubmitButton variant="danger" pendingLabel="Declining…">Decline</SubmitButton></div>
        </form>
      </details>
    </div>
  );
}

export function OpenActions({ claimNo }: { claimNo: string }) {
  const [scheduleError, schedule] = useActionState(scheduleInspectionAction, null);
  const [reportError, report] = useActionState(submitSurveyReportAction, null);
  return (
    <div className="pg-stack">
      <details className="pg-stack pg-stack--tight">
        <summary>Schedule inspection</summary>
        <form action={schedule} className="pg-stack">
          {scheduleError ? <Alert tone="critical" role="alert">{scheduleError}</Alert> : null}
          <input type="hidden" name="claimNo" value={claimNo} />
          <div className="pg-grid">
            <Input name="at" label="Date &amp; time (India time)" type="datetime-local" required />
            <Select name="mode" label="Mode" required defaultValue="in_person">
              <option value="in_person">In person</option>
              <option value="video">Video call</option>
            </Select>
          </div>
          <div className="pg-actions"><SubmitButton variant="secondary" icon="calendar" pendingLabel="Scheduling…">Schedule inspection</SubmitButton></div>
        </form>
      </details>
      <details className="pg-stack pg-stack--tight">
        <summary>Submit survey report</summary>
        <form action={report} className="pg-stack">
          {reportError ? <Alert tone="critical" role="alert">{reportError}</Alert> : null}
          <input type="hidden" name="claimNo" value={claimNo} />
          <div className="pg-grid">
            <Input name="assessedRupees" label="Assessed amount" type="number" min={1} step="1" inputMode="numeric" required prefix="₹" placeholder="e.g. 48000" />
            <Select name="recommendation" label="Recommendation" required defaultValue="repair">
              <option value="repair">Repair</option>
              <option value="total_loss">Total loss</option>
            </Select>
          </div>
          <Input name="cause" label="Cause of loss" required maxLength={400} placeholder="e.g. Rear-end collision at a junction" />
          <Textarea name="findings" label="Findings" required minLength={20} maxLength={4000} rows={4} placeholder="What you inspected and concluded (at least 20 characters)." />
          <details className="pg-stack pg-stack--tight">
            <summary>Confirm and file the report</summary>
            <p className="pg-small pg-muted">Filing the report records your assessed amount. The insurer then has 7 days to decide the claim.</p>
            <div className="pg-actions"><SubmitButton variant="primary" pendingLabel="Filing…">File report</SubmitButton></div>
          </details>
        </form>
      </details>
    </div>
  );
}
