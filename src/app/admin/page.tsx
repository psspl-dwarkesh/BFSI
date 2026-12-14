import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDateTime } from '@/i18n/shared';
import { read } from '@/server/command';
import { ROLE_LABELS, type Role } from '@/server/core/types';
import { requirePortal } from '@/server/portal';
import { adminHomeOverview } from '@/server/read/admin-overview';
import { adminHomeTasks } from '@/server/read/portal-home';
import { Card, CardBody, CardHeader, DataTable, Donut, EmptyState, Meter, PageHeader, StatTile, StatusChip, type DataTableColumn } from '@/ui';
import { ChangeFeed, DayBars, configTitle, sentence } from './AdminWidgets';

export const metadata: Metadata = { title: 'Control console overview' };

const KIND_LABEL: Record<string, string> = { rule_set: 'Rule sets', threshold: 'Thresholds', template: 'Templates' };
const KIND_HREF: Record<string, string> = { rule_set: '/admin/rules', threshold: '/admin/thresholds', template: '/admin/templates' };

export default async function AdminHome() {
  const actor = await requirePortal('admin');
  const [tasks, overview] = await Promise.all([
    read((db) => adminHomeTasks(db, actor)),
    read((db, at) => adminHomeOverview(db, at.toISOString())),
  ]);

  const approvals = overview.pendingGrants + overview.inFlight.length;
  const liveConfigs = overview.configByKind.reduce((n, c) => n + c.live, 0);
  const mfaPercent = overview.people.active ? Math.round((overview.people.mfaEnrolled / overview.people.active) * 100) : 0;
  const roleName = (r: string) => ROLE_LABELS[r as Role] ?? r;
  const topRoles = overview.roleCounts.slice(0, 5);
  const otherRoles = overview.roleCounts.slice(5).reduce((n, r) => n + r.count, 0);
  const roleSegments = [
    ...topRoles.map((r) => ({ label: roleName(r.label), value: r.count })),
    ...(otherRoles ? [{ label: 'Other roles', value: otherRoles }] : []),
  ];

  return (
    <div className="pg">
      <PageHeader title="Control console overview" subtitle={actor.roles.map((role) => ROLE_LABELS[role]).join(' · ')} />

      <section aria-label="Console summary" className="pg-grid pg-grid--tiles">
        <StatTile label="People with access" value={overview.people.active} icon="users" hint={`${overview.people.total} accounts in total`} />
        <StatTile
          label="Changes awaiting approval"
          value={approvals}
          icon="clock"
          tone={approvals ? 'info' : 'neutral'}
          hint={`${overview.pendingGrants} role grants, ${overview.inFlight.length} configuration changes`}
        />
        <StatTile
          label="Access reviews open"
          value={overview.reviews.pending}
          icon="clipboard"
          tone={overview.reviews.overdue ? 'critical' : 'neutral'}
          hint={overview.reviews.overdue ? `${overview.reviews.overdue} overdue` : 'None overdue'}
        />
        <StatTile label="Configurations in force" value={liveConfigs} icon="sliders" hint="Live items across all configuration kinds" />
        <StatTile
          label="Audit events this week"
          value={overview.audit7d}
          icon="history"
          trend={overview.auditPerDay.slice(-12).map((d) => d.count)}
          trendLabel="Audit events per day, last 12 days"
        />
        <StatTile
          label="Kill switches paused"
          value={overview.killSwitches.paused}
          icon="power"
          tone={overview.killSwitches.paused ? 'critical' : 'good'}
          hint={`${overview.killSwitches.total} decision points`}
        />
      </section>

      <div className="pg-split ad-split">
        <div className="pg-stack">
          <Card aria-labelledby="admin-queue-title">
            <CardHeader id="admin-queue-title" title="Pending work" subtitle="Tasks assigned to you or queued for your roles." icon="inbox" />
            <CardBody>
              {tasks.length ? (
                <ul className="pg-list pg-list--divided" role="list">
                  {tasks.map((task) => (
                    <li className="pg-cluster pg-cluster--between" key={task.id}>
                      <div className="pg-stack pg-stack--tight">
                        <strong>{task.title}</strong>
                        {task.dueAt ? <span className="pg-muted">Due {formatDateTime(task.dueAt)}</span> : null}
                      </div>
                      <StatusChip tone="info" size="sm">{task.status === 'in_progress' ? 'In progress' : 'Open'}</StatusChip>
                    </li>
                  ))}
                </ul>
              ) : <EmptyState title="No pending work for your roles" compact />}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Configuration changes in flight" subtitle="Drafts and approved changes that are not live yet. Open the page for the kind to move one forward." icon="sliders" />
            <CardBody>
              {overview.inFlight.length ? (
                <ChangeFeed
                  label="Configuration changes in flight"
                  rows={overview.inFlight.map((c) => ({ id: c.id, title: c.kind === 'template' ? `Message template: ${configTitle(c.kind, c.key)}` : c.kind === 'rule_set' || c.kind === 'threshold' ? configTitle(c.kind, c.key) : `${sentence(c.kind)}: ${configTitle(c.kind, c.key)}`, version: c.version, state: c.state, reason: c.reason, authorName: c.authorName, at: c.at }))}
                />
              ) : <EmptyState title="Nothing in flight" body="Every configuration change is either live or retired." compact />}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Configuration in force" subtitle="Live items and open changes by kind." icon="layers" />
            <CardBody>
              <DataTable
                caption="Configuration in force"
                captionHidden
                rowKey={(c) => c.kind}
                rows={overview.configByKind}
                empty={<EmptyState title="No configuration yet" compact />}
                columns={[
                  { key: 'kind', header: 'Kind', rowHeader: true, render: (c) => <strong>{KIND_LABEL[c.kind] ?? sentence(c.kind)}</strong> },
                  { key: 'live', header: 'Live', align: 'end', render: (c) => <span className="pg-num">{c.live}</span> },
                  { key: 'open', header: 'In flight', align: 'end', render: (c) => <span className="pg-num">{c.inFlight}</span> },
                  {
                    key: 'where', header: 'Page', align: 'end',
                    render: (c) => KIND_HREF[c.kind] ? <Link href={KIND_HREF[c.kind]}>Open</Link> : <span className="pg-muted">-</span>,
                  },
                ] satisfies DataTableColumn<(typeof overview.configByKind)[number]>[]}
              />
            </CardBody>
          </Card>
        </div>

        <aside className="ad-side" aria-label="Console summaries">
          <Card>
            <CardBody>
              {roleSegments.length ? (
                <Donut
                  title="Active role assignments"
                  description="Share of active roles by role."
                  segments={roleSegments}
                  centerLabel="Roles"
                  labels={{ part: 'Role', value: 'People', share: 'Share' }}
                />
              ) : <EmptyState title="No active role assignments" compact />}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Audit activity" subtitle="Recorded actions per day." icon="history" />
            <CardBody>
              <DayBars data={overview.auditPerDay} label="Audit events" unit="events" />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Sign-in security" icon="shield-check" />
            <CardBody className="ad-meters">
              <Meter
                value={mfaPercent}
                label="Active users with MFA"
                tone={mfaPercent >= 90 ? 'good' : 'warning'}
                bands={[{ upTo: 100, label: `${overview.people.mfaEnrolled} of ${overview.people.active}` }]}
              />
              <p className="ad-note">Access reviews: {overview.reviews.total} lines in the campaign, {overview.reviews.pending} awaiting a decision.</p>
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
