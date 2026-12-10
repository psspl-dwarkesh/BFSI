// A1 Users & roles: everyone with access to the platform, their active roles, scope and approval authority,
// plus a summary of the open access-review queue and sign-in security.
import type { Metadata } from 'next';
import { read } from '@/server/command';
import { ROLE_LABELS, type Role } from '@/server/core/types';
import { requirePageRole } from '@/server/portal';
import { adminUsersPage } from '@/server/read/admin';
import { adminUserInsights } from '@/server/read/admin-overview';
import {
  Amount, Badge, ButtonLink, Card, CardBody, CardHeader, DataTable, Donut, EmptyState, Meter, PageHeader, StatTile, StatusChip,
  type DataTableColumn,
} from '@/ui';
import { DayBars, RankList } from '../AdminWidgets';
import { UserAdminPanel } from './UserAdminPanel';
import { AddPersonForm } from './AddPersonForm';
import { addPersonFromConsole } from './add-actions';
import { proposableRoles } from '@/server/domain/role-ladder';
import { authorityCaps } from '@/server/domain/people';
import { pendingImportCount } from '@/server/read/people';

export const metadata: Metadata = { title: 'Users & roles' };
export const dynamic = 'force-dynamic';

export default async function AdminUsersPage() {
  const actor = await requirePageRole('admin', 'user_admin', 'security_admin');
  // The role ladder: only roles below the signed-in person's own can be proposed, here and in "Grant a role".
  const grantable = proposableRoles(actor.roles);
  const [{ users, counts, reviewQueue }, insights, caps, pendingImports] = await Promise.all([
    read((db, at) => adminUsersPage(db, at.toISOString())),
    read((db, at) => adminUserInsights(db, at.toISOString())),
    read((db) => authorityCaps(db, actor, grantable)),
    read((db) => pendingImportCount(db)),
  ]);

  const activeUsers = users.filter((u) => u.active);
  const mfaCount = activeUsers.filter((u) => u.mfaEnrolled).length;
  const mfaPercent = activeUsers.length ? Math.round((mfaCount / activeUsers.length) * 100) : 0;
  const kinds = ['admin', 'staff', 'partner', 'customer']
    .map((k) => ({ label: k.charAt(0).toUpperCase() + k.slice(1), value: users.filter((u) => u.kind === k).length }))
    .filter((k) => k.value > 0);
  const noRoles = activeUsers.filter((u) => !u.roles || u.roles.length === 0).length;
  const logins14 = insights.loginsPerDay.reduce((n, d) => n + d.count, 0);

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

      <section aria-label="Access summary" className="pg-grid pg-grid--tiles">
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
        <StatTile
          label="Role grants awaiting approval"
          value={insights.pendingGrants}
          icon="user-check"
          tone={insights.pendingGrants ? 'info' : 'neutral'}
          hint="Four-eyes approval"
          href="/admin/access"
        />
        <StatTile
          label="Active without MFA"
          value={activeUsers.length - mfaCount}
          icon="shield"
          tone={activeUsers.length - mfaCount ? 'warning' : 'good'}
          hint={`${mfaPercent}% enrolled`}
        />
      </section>

      <div className="pg-split ad-split">
        <div className="pg-stack">
          <Card>
            <CardHeader title="All users" subtitle="Roles are granted through role assignments. Authority limits cap what an approver can sign off." icon="users" />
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
              <UserAdminPanel users={users} grantable={grantable} />
            </CardBody>
          </Card>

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
                approvalNote="A security administrator other than you approves the role in Access reviews. Clashing roles are blocked."
              />
            </CardBody>
          </Card>

          <div className="pg-actions">
            <ButtonLink href="/admin/access" variant="secondary" icon="clipboard">Open access-review queue</ButtonLink>
          </div>
        </div>

        <aside className="ad-side" aria-label="Access summaries">
          <Card>
            <CardBody>
              <Donut
                title="People by kind"
                description="Every account, grouped by kind of user."
                segments={kinds}
                centerLabel="Accounts"
                labels={{ part: 'Kind', value: 'People', share: 'Share' }}
              />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Most held roles" subtitle="Active role assignments." icon="shield" />
            <CardBody>
              {insights.roleCounts.length
                ? <RankList label="Active role assignments" rows={insights.roleCounts.slice(0, 8).map((r) => ({ label: ROLE_LABELS[r.label as Role] ?? r.label, count: r.count }))} />
                : <EmptyState title="No active roles" compact />}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Sign-in security" icon="shield-check" />
            <CardBody className="ad-meters">
              <Meter value={mfaPercent} label="Active users with MFA" tone={mfaPercent >= 90 ? 'good' : 'warning'} bands={[{ upTo: 100, label: `${mfaCount} of ${activeUsers.length}` }]} />
              <p className="ad-note">{noRoles} active {noRoles === 1 ? 'account has' : 'accounts have'} no active role.</p>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Sign-ins" subtitle={`${logins14} in the last 14 days.`} icon="activity" />
            <CardBody className="pg-stack">
              <DayBars data={insights.loginsPerDay} label="Sign-ins" unit="sign-ins" />
              {insights.loginMethods.length ? <RankList label="Sign-ins by method" rows={insights.loginMethods} /> : null}
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
