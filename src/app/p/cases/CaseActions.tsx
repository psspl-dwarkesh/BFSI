'use client';

import { useActionState } from 'react';
import { Alert, Input, Select, SubmitButton, Textarea } from '@/ui';
import { addFindingAction } from './actions';

type OpenTask = { id: string; text: string };

export function CaseActions({ caseNo, openTasks }: { caseNo: string; openTasks: OpenTask[] }) {
  const [findingError, addFinding] = useActionState(addFindingAction, null);
  return (
    <div className="pg-stack">
      <details className="pg-stack pg-stack--tight">
        <summary>Add a finding</summary>
        <form action={addFinding} className="pg-stack">
          {findingError ? <Alert tone="critical" role="alert">{findingError}</Alert> : null}
          <input type="hidden" name="caseNo" value={caseNo} />
          <Textarea name="text" label="Finding" required minLength={10} maxLength={4000} rows={3} placeholder="What you verified and what you concluded." />
          {openTasks.length ? (
            <Select name="taskId" label="Task this completes" optional defaultValue="" hint="The task is ticked off when you add the finding.">
              <option value="">None of these</option>
              {openTasks.map((t) => <option key={t.id} value={t.id}>{t.text}</option>)}
            </Select>
          ) : null}
          <Input name="costRupees" label="Field cost" type="number" min={0} step="1" inputMode="numeric" optional prefix="₹" placeholder="e.g. 1500" />
          <div className="pg-actions"><SubmitButton variant="secondary" icon="plus" pendingLabel="Adding…">Add finding</SubmitButton></div>
        </form>
      </details>
      <p className="pg-small pg-muted">Your findings go to the insurer&apos;s fraud unit, which records the outcome. A claims manager then approves it.</p>
    </div>
  );
}
