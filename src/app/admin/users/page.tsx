// A1 Users & roles: everyone with access to the platform, their active roles, scope and approval authority,
// plus a summary of the open access-review queue. Read-only this pass.
import type { Metadata } from 'next';
import { read } from '@/server/command';
import { ROLE_LABELS } from '@/server/core/types';
import { requirePageRole } from '@/server/portal';
import { adminUsersPage } from '@/server/read/admin';
import {
  Amount, Badge, ButtonLink, Card, CardBody, CardHeader, DataTable, EmptyState, PageHeader, StatTile, StatusChip,
  type DataTableColumn,
} from '@/ui';
import { UserAdminPanel } from './UserAdminPanel';

export const metadata: Metadata = { title: 'Users & roles' };
export const dynamic = 'force-dynamic';

export default async function AdminUsersPage() {
  await requirePageRole('admin', 'user_admin', 'security_admin');
  const { users, counts, reviewQueue } = await read((db, at) => adminUsersPage(db, at.toISOString()));

  return (
    <div className="pg">
      <PageHeader title="Users & roles" subtitle="Everyone with access to the platform, their roles, scope and approval authority." />

      <section aria-label="Access summary" className="pg-grid pg-grid--wide">
        <StatTile label="People with access" value={counts.total} icon="users" hint={`${counts.active} active`} />
        <StatTile label="Control-console admins" value={counts.admins} icon="shield" />
        <StatTile label="Operations staff" value={counts.staff} icon="briefcase" />
        <StatTile
          label="Access reviews open"
          value={reviewQueue.pending}
          tone={reviewQueue.overdue > 0 ? 'critical' : 'neutral'}
          icon="clipboard"
          hint={reviewQueue.overdue > 0 ? `${reviewQueue.overdue} overdue` : 'All within due date'}
          href="/admin/access"
        />
      </section>

      <Card>
        <CardHeader title="All users" subtitle="Roles are granted through role assignments; authority limits cap what an approver can sign off." icon="users" />
        <CardBody>
          <DataTable
            caption="Users and their active roles"
            captionHidden
            rowKey={(r) => r.id}
            rows={users}
            empty={<EmptyState title="No users" compact />}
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
              { key: 'kind', header: 'Kind', render: (r) => <Badge tone="outline">{r.kind}</Badge> },
              {
                key: 'roles', header: 'Roles',
                render: (r) => r.roles && r.roles.length
                  ? <span className="pg-actions">{r.roles.map((role) => <Badge key={role} tone="accent">{ROLE_LABELS[role] ?? role}</Badge>)}</span>
                  : <span className="pg-muted">—</span>,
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
                render: (r) => r.authorityLimitPaise > 0 ? <Amount paise={r.authorityLimitPaise} /> : <span className="pg-muted">—</span>,
              },
              {
                key: 'status', header: 'Status',
                render: (r) => (
                  <span className="pg-stack pg-stack--tight">
                    <StatusChip tone={r.active ? 'good' : 'neutral'} size="sm">{r.active ? 'Active' : 'Inactive'}</StatusChip>
                    {!r.mfaEnrolled ? <StatusChip tone="warning" size="sm">No MFA</StatusChip> : null}
                  </span>
                ),
              },
            ] satisfies DataTableColumn<(typeof users)[number]>[]}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Manage a user" subtitle="Update scope and authority, grant a role (four-eyes approval) or revoke one. Changes are audited." icon="user-check" />
        <CardBody>
          <UserAdminPanel users={users} />
        </CardBody>
      </Card>

      <div className="pg-actions">
        <ButtonLink href="/admin/access" variant="secondary" icon="clipboard">Open access-review queue</ButtonLink>
      </div>
      <p className="pg-sample">Sample data · every name, email and authority figure here is invented for the demo.</p>
    </div>
  );
}
