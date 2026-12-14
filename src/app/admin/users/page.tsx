// A1 Users & roles: everyone with access to the platform, their active roles, scope and approval authority,
// plus a link to the open access-review queue. The list shows the team by default; search, or switch to policyholders.
import type { Metadata } from 'next';
import { read } from '@/server/command';
import { ROLE_LABELS } from '@/server/core/types';
import { requirePageRole } from '@/server/portal';
import { adminUsersPage, type AdminUserShow } from '@/server/read/admin';
import {
  Amount, Badge, ButtonLink, Card, CardBody, CardHeader, DataTable, EmptyState, Input, PageHeader, Select, StatusChip, SubmitButton,
  type DataTableColumn,
} from '@/ui';
import { UserAdminPanel } from './UserAdminPanel';
import { AddPersonForm } from './AddPersonForm';
import { addPersonFromConsole } from './add-actions';
import { proposableRoles } from '@/server/domain/role-ladder';
import { authorityCaps } from '@/server/domain/people';
import { pendingImportCount } from '@/server/read/people';
import { userKindLabel } from '../labels';

const SHOW: Record<AdminUserShow, string> = { team: 'Staff, partners and console', customers: 'Policyholders', all: 'Everyone' };

export const metadata: Metadata = { title: 'Users & roles' };
export const dynamic = 'force-dynamic';

export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requirePageRole('admin', 'user_admin', 'security_admin');
  // The role ladder: only roles below the signed-in person's own can be proposed, here and in "Grant a role".
  const grantable = proposableRoles(actor.roles);
  const sp = await searchParams;
  const q = typeof sp.q === 'string' ? sp.q.trim().slice(0, 80) : '';
  const show: AdminUserShow = sp.show === 'customers' || sp.show === 'all' ? sp.show : 'team';
  const [{ users, matching, reviewQueue }, caps, pendingImports] = await Promise.all([
    read((db, at) => adminUsersPage(db, at.toISOString(), { q, show })),
    read((db) => authorityCaps(db, actor, grantable)),
    read((db) => pendingImportCount(db)),
  ]);

  const reviewLabel = reviewQueue.pending
    ? `Access reviews (${reviewQueue.pending} open${reviewQueue.overdue ? `, ${reviewQueue.overdue} overdue` : ''})`
    : 'Access reviews';

  return (
    <div className="pg">
      <PageHeader
        title="Users & roles"
        subtitle="Everyone with access to the platform, their roles, scope and approval authority."
        actions={
          <ButtonLink href="/admin/users/import" variant="secondary" icon="upload">
            {pendingImports ? `Import policyholders (${pendingImports} waiting)` : 'Import policyholders'}
          </ButtonLink>
        }
      />

      <div className="pg-split ad-split">
        <div className="pg-stack">
          <Card>
            <CardHeader title="People" subtitle="Roles are granted through role assignments. Authority limits cap what an approver can sign off." icon="users" />
            <CardBody className="pg-stack">
              <form method="get" action="/admin/users" className="ad-filter" role="search" aria-label="Find people">
                <Input name="q" type="search" label="Name, email or title" defaultValue={q} maxLength={80} />
                <Select name="show" label="Show" defaultValue={show}>
                  {(Object.keys(SHOW) as AdminUserShow[]).map((k) => <option key={k} value={k}>{SHOW[k]}</option>)}
                </Select>
                <div className="pg-actions"><SubmitButton variant="secondary">Find</SubmitButton></div>
              </form>
              <p className="pg-small pg-muted" role="status">
                {matching > users.length ? `Showing the first ${users.length} of ${matching}. Search to narrow the list.` : `${matching} ${matching === 1 ? 'person' : 'people'}.`}
              </p>
              <DataTable
                caption="Users and their active roles"
                captionHidden
                rowKey={(r) => r.id}
                rows={users}
                empty={<EmptyState title="Nobody matches" body="Try another name, or show everyone." compact />}
                columns={[
                  {
                    key: 'name', header: 'Name', rowHeader: true,
                    render: (r) => (
                      <div className="pg-stack pg-stack--tight">
                        <strong>{r.displayName}</strong>
                        <span className="pg-small pg-muted">{r.title ? `${r.title} · ` : ''}{r.email}</span>
                      </div>
                    ),
                  },
                  { key: 'kind', header: 'Account', render: (r) => <Badge tone="outline">{userKindLabel(r.kind)}</Badge> },
                  {
                    key: 'roles', header: 'Roles',
                    render: (r) => r.roles && r.roles.length
                      ? <span className="pg-actions">{r.roles.map((role) => <Badge key={role} tone="accent">{ROLE_LABELS[role] ?? role}</Badge>)}</span>
                      : <span className="pg-muted">None</span>,
                  },
                  {
                    key: 'scope', header: 'Lines / regions', hideBelow: 'md',
                    render: (r) => (
                      <span className="pg-small">
                        {(r.lines?.length ? r.lines.join(', ') : 'all lines')}
                        {r.regions?.length ? <span className="pg-muted"> · {r.regions.join(', ')}</span> : null}
                      </span>
                    ),
                  },
                  {
                    key: 'authority', header: 'Authority', align: 'end',
                    render: (r) => r.authorityLimitPaise > 0 ? <Amount paise={r.authorityLimitPaise} /> : <span className="pg-muted">None</span>,
                  },
                  {
                    key: 'status', header: 'Status',
                    render: (r) => <StatusChip tone={r.active ? 'good' : 'neutral'} size="sm">{r.active ? 'Active' : 'Inactive'}</StatusChip>,
                  },
                ] satisfies DataTableColumn<(typeof users)[number]>[]}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Manage a user" subtitle="Update scope and authority, grant a role (the claims manager approves) or revoke one. Your own access is changed by someone else. Changes are audited." icon="user-check" />
            <CardBody>
              <UserAdminPanel users={users.filter((u) => u.id !== actor.id)} grantable={grantable} />
            </CardBody>
          </Card>

          <div className="pg-actions">
            <ButtonLink href="/admin/access" variant="secondary" icon="clipboard">{reviewLabel}</ButtonLink>
          </div>
        </div>

        <aside className="ad-side" aria-label="Add a user">
          <Card>
            <CardHeader
              title="Add a user"
              subtitle="Create an account for a new operations or console colleague and propose their first role. Roles at or above your own are not offered."
              icon="user"
            />
            <CardBody>
              <AddPersonForm
                action={addPersonFromConsole}
                roles={grantable.map((r) => ({ value: r, label: ROLE_LABELS[r], capPaise: caps[r] ?? 0 }))}
                lines={['health', 'motor']}
                regionsHint="Comma separated, for example west, north. Blank means every region."
                submitLabel="Add user and request role"
                approvalNote="The operations manager approves the role in Approvals. Clashing roles are blocked."
              />
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
