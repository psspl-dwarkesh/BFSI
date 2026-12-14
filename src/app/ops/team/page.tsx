// O · Team & access (claims manager): the claims that need a person, with assign in place; the claims team the manager
// can add to, their roles and open claims; and the role requests the manager raised that are waiting for the administrator. Adding someone creates their operations account and
// requests one role below the manager's own (role-ladder.ts); nothing becomes active without a second person.
import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate, formatDateTime } from '@/i18n';
import { formatINR } from '@/server/core/money';
import { ROLE_LABELS } from '@/server/core/types';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { proposableRoles } from '@/server/domain/role-ladder';
import { authorityCaps } from '@/server/domain/people';
import { claimsToAssign, teamForManager, type ClaimToAssign, type PendingProposal, type TeamMember } from '@/server/read/people';
import { Badge, Card, CardBody, CardHeader, DataTable, EmptyState, PageHeader, StatusChip, type DataTableColumn } from '@/ui';
import { AssignClaimForm } from './AssignClaimForm';
import { AddPersonForm } from '@/app/admin/users/AddPersonForm';
import { addTeamMember } from './actions';
import '@/app/admin/users/people.css';

export const metadata: Metadata = { title: 'Team & access' };

const WHY: Record<ClaimToAssign['why'], { label: string; tone: 'warning' | 'critical' }> = {
  unassigned: { label: 'Unassigned', tone: 'warning' },
  overdue: { label: 'Past promise date', tone: 'critical' },
  holder_inactive: { label: 'Holder switched off', tone: 'warning' },
};
export const dynamic = 'force-dynamic';

export default async function TeamPage() {
  const actor = await requirePageRole('ops', 'claims_manager');
  const roles = proposableRoles(actor.roles);
  const [{ members, proposals }, caps, queue] = await Promise.all([
    read((db) => teamForManager(db, actor)),
    read((db) => authorityCaps(db, actor, roles)),
    read((db, at) => claimsToAssign(db, actor, at)),
  ]);
  const lines = actor.lines.filter((l): l is 'health' | 'motor' => l === 'health' || l === 'motor');

  return (
    <div className="pg">
      <PageHeader
        title="Team & access"
        subtitle="Give claims to your team and add people to it. Each role you propose starts working once the administrator approves it."
      />

      <div className="pg-split ops-split">
        <div className="pg-stack">
          <Card>
            <CardHeader title="Claims waiting for a person" subtitle="Unassigned, past their promise date, or held by a switched-off account, in your lines and regions." icon="inbox" />
            <CardBody>
              {queue.length ? (
                <ul className="pg-list pg-list--divided" role="list" aria-label="Claims waiting for a person">
                  {queue.map((c) => (
                    <li key={c.claimNo} className="ops-queue__row">
                      <div className="pg-stack pg-stack--tight">
                        <span className="pg-cluster">
                          <Link href={`/ops/claims/${c.claimNo}`} className="pg-num">{c.claimNo}</Link>
                          <StatusChip tone={WHY[c.why].tone} size="sm">{WHY[c.why].label}</StatusChip>
                        </span>
                        <span className="pg-small pg-muted">
                          {[c.customer, c.line === 'health' ? 'Health' : 'Motor', c.holder ? `with ${c.holder}` : null, c.slaDueAt ? `${c.pastDue ? 'was due' : 'due'} ${formatDate(c.slaDueAt)}` : null].filter(Boolean).join(' · ')}
                        </span>
                      </div>
                      <AssignClaimForm claimNo={c.claimNo} people={c.candidates} />
                    </li>
                  ))}
                </ul>
              ) : <EmptyState title="Every open claim has someone on it" icon="check-circle" compact />}
            </CardBody>
          </Card>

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
                  { key: 'open', header: 'Open claims', align: 'end', render: (m) => <span className="pg-num">{m.openClaims}</span> },
                  { key: 'state', header: 'Account', render: (m) => <StatusChip tone={m.active ? 'good' : 'neutral'} size="sm">{m.active ? 'Active' : 'Switched off'}</StatusChip> },
                ] satisfies DataTableColumn<TeamMember>[]}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Your role requests" subtitle="Waiting for the administrator." icon="clock" />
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
            <CardHeader title="Add a team member" subtitle="Roles below claims manager only. Finance, fraud and grievance roles are added by the administrator." icon="user" />
            <CardBody>
              <AddPersonForm
                action={addTeamMember}
                roles={roles.map((r) => ({ value: r, label: ROLE_LABELS[r], capPaise: caps[r] ?? 0 }))}
                lines={lines}
                regionsDefault={actor.regions.join(', ')}
                regionsHint={actor.regions.length ? `Within your regions: ${actor.regions.join(', ')}.` : 'Comma separated. Blank means every region.'}
                submitLabel="Add and request role"
                approvalNote="The administrator approves the role in Access reviews. They sign in with their work email or mobile."
              />
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
