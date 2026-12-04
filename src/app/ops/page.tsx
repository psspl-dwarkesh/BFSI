import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate } from '@/i18n';
import { CLAIM_STATUS_LABELS } from '@/server/core/types';
import { clockOffsetMs } from '@/server/clock';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { homeClaims } from '@/server/read/portal-home';
import { opsClaimMix, opsMyTasks, opsRecentActivity } from '@/server/read/ops-overview';
import { Amount, BarChart, ButtonLink, Card, CardBody, CardHeader, Donut, EmptyState, PageHeader, StatTile, Timeline } from '@/ui';
import { navFor } from '../_shell/portal-nav';
import { HomeClaimQueue } from '../_shell/HomeClaimQueue';
import { roleLabel } from '../_shell/PortalFrame';
import { MixRows, isOpenStatus } from './parts';

export const metadata: Metadata = { title: 'My queue' };

export default async function OpsHome() {
  const actor = await requirePortal('ops');
  const { claims, offsetMs, mix, tasks, activity } = await read(async (db, at) => {
    const [claims, mix, tasks, activity, offsetMs] = await Promise.all([
      homeClaims(db, actor, at),
      opsClaimMix(db, actor, at),
      opsMyTasks(db, actor),
      opsRecentActivity(db, actor, at),
      clockOffsetMs(),
    ]);
    return { claims, mix, tasks, activity, offsetMs };
  });

  const statusData = mix.byStatus.filter((s) => isOpenStatus(s.status)).map((s) => ({ label: CLAIM_STATUS_LABELS[s.status], value: s.count }));
  const slaSegments = [
    { label: 'On track', value: mix.onTrack },
    { label: 'At risk', value: mix.atRisk },
    { label: 'Breached', value: mix.breached },
  ].filter((s) => s.value > 0);
  const desks = navFor('ops', actor).flatMap((s) => s.links).filter((l) => l.href !== '/ops' && l.href !== '/ops/claims');

  return (
    <div className="pg">
      <PageHeader
        title="My queue"
        subtitle={roleLabel(actor)}
        actions={<ButtonLink href="/ops/claims" variant="secondary" icon="file-text">All claims</ButtonLink>}
      />

      <div className="ops-kpis">
        <StatTile label="Assigned to me" value={claims.length} icon="inbox" />
        <StatTile label="Open in my scope" value={mix.open} icon="file-text" href="/ops/claims"
          trend={mix.intakeWeekly} trendLabel="Claims registered per week, last 8 weeks" />
        <StatTile label="At risk, under 12h" value={mix.atRisk} tone={mix.atRisk ? 'warning' : 'neutral'} icon="clock" />
        <StatTile label="Breached" value={mix.breached} tone={mix.breached ? 'critical' : 'good'} icon="alert" />
        <StatTile label="Open tasks" value={tasks.total} tone={tasks.total ? 'info' : 'neutral'} icon="clipboard" />
        <StatTile label="Claimed, open claims" value={<Amount paise={mix.openClaimedPaise} />} icon="bank" />
      </div>

      <div className="ops-split ops-split--beside">
        <div className="pg-stack pg-stack--loose">
          <HomeClaimQueue claims={claims} offsetMs={offsetMs} audience="staff" />
          <div className="ops-charts">
            <Card><CardBody>
              {statusData.length
                ? <BarChart title="Where open claims sit" description="Open claims in your scope by status" data={statusData} categoryLabel="Status" valueLabel="Claims" />
                : <EmptyState title="No open claims" compact icon="file-text" />}
            </CardBody></Card>
            <Card><CardBody>
              {slaSegments.length
                ? <Donut title="Promise clocks" description="Open claims against their deadline" segments={slaSegments} centerLabel="Open claims" />
                : <EmptyState title="No clocks running" compact icon="clock" />}
            </CardBody></Card>
          </div>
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
          {desks.length ? (
            <Card>
              <CardHeader title="Your desks" icon="layers" />
              <CardBody>
                <div className="ops-links">
                  {desks.map((d) => <ButtonLink key={d.href} href={d.href} variant="secondary" size="sm" icon={d.icon}>{d.label}</ButtonLink>)}
                </div>
              </CardBody>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
