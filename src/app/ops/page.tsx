import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate } from '@/i18n';
import { CLAIM_STATUS_LABELS } from '@/server/core/types';
import { clockOffsetMs } from '@/server/clock';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { homeClaims } from '@/server/read/portal-home';
import { opsMyTasks, opsRecentActivity } from '@/server/read/ops-overview';
import { ButtonLink, Card, CardBody, CardHeader, EmptyState, PageHeader, Timeline } from '@/ui';
import { HomeClaimQueue } from '../_shell/HomeClaimQueue';
import { roleLabel } from '../_shell/PortalFrame';
import { MixRows } from './parts';

export const metadata: Metadata = { title: 'My queue' };

export default async function OpsHome() {
  const actor = await requirePortal('ops');
  const { claims, offsetMs, tasks, activity } = await read(async (db, at) => {
    const [claims, tasks, activity, offsetMs] = await Promise.all([
      homeClaims(db, actor, at),
      opsMyTasks(db, actor),
      opsRecentActivity(db, actor, at),
      clockOffsetMs(),
    ]);
    return { claims, tasks, activity, offsetMs };
  });

  return (
    <div className="pg">
      <PageHeader
        title="My queue"
        subtitle={roleLabel(actor)}
        actions={<ButtonLink href="/ops/claims" variant="secondary" icon="file-text">All claims</ButtonLink>}
      />

      <div className="ops-split ops-split--beside">
        <div className="pg-stack pg-stack--loose">
          <HomeClaimQueue claims={claims} offsetMs={offsetMs} audience="staff" />
          <Card>
            <CardHeader title="Recent activity" icon="activity" subtitle="Latest status changes on claims in your scope" />
            <CardBody>
              {activity.length ? (
                <Timeline
                  label="Recent claim activity"
                  items={activity.map((a) => ({
                    id: a.id,
                    at: a.at,
                    title: <><Link href={`/ops/claims/${a.claimNo}`} className="pg-num">{a.claimNo}</Link> moved to {CLAIM_STATUS_LABELS[a.to]?.toLowerCase() ?? a.to}</>,
                    actorLabel: `by ${a.actor}`,
                    detail: a.reason ?? undefined,
                    state: 'done' as const,
                  }))}
                />
              ) : <EmptyState title="No recent activity" compact icon="activity" />}
            </CardBody>
          </Card>
        </div>

        <div className="ops-side">
          <Card>
            <CardHeader title="My tasks" icon="clipboard" subtitle={tasks.total > tasks.rows.length ? `Showing ${tasks.rows.length} of ${tasks.total}` : undefined} />
            <CardBody>
              {tasks.rows.length ? (
                <MixRows
                  label="Open tasks"
                  items={tasks.rows.map((t) => ({
                    label: (() => {
                      const meta = [t.recordRef && !t.title.includes(t.recordRef) ? t.recordRef : null, t.pooled ? 'Team pool' : null].filter(Boolean).join(' · ');
                      return <><span>{t.title}</span>{meta ? <span className="pg-small pg-muted ops-rows__meta">{meta}</span> : null}</>;
                    })(),
                    figure: t.dueAt ? <span className="pg-small">{formatDate(t.dueAt)}</span> : <span className="pg-small pg-muted">No date</span>,
                  }))}
                />
              ) : <EmptyState title="No open tasks" compact icon="check-circle" />}
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
