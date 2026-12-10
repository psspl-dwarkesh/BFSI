// O · Team & access (claims manager): the claims team the manager can add to, their roles, and the role requests the
// manager raised that are waiting for a security administrator. Adding someone creates their operations account and
// requests one role below the manager's own (role-ladder.ts); nothing becomes active without a second person.
import type { Metadata } from 'next';
import { formatDateTime } from '@/i18n';
import { formatINR } from '@/server/core/money';
import { ROLE_LABELS } from '@/server/core/types';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { proposableRoles } from '@/server/domain/role-ladder';
import { authorityCaps } from '@/server/domain/people';
import { teamForManager, type PendingProposal, type TeamMember } from '@/server/read/people';
import { Badge, Card, CardBody, CardHeader, DataTable, EmptyState, PageHeader, StatTile, StatusChip, type DataTableColumn } from '@/ui';
import { AddPersonForm } from '@/app/admin/users/AddPersonForm';
import { addTeamMember } from './actions';
import '@/app/admin/users/people.css';

export const metadata: Metadata = { title: 'Team & access' };
export const dynamic = 'force-dynamic';

export default async function TeamPage() {
  const actor = await requirePageRole('ops', 'claims_manager');
  const roles = proposableRoles(actor.roles);
  const [{ members, proposals }, caps] = await Promise.all([
    read((db) => teamForManager(db, actor)),
    read((db) => authorityCaps(db, actor, roles)),
  ]);
  const active = members.filter((m) => m.active && m.roles.length);
  const waiting = members.filter((m) => m.pendingRoles.length).length;
  const lines = actor.lines.filter((l): l is 'health' | 'motor' => l === 'health' || l === 'motor');

  return (
    <div className="pg">
      <PageHeader
        title="Team & access"
        subtitle="Add people to your claims team. Each role you propose is approved by a security administrator before it works."
      />

      <section aria-label="Team summary" className="pg-grid pg-grid--tiles">
        <StatTile label="People in your team" value={active.length} icon="users" />
        <StatTile label="Roles waiting for approval" value={proposals.length} icon="clock" tone={proposals.length ? 'info' : 'neutral'} hint={waiting ? `${waiting} ${waiting === 1 ? 'person' : 'people'} affected` : undefined} />
        <StatTile label="Your approval authority" value={formatINR(actor.authorityLimitPaise)} icon="shield-check" hint="New people get no more than this" />
      </section>

      <div className="pg-split ops-split">
        <div className="pg-stack">
          <Card>
            <CardHeader title="Your team" subtitle={`Claims staff on ${lines.map((l) => (l === 'health' ? 'health' : 'motor')).join(' and ')}${actor.regions.length ? ` in ${actor.regions.join(', ')}` : ''}.`} icon="users" />
            <CardBody>
              <DataTable
                caption="Your claims team"
                captionHidden
                rowKey={(m) => m.id}
                rows={members}
                empty={<EmptyState title="Nobody in your team yet" body="Add a team member to get started." icon="users" compact />}
                columns={[
                  {
                    key: 'who', header: 'Person', rowHeader: true,
                    render: (m) => (
                      <div className="pg-stack pg-stack--tight">
                        <strong>{m.displayName}</strong>
                        <span className="pg-small pg-muted">{m.title ?? ''}</span>
                      </div>
                    ),
                  },
                  {
                    key: 'roles', header: 'Roles',
                    render: (m) => (
                      <div className="pg-cluster">
                        {m.roles.map((r) => <Badge key={r} tone="brand">{ROLE_LABELS[r]}</Badge>)}
                        {m.pendingRoles.map((r) => <Badge key={r} tone="outline">{`${ROLE_LABELS[r]} · waiting`}</Badge>)}
                      </div>
                    ),
                  },
                  { key: 'scope', header: 'Lines and regions', hideBelow: 'md', render: (m) => <span className="pg-small">{`${m.lines.join(', ')}${m.regions.length ? ` · ${m.regions.join(', ')}` : ''}`}</span> },
                  { key: 'authority', header: 'Authority', align: 'end', hideBelow: 'md', render: (m) => <span className="pg-num">{m.authorityLimitPaise ? formatINR(m.authorityLimitPaise) : '—'}</span> },
                  { key: 'state', header: 'Account', render: (m) => <StatusChip tone={m.active ? 'good' : 'neutral'} size="sm">{m.active ? 'Active' : 'Switched off'}</StatusChip> },
                ] satisfies DataTableColumn<TeamMember>[]}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Your role requests" subtitle="Waiting for a security administrator." icon="clock" />
            <CardBody>
              <DataTable
                caption="Role requests you raised"
                captionHidden
                rowKey={(p) => p.id}
                rows={proposals}
                empty={<EmptyState title="No requests waiting" compact />}
                columns={[
                  { key: 'who', header: 'Person', rowHeader: true, render: (p) => p.userName },
                  { key: 'role', header: 'Role', render: (p) => ROLE_LABELS[p.role] },
                  { key: 'when', header: 'Requested', render: (p) => <span className="pg-small">{formatDateTime(p.requestedAt)}</span> },
                ] satisfies DataTableColumn<PendingProposal>[]}
              />
            </CardBody>
          </Card>
        </div>

        <aside className="ops-side" aria-label="Add a team member">
          <Card>
            <CardHeader title="Add a team member" subtitle="Roles below claims manager only. Finance, fraud and grievance roles are added by user administrators." icon="user" />
            <CardBody>
              <AddPersonForm
                action={addTeamMember}
                roles={roles.map((r) => ({ value: r, label: ROLE_LABELS[r], capPaise: caps[r] ?? 0 }))}
                lines={lines}
                regionsDefault={actor.regions.join(', ')}
                regionsHint={actor.regions.length ? `Within your regions: ${actor.regions.join(', ')}.` : 'Comma separated. Blank means every region.'}
                submitLabel="Add and request role"
                approvalNote="A security administrator approves the role in Access reviews. They sign in with their work email or mobile."
              />
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
