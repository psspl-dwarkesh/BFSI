import type { Metadata } from 'next';
import { formatDateTime } from '@/i18n/shared';
import { read } from '@/server/command';
import { ROLE_LABELS } from '@/server/core/types';
import { requirePortal } from '@/server/portal';
import { adminHomeTasks } from '@/server/read/portal-home';
import { Card, CardBody, CardHeader, EmptyState, PageHeader, StatusChip } from '@/ui';

export const metadata: Metadata = { title: 'Control console overview' };

export default async function AdminHome() {
  const actor = await requirePortal('admin');
  const tasks = await read((db) => adminHomeTasks(db, actor));

  return (
    <div className="pg">
      <PageHeader title="Control console overview" subtitle={actor.roles.map((role) => ROLE_LABELS[role]).join(' · ')} />
      <Card aria-labelledby="admin-queue-title">
        <CardHeader id="admin-queue-title" title="Pending work" icon="inbox" />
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
    </div>
  );
}
