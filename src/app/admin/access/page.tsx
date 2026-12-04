import { now as clockNow } from '@/server/clock';
// A1 Access reviews: the periodic recertification queue — each campaign line pairs a user and a role with a
// reviewer, a due date and the confirm/revoke decision. Read-only this pass (deciding happens in the campaign tool).
import type { Metadata } from 'next';
import { formatDate } from '@/i18n';
import { read } from '@/server/command';
import { ROLE_LABELS, type Role } from '@/server/core/types';
import { requirePageRole } from '@/server/portal';
import { adminAccessReviews } from '@/server/read/admin';
import { Badge, Card, CardBody, CardHeader, DataTable, Donut, EmptyState, Meter, PageHeader, StatTile, StatusChip, type DataTableColumn } from '@/ui';
import { RankList } from '../AdminWidgets';
import { AccessReviewDecide, RoleGrantDecide } from './DecisionForms';

export const metadata: Metadata = { title: 'Access reviews' };
export const dynamic = 'force-dynamic';

type PendingGrant = { id: string; userName: string; role: Role; grantedByName: string | null; grantedAt: string };

export default async function AdminAccessPage() {
  await requirePageRole('admin', 'security_admin', 'user_admin');
  const [rows, pendingGrants] = await Promise.all([
    read((db) => adminAccessReviews(db)),
    read((db) => db.query<PendingGrant>(
      `select ra.id, u.display_name as "userName", ra.role,
              gb.display_name as "grantedByName", ra.granted_at::text as "grantedAt"
         from insure.role_assignments ra
         join insure.users u on u.id = ra.user_id
         left join insure.users gb on gb.id::text = ra.granted_by
        where ra.status = 'pending_approval'
        order by ra.granted_at desc`)),
  ]);

  const nowMs = (await clockNow()).getTime();
  const pending = rows.filter((r) => !r.decision);
  const overdue = pending.filter((r) => new Date(r.dueAt).getTime() < nowMs);
  const revoked = rows.filter((r) => r.decision === 'revoke');
  const confirmed = rows.filter((r) => r.decision === 'confirm');
  const decided = rows.length - pending.length;
  const campaigns = [...new Set(rows.map((r) => r.campaign))].map((c) => {
    const lines = rows.filter((r) => r.campaign === c);
    const done = lines.filter((r) => r.decision).length;
    return { name: c, total: lines.length, done };
  });
  const recent = rows.filter((r) => r.decidedAt).sort((a, b) => new Date(b.decidedAt!).getTime() - new Date(a.decidedAt!).getTime()).slice(0, 6);
  const grantsByRole = Object.entries(pendingGrants.reduce<Record<string, number>>((m, g) => { const k = ROLE_LABELS[g.role] ?? g.role; m[k] = (m[k] ?? 0) + 1; return m; }, {}))
    .map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count);

  return (
    <div className="pg">
      <PageHeader title="Access reviews" subtitle="Periodic recertification: confirm each person still needs the role, or revoke it." />

      <section aria-label="Review summary" className="pg-grid pg-grid--tiles">
        <StatTile label="Lines in campaign" value={rows.length} icon="clipboard" />
        <StatTile label="Awaiting decision" value={pending.length} tone={pending.length ? 'info' : 'neutral'} icon="clock" />
        <StatTile label="Overdue" value={overdue.length} tone={overdue.length ? 'critical' : 'good'} icon="alert-circle" />
        <StatTile label="Revoked this cycle" value={revoked.length} icon="x-circle" />
        <StatTile label="Role grants awaiting approval" value={pendingGrants.length} tone={pendingGrants.length ? 'info' : 'neutral'} icon="user-check" />
      </section>

      <div className="pg-split ad-split pg-flow">
      <div className="pg-stack">
      <Card>
        <CardHeader title="Recertification queue" subtitle="Reviewer is never the same person as the user under review (segregation of duties)." icon="shield-check" />
        <CardBody>
          <DataTable
            caption="Access reviews"
            captionHidden
            rowKey={(r) => r.id}
            rows={rows}
            empty={<EmptyState title="No access reviews" body="No recertification campaign is running right now." icon="clipboard" compact />}
            columns={[
              { key: 'campaign', header: 'Campaign', rowHeader: true, render: (r) => <strong>{r.campaign}</strong> },
              {
                key: 'user', header: 'User',
                render: (r) => (
                  <span className="pg-stack pg-stack--tight">
                    <span>{r.userName}</span>
                    <Badge tone="outline">{r.userKind}</Badge>
                  </span>
                ),
              },
              { key: 'role', header: 'Role', render: (r) => <Badge tone="accent">{ROLE_LABELS[r.role] ?? r.role}</Badge> },
              { key: 'reviewer', header: 'Reviewer', hideBelow: 'md', render: (r) => r.reviewerName ?? <span className="pg-muted">Unassigned</span> },
              {
                key: 'due', header: 'Due', align: 'end',
                render: (r) => {
                  const od = !r.decision && new Date(r.dueAt).getTime() < nowMs;
                  return (
                    <span className="pg-stack pg-stack--tight">
                      <span className="pg-num">{formatDate(r.dueAt)}</span>
                      {od ? <StatusChip tone="critical" size="sm">Overdue</StatusChip> : null}
                    </span>
                  );
                },
              },
              {
                key: 'decision', header: 'Decision',
                render: (r) => r.decision
                  ? <StatusChip tone={r.decision === 'confirm' ? 'good' : 'critical'} size="sm">{r.decision === 'confirm' ? 'Confirmed' : 'Revoked'}</StatusChip>
                  : <AccessReviewDecide id={r.id} />,
              },
            ] satisfies DataTableColumn<(typeof rows)[number]>[]}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Role grant approvals" subtitle="Each pending grant needs a second person (four-eyes): not the grantor, not the user. Clashes are blocked." icon="shield-check" />
        <CardBody>
          <DataTable
            caption="Pending role grants"
            captionHidden
            rowKey={(g) => g.id}
            rows={pendingGrants}
            empty={<EmptyState title="No pending role grants" body="Grants requested from Users & roles appear here for approval." icon="shield-check" compact />}
            columns={[
              { key: 'user', header: 'User', rowHeader: true, render: (g) => <strong>{g.userName}</strong> },
              { key: 'role', header: 'Role', render: (g) => <Badge tone="accent">{ROLE_LABELS[g.role] ?? g.role}</Badge> },
              { key: 'grantedBy', header: 'Requested by', hideBelow: 'md', render: (g) => g.grantedByName ?? <span className="pg-muted">—</span> },
              { key: 'at', header: 'Requested', align: 'end', hideBelow: 'md', render: (g) => <span className="pg-num pg-muted">{formatDate(g.grantedAt)}</span> },
              { key: 'decide', header: 'Decision', render: (g) => <RoleGrantDecide assignmentId={g.id} /> },
            ] satisfies DataTableColumn<PendingGrant>[]}
          />
        </CardBody>
      </Card>
      </div>

      <aside className="ad-side" aria-label="Review summaries">
        <Card>
          <CardBody>
            <Donut
              title="Review outcomes"
              description="Decisions recorded and lines still waiting."
              segments={[
                { label: 'Confirmed', value: confirmed.length },
                { label: 'Revoked', value: revoked.length },
                { label: 'Awaiting decision', value: pending.length },
              ]}
              centerLabel="Lines"
              labels={{ part: 'Outcome', value: 'Lines', share: 'Share' }}
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Campaign progress" subtitle={`${decided} of ${rows.length} lines decided.`} icon="clipboard" />
          <CardBody className="ad-meters">
            {campaigns.length ? campaigns.map((c) => (
              <Meter
                key={c.name}
                value={c.total ? Math.round((c.done / c.total) * 100) : 0}
                label={c.name}
                tone={c.done === c.total ? 'good' : 'info'}
                bands={[{ upTo: 100, label: `${c.done} of ${c.total}` }]}
              />
            )) : <EmptyState title="No campaigns" compact />}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Recent decisions" icon="history" />
          <CardBody>
            {recent.length ? (
              <ul className="ad-feed" aria-label="Recent access review decisions">
                {recent.map((r) => (
                  <li key={r.id}>
                    <div className="ad-feed__main">
                      <span className="ad-feed__title">{r.userName}</span>
                      <span className="ad-feed__meta">{ROLE_LABELS[r.role] ?? r.role}{r.reviewerName ? ` · by ${r.reviewerName}` : ''}</span>
                      <span className="ad-feed__meta">{formatDate(r.decidedAt!)}</span>
                    </div>
                    <StatusChip tone={r.decision === 'confirm' ? 'good' : 'critical'} size="sm">{r.decision === 'confirm' ? 'Confirmed' : 'Revoked'}</StatusChip>
                  </li>
                ))}
              </ul>
            ) : <EmptyState title="No decisions yet" compact />}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Pending grants by role" icon="shield-check" />
          <CardBody>
            {grantsByRole.length ? <RankList label="Pending role grants by role" rows={grantsByRole} /> : <EmptyState title="No pending grants" compact />}
          </CardBody>
        </Card>
      </aside>
      </div>
    </div>
  );
}
