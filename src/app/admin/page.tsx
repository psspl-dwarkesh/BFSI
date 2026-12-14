import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDateTime } from '@/i18n/shared';
import { read } from '@/server/command';
import { ROLE_LABELS } from '@/server/core/types';
import { requirePortal } from '@/server/portal';
import { adminConsoleTasks, adminHomeOverview } from '@/server/read/admin-overview';
import { Card, CardBody, CardHeader, DataTable, EmptyState, PageHeader, StatTile, StatusChip, type DataTableColumn } from '@/ui';
import { ChangeFeed, configTitle, sentence } from './AdminWidgets';

export const metadata: Metadata = { title: 'Control console overview' };

const KIND_LABEL: Record<string, string> = { rule_set: 'Rule sets', threshold: 'Thresholds', template: 'Templates' };
const KIND_HREF: Record<string, string> = { rule_set: '/admin/rules', threshold: '/admin/thresholds', template: '/admin/templates' };

export default async function AdminHome() {
  const actor = await requirePortal('admin');
  const [tasks, overview] = await Promise.all([
    read((db) => adminConsoleTasks(db, actor)),
    read((db, at) => adminHomeOverview(db, at.toISOString())),
  ]);

  const { configs, grants, imports } = overview.awaiting;
  const approvals = configs + grants + imports;
  const liveConfigs = overview.configByKind.reduce((n, c) => n + c.live, 0);
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

  return (
    <div className="pg">
      <PageHeader title="Control console overview" subtitle={actor.roles.map((role) => ROLE_LABELS[role]).join(' · ')} />

      <section aria-label="Console summary" className="pg-grid pg-grid--tiles">
        <StatTile
          label="Changes awaiting approval"
          value={approvals}
          icon="clock"
          tone={approvals ? 'info' : 'neutral'}
          hint={`${plural(configs, 'configuration change', 'configuration changes')}, ${plural(grants, 'role grant', 'role grants')}, ${plural(imports, 'policyholder file', 'policyholder files')}`}
        />
        <StatTile
          label="Access review lines open"
          value={overview.reviews.pending}
          icon="clipboard"
          tone={overview.reviews.overdue ? 'critical' : 'neutral'}
          hint={overview.reviews.overdue ? `${overview.reviews.overdue} overdue` : 'None overdue'}
        />
        <StatTile label="Configurations in force" value={liveConfigs} icon="sliders" hint="Live items across all configuration kinds" />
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
                        {task.href ? <Link href={task.href}><strong>{task.title}</strong></Link> : <strong>{task.title}</strong>}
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
            <CardHeader title="Configuration changes in progress" subtitle="Drafts and approved changes that are not live yet. Open the page for the kind to move one forward." icon="sliders" />
            <CardBody>
              {overview.inFlight.length ? (
                <ChangeFeed
                  label="Configuration changes in progress"
                  rows={overview.inFlight.map((c) => ({ id: c.id, title: c.kind === 'template' ? `Message template: ${configTitle(c.kind, c.key)}` : c.kind === 'rule_set' || c.kind === 'threshold' ? configTitle(c.kind, c.key) : `${sentence(c.kind)}: ${configTitle(c.kind, c.key)}`, version: c.version, state: c.state, reason: c.reason, authorName: c.authorName, at: c.at }))}
                />
              ) : <EmptyState title="Nothing in progress" body="Every configuration change is either live or retired." compact />}
            </CardBody>
          </Card>
        </div>

        <aside className="ad-side" aria-label="Configuration in force">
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
                  { key: 'kind', header: 'Kind', rowHeader: true, render: (c) => KIND_HREF[c.kind] ? <Link href={KIND_HREF[c.kind]}><strong>{KIND_LABEL[c.kind]}</strong></Link> : <strong>{KIND_LABEL[c.kind] ?? sentence(c.kind)}</strong> },
                  { key: 'live', header: 'Live', align: 'end', render: (c) => <span className="pg-num">{c.live}</span> },
                  { key: 'open', header: 'In progress', align: 'end', render: (c) => <span className="pg-num">{c.inFlight}</span> },
                ] satisfies DataTableColumn<(typeof overview.configByKind)[number]>[]}
              />
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
