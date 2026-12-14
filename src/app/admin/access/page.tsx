// A1 Access reviews: the periodic recertification queue. Each line pairs a person and a role with a reviewer, a due
// date and the confirm or revoke decision; only the assigned reviewer decides a line. Below it, role grants waiting
// for a second person: grants this person requested go to the claims manager and are shown as waiting, not decided here.
import type { Metadata } from 'next';
import { formatDate } from '@/i18n';
import { read } from '@/server/command';
import { now as clockNow } from '@/server/clock';
import { ROLE_LABELS, type Role } from '@/server/core/types';
import { requirePageRole } from '@/server/portal';
import { adminAccessReviews } from '@/server/read/admin';
import { Badge, Card, CardBody, CardHeader, DataTable, EmptyState, KeyValueList, PageHeader, StatusChip, type DataTableColumn } from '@/ui';
import { userKindLabel } from '../labels';
import { AccessReviewDecide, RoleGrantDecide, StartReviewForm } from './DecisionForms';

export const metadata: Metadata = { title: 'Access reviews' };
export const dynamic = 'force-dynamic';

type PendingGrant = { id: string; userName: string; role: Role; grantedByName: string | null; grantedAt: string; mine: boolean };

export default async function AdminAccessPage() {
  const actor = await requirePageRole('admin', 'security_admin', 'user_admin');
  const [rows, grants] = await Promise.all([
    read((db) => adminAccessReviews(db)),
    // Grants about or by this person are never theirs to decide (four-eyes, decideRole). Those they requested are
    // listed apart, as waiting for the claims manager.
    read((db) => db.query<PendingGrant>(
      `select ra.id, u.display_name as "userName", ra.role,
              gb.display_name as "grantedByName", ra.granted_at::text as "grantedAt",
              (ra.granted_by = $1::text) as mine
         from insure.role_assignments ra
         join insure.users u on u.id = ra.user_id
         left join insure.users gb on gb.id::text = ra.granted_by
        where ra.status = 'pending_approval' and ra.user_id <> $1::uuid
        order by ra.granted_at desc`, [actor.id])),
  ]);
  const toDecide = grants.filter((g) => !g.mine);
  const waiting = grants.filter((g) => g.mine);

  const at = await clockNow();
  const nowMs = at.getTime();
  const pending = rows.filter((r) => !r.decision);
  const mineOpen = pending.filter((r) => r.reviewerId === actor.id);
  const overdue = pending.filter((r) => new Date(r.dueAt).getTime() < nowMs);
  const canStart = actor.roles.includes('security_admin') || actor.roles.includes('compliance_auditor');
  const monthName = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(at);

  return (
    <div className="pg">
      <PageHeader title="Access reviews" subtitle="Periodic recertification: confirm each person still needs the role, or revoke it." />

      <div className="pg-split ad-split pg-flow">
      <div className="pg-stack">
      <Card>
        <CardHeader title="Recertification queue" subtitle="You decide the lines assigned to you. Nobody reviews their own access." icon="shield-check" />
        <CardBody>
          <DataTable
            caption="Access reviews"
            captionHidden
            rowKey={(r) => r.id}
            rows={rows}
            empty={<EmptyState title="No access review yet" body={canStart ? 'Start a review to ask each reviewer to confirm or revoke the roles people hold.' : 'No recertification review is running right now.'} icon="clipboard" compact />}
            columns={[
              {
                key: 'user', header: 'Person', rowHeader: true,
                render: (r) => (
                  <span className="pg-stack pg-stack--tight">
                    <strong>{r.userName}</strong>
                    <span className="pg-small pg-muted">{userKindLabel(r.userKind)} · {r.campaign}</span>
                  </span>
                ),
              },
              { key: 'role', header: 'Role', render: (r) => <Badge tone="accent">{ROLE_LABELS[r.role] ?? r.role}</Badge> },
              { key: 'reviewer', header: 'Reviewer', hideBelow: 'md', render: (r) => r.reviewerId === actor.id ? 'You' : (r.reviewerName ?? <span className="pg-muted">Not assigned</span>) },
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
                  ? <StatusChip tone={r.decision === 'confirm' ? 'good' : 'neutral'} size="sm">{r.decision === 'confirm' ? 'Confirmed' : 'Revoked'}</StatusChip>
                  : r.reviewerId === actor.id
                    ? <AccessReviewDecide id={r.id} />
                    : <span className="pg-small pg-muted">Waiting for {r.reviewerName ?? 'a reviewer'}</span>,
              },
            ] satisfies DataTableColumn<(typeof rows)[number]>[]}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Role grants to approve" subtitle="Each grant needs a second person: not the one who asked for it, not the person who gets it. Clashing roles are blocked." icon="user-check" />
        <CardBody className="pg-stack">
          <DataTable
            caption="Role grants to approve"
            captionHidden
            rowKey={(g) => g.id}
            rows={toDecide}
            empty={<EmptyState title="Nothing for you to approve" body="Grants other people request appear here." icon="shield-check" compact />}
            columns={[
              { key: 'user', header: 'Person', rowHeader: true, render: (g) => <strong>{g.userName}</strong> },
              { key: 'role', header: 'Role', render: (g) => <Badge tone="accent">{ROLE_LABELS[g.role] ?? g.role}</Badge> },
              { key: 'grantedBy', header: 'Requested by', hideBelow: 'md', render: (g) => g.grantedByName ?? <span className="pg-muted">Not recorded</span> },
              { key: 'at', header: 'Requested', align: 'end', hideBelow: 'md', render: (g) => <span className="pg-num pg-muted">{formatDate(g.grantedAt)}</span> },
              { key: 'decide', header: 'Decision', render: (g) => <RoleGrantDecide assignmentId={g.id} /> },
            ] satisfies DataTableColumn<PendingGrant>[]}
          />
          {waiting.length ? (
            <div className="pg-stack pg-stack--tight">
              <h3 className="pg-section-title">You requested these. Waiting for the claims manager to approve</h3>
              <ul className="pg-list pg-list--divided" role="list">
                {waiting.map((g) => (
                  <li key={g.id} className="pg-cluster pg-cluster--between">
                    <span><strong>{g.userName}</strong> <span className="pg-muted">· {ROLE_LABELS[g.role] ?? g.role}</span></span>
                    <span className="pg-small pg-muted pg-num">Requested {formatDate(g.grantedAt)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </CardBody>
      </Card>
      </div>

      <aside className="ad-side" aria-label="Review summary">
        <Card>
          <CardHeader title="Summary" icon="clipboard" />
          <CardBody className="pg-stack">
            <KeyValueList items={[
              { label: 'Lines waiting for you', value: <span className="pg-num">{mineOpen.length}</span> },
              { label: 'Lines waiting for anyone', value: <span className="pg-num">{pending.length}</span>, hint: overdue.length ? `${overdue.length} overdue` : undefined },
              { label: 'Lines decided', value: <span className="pg-num">{rows.length - pending.length} of {rows.length}</span> },
              { label: 'Role grants waiting for you', value: <span className="pg-num">{toDecide.length}</span> },
            ]} />
            {canStart ? (
              pending.length
                ? <p className="ad-note">A new review can start once every open line is decided.</p>
                : <StartReviewForm defaultName={`Access review, ${monthName}`} />
            ) : null}
          </CardBody>
        </Card>
      </aside>
      </div>
    </div>
  );
}
