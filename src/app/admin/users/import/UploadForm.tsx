'use client';
// Upload step of the policyholder import. The size is checked here too, so a large file gets a plain message
// instead of being refused on the way to the server.

import { useActionState, useState } from 'react';
import { Alert } from '@/ui/Alert';
import { Input } from '@/ui/Form';
import { SubmitButton } from '@/ui/SubmitButton';
import { uploadPolicyholderFile, type UploadState } from './actions';

export function UploadForm({ maxBytes, maxRows }: { maxBytes: number; maxRows: number }) {
  const [state, submit] = useActionState<UploadState, FormData>(uploadPolicyholderFile, null);
  const [tooBig, setTooBig] = useState<string | null>(null);
  const limitKb = Math.round(maxBytes / 1024);

  return (
    <form
      action={submit}
      className="pg-form"
      onSubmit={(e) => { if (tooBig) e.preventDefault(); }}
    >
      {state?.error ? (
        <Alert tone="critical" role="alert" title={state.error}>
          {state.details?.length ? <ul>{state.details.map((d) => <li key={d}>{d}</li>)}</ul> : null}
        </Alert>
      ) : null}
      <Input
        type="file"
        name="file"
        label="Filled-in template"
        required
        accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
        hint={`Excel (.xlsx) or CSV. Up to ${maxRows} rows and ${limitKb} KB. The first row holds the column names.`}
        error={tooBig ?? undefined}
        onChange={(e) => {
          const f = e.currentTarget.files?.[0];
          setTooBig(f && f.size > maxBytes ? `This file is ${Math.round(f.size / 1024)} KB. Files can be up to ${limitKb} KB. Split it into smaller files.` : null);
        }}
      />
      <div className="pg-actions">
        <SubmitButton icon="upload" pendingLabel="Checking every row…" disabled={Boolean(tooBig)}>Check the file</SubmitButton>
      </div>
      <p className="pg-small pg-muted">Nothing is created yet. You see every row and what will happen to it, then a second person approves.</p>
    </form>
  );
}
