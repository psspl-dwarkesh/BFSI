'use client';
// "Add a user" (console) and "Add a team member" (ops). The role list holds only roles the signed-in person may
// propose on the role ladder; the server checks the ladder, scope, authority and duplicates again.

import { useActionState, useState } from 'react';
import type { AddPersonState } from './person-form';
import { Alert } from '@/ui/Alert';
import { Checkbox, Input, Select } from '@/ui/Form';
import { SubmitButton } from '@/ui/SubmitButton';
import { formatINR } from '@/server/core/money';

export type ProposableRole = { value: string; label: string; capPaise: number };


export function AddPersonForm({ action, roles, lines, regionsHint, regionsDefault, submitLabel, approvalNote }: {
  action: (previous: AddPersonState, form: FormData) => Promise<AddPersonState>;
  roles: ProposableRole[];
  /** Lines of business the person adding may give. */
  lines: Array<'health' | 'motor'>;
  regionsHint: string;
  regionsDefault?: string;
  submitLabel: string;
  approvalNote: string;
}) {
  const [state, submit] = useActionState(action, null);
  const [role, setRole] = useState(roles[0]?.value ?? '');
  const cap = roles.find((r) => r.value === role)?.capPaise ?? 0;
  const done = state?.ok ? state : null;

  if (!roles.length) {
    return <p className="pg-muted">Your role cannot add people. Ask a user administrator.</p>;
  }

  return (
    <div className="pg-stack">
      {done ? (
        <Alert tone="success" role="status" title={`${done.name} has an account`}>
          Their {done.roleLabel} role is waiting for a second person to approve it. Until then they can sign in but see no work.
          They sign in on the usual sign-in page with their work email or mobile number.
        </Alert>
      ) : null}
      {/* A new key after each success clears the form for the next person. */}
      <form key={done?.at ?? 'new'} action={submit} className="pg-form">
        {state && !state.ok ? <Alert tone="critical" role="alert">{state.error}</Alert> : null}
        <Input name="displayName" label="Full name" required minLength={2} maxLength={120} autoComplete="off" />
        <Input name="email" type="email" label="Work email" required maxLength={254} autoComplete="off" hint="They sign in with this email or their mobile." />
        <Input name="mobile" type="tel" label="Mobile" required inputMode="numeric" maxLength={20} autoComplete="off" hint="10 digits." />
        <Input name="title" label="Job title" optional maxLength={120} hint="Shown next to their name. Defaults to the role." />
        <Select name="role" label="Role to propose" required value={role} onChange={(e) => setRole(e.target.value)}
          hint="Only roles below yours are listed. A second person approves every role.">
          {roles.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </Select>
        <fieldset className="pg-stack pg-stack--tight">
          <legend className="ui-field__label">Lines of business</legend>
          {lines.map((l) => (
            <Checkbox key={l} id={`add-line-${l}`} name="lines" value={l} defaultChecked label={l === 'health' ? 'Health' : 'Motor'} />
          ))}
        </fieldset>
        <Input name="regions" label="Regions" optional defaultValue={regionsDefault ?? ''} maxLength={200} hint={regionsHint} />
        <Input
          name="authorityLimitRupees"
          label="Approval authority (₹)"
          prefix="₹"
          inputMode="numeric"
          optional
          disabled={cap <= 0}
          hint={cap <= 0 ? 'This role does not approve amounts.' : cap >= Number.MAX_SAFE_INTEGER ? 'No upper limit for this role.' : `Up to ${formatINR(cap)} for this role.`}
        />
        <Input name="reason" label="Why they need access" required minLength={5} maxLength={500} placeholder="For example: joins the Pune health claims team" />
        <Input type="date" name="expiresAt" label="Role ends on" optional hint="Leave blank for a permanent role, reviewed every 90 days." />
        <p className="pg-small pg-muted">{approvalNote}</p>
        <div className="pg-actions"><SubmitButton pendingLabel="Adding…">{submitLabel}</SubmitButton></div>
      </form>
    </div>
  );
}
