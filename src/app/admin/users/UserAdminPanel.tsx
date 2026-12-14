'use client';

import { useActionState, useMemo, useState } from 'react';
import { Alert, Badge, Input, Select, SubmitButton } from '@/ui';
import { ROLE_LABELS, type Role } from '@/server/core/types';
import { updateUserAttributesAction, requestUserRole, revokeUserRole } from './actions';

export type PanelUser = {
  id: string;
  displayName: string;
  title: string | null;
  roles: Role[] | null;
  authorityLimitPaise: number;
  active: boolean;
};

/**
 * `grantable`: the roles the signed-in person may propose on the role ladder (domain/role-ladder.ts). Customer and
 * partner roles are provisioned elsewhere; the server checks the ladder and the account kind again. The page leaves the
 * signed-in person out of `users`, and nobody is chosen until the admin picks someone.
 */
export function UserAdminPanel({ users, grantable }: { users: PanelUser[]; grantable: Role[] }) {
  const GRANTABLE = grantable;
  const [userId, setUserId] = useState('');
  const selected = useMemo(() => users.find((u) => u.id === userId), [users, userId]);
  const currentRoles = selected?.roles ?? [];

  const [attrError, submitAttrs] = useActionState(updateUserAttributesAction, null);
  const [grantError, submitGrant] = useActionState(requestUserRole, null);
  const [revokeError, submitRevoke] = useActionState(revokeUserRole, null);

  return (
    <div className="pg-stack">
      <Select
        label="Choose a user to manage"
        value={userId}
        onChange={(e) => setUserId(e.target.value)}
      >
        <option value="">Choose a person</option>
        {users.map((u) => (
          <option key={u.id} value={u.id}>{u.displayName}{u.title ? ` · ${u.title}` : ''}</option>
        ))}
      </Select>

      {selected ? (
        <div className="pg-split">
          <div className="pg-stack">
            <h3 className="pg-section-title">Attributes</h3>
            <form action={submitAttrs} className="pg-stack">
              {attrError ? <Alert tone="critical" role="alert">{attrError}</Alert> : null}
              <input type="hidden" name="userId" value={selected.id} />
              <Input name="title" label="Title" defaultValue={selected.title ?? ''} maxLength={120} key={`title-${selected.id}`} />
              <Input
                name="authorityLimitRupees"
                label="Approval authority (₹)"
                prefix="₹"
                inputMode="numeric"
                defaultValue={selected.authorityLimitPaise ? String(Math.round(selected.authorityLimitPaise / 100)) : ''}
                key={`auth-${selected.id}`}
                hint="Caps what this approver can sign off."
              />
              <Select name="active" label="Account status" defaultValue={selected.active ? 'true' : 'false'} key={`active-${selected.id}`}>
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </Select>
              <div className="pg-actions"><SubmitButton pendingLabel="Saving…">Save attributes</SubmitButton></div>
            </form>
          </div>

          <div className="pg-stack">
            <h3 className="pg-section-title">Grant a role</h3>
            {!GRANTABLE.length ? <p className="pg-small pg-muted">Your role cannot propose roles for others.</p> : null}
            <form action={submitGrant} className="pg-stack" hidden={!GRANTABLE.length}>
              {grantError ? <Alert tone="critical" role="alert">{grantError}</Alert> : null}
              <input type="hidden" name="userId" value={selected.id} />
              <Select name="role" label="Role" required defaultValue={GRANTABLE[0]}>
                {GRANTABLE.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
              </Select>
              <Input name="reason" label="Reason" required minLength={5} placeholder="Why this access is needed" />
              <Input type="date" name="expiresAt" label="Expires on (optional)" />
              <div className="pg-actions"><SubmitButton pendingLabel="Requesting…">Request role (needs approval)</SubmitButton></div>
            </form>
            <p className="pg-small pg-muted">The operations manager approves the grant in Approvals (four-eyes). Segregation-of-duties clashes are blocked.</p>

            <h3 className="pg-section-title">Revoke a role</h3>
            {currentRoles.length ? (
              <form action={submitRevoke} className="pg-stack">
                {revokeError ? <Alert tone="critical" role="alert">{revokeError}</Alert> : null}
                <input type="hidden" name="userId" value={selected.id} />
                <Select name="role" label="Active role to revoke" required defaultValue={currentRoles[0]} key={`rev-${selected.id}`}>
                  {currentRoles.map((r) => <option key={r} value={r}>{ROLE_LABELS[r] ?? r}</option>)}
                </Select>
                <Input name="reason" label="Reason" required minLength={5} placeholder="Why it is being revoked" />
                <div className="pg-actions"><SubmitButton variant="danger" pendingLabel="Revoking…">Revoke role</SubmitButton></div>
              </form>
            ) : (
              <p className="pg-muted pg-small">This user has no active roles. <Badge tone="outline">none</Badge></p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
