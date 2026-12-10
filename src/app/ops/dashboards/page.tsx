// O12 · Manager dashboards: the bottleneck view (claims by status), an SLA heat map by stage, team workload, and the
// kill switches a claims manager pulls to send every case at a decision point to a person.
import type { Metadata } from 'next';
import { CLAIM_STATUS_LABELS } from '@/server/core/types';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { opsDashboards } from '@/server/read/ops';
import { opsDashExtras } from '@/server/read/ops-overview';
import { claimsHeadline } from '@/server/read/claims-analytics';
import { listKillSwitches } from '@/server/domain/kill-switches';
import { killSwitchPhrase } from '@/app/admin/health/phrase';
import { setKillSwitchFromOpsAction } from './actions';
import { formatHours, percentText, rate } from '@/server/read/analytics-math';
import { Amount, BarChart, Card, CardBody, CardHeader, ClaimStatusChip, DataTable, Donut, EmptyState, HeatMap, KillSwitchConfirm, PageHeader, Sparkline, StatTile, StatusChip, type DataTableColumn } from '@/ui';
import Link from 'next/link';
import { formatRelative } from '@/i18n';
import { LANE_LABELS, titleCase } from '../labels';
import { LINE_LABELS, MixRows } from '../parts';

export const metadata: Metadata = { title: 'Manager dashboards' };
export const dynamic = 'force-dynamic';

export default async function OpsDashboardsPage() {
  await requirePageRole('ops', 'claims_manager');
  const { d, x, h, switches, nowMs } = await read(async (db, at) => {
    const [d, x, h, switches] = await Promise.all([opsDashboards(db, at), opsDashExtras(db, at), claimsHeadline(db, at, 90), listKillSwitches(db)]);
    return { d, x, h, switches, nowMs: at.getTime() };
  });
  const paused = switches.filter((k) => k.active).length;
  const rejectionRate = rate(h.rejected, h.decisions);
  const stpRate = rate(h.straightThrough, h.approvals);
  const lineSegments = x.byLine.map((l) => ({ label: LINE_LABELS[l.line] ?? l.line, value: l.count }));
  const registered = x.intakeWeekly.reduce((n, v) => n + v, 0);
  const closed = x.closedWeekly.reduce((n, v) => n + v, 0);

  const statusData = d.byStatus.map((s) => ({ label: CLAIM_STATUS_LABELS[s.status] ?? titleCase(s.status), value: s.count }));
  const laneData = d.byLane.map((l) => ({ label: LANE_LABELS[l.lane] ?? titleCase(l.lane), value: l.count }));
  const slaRows = d.slaByStage.map((r) => r.bucket);
  const slaValues = d.slaByStage.map((r) => [r.onTrack, r.atRisk, r.breached]);

  const workloadCols: DataTableColumn<(typeof d.workload)[number]>[] = [
    { key: 'queueRole', header: 'Queue', rowHeader: true, render: (w) => (w.queueRole ? titleCase(w.queueRole) : 'Unqueued') },
    { key: 'assignee', header: 'Assignee', render: (w) => w.assignee ?? <span className="pg-muted">Unassigned pool</span> },
    { key: 'open', header: 'Open', align: 'end', render: (w) => <span className="pg-num">{w.open}</span> },
    { key: 'inProgress', header: 'In progress', align: 'end', render: (w) => <span className="pg-num">{w.inProgress}</span> },
  ];

  return (
    <div className="pg">
      <PageHeader title="Manager dashboards" subtitle="Where claims pile up, what is about to breach, and how the work is spread." />
      <div className="ops-kpis">
        <StatTile label="Open claims" value={d.openClaims} href="/ops/claims" icon="file-text" trend={x.intakeWeekly} trendLabel="Claims registered per week, last 8 weeks" />
        <StatTile label="Breaching now" value={d.breaching} tone={d.breaching ? 'critical' : 'good'} icon="alert" />
        <StatTile label="Open grievances" value={d.openGrievances} tone={d.openGrievances ? 'warning' : 'neutral'} href="/ops/grievances" icon="gavel" />
        <StatTile label="Payments pending" value={d.pendingPayments} tone={d.pendingPayments ? 'info' : 'neutral'} href="/ops/payments" icon="bank" />
        <StatTile label="Open fraud alerts" value={d.openFraud} tone={d.openFraud ? 'warning' : 'neutral'} href="/ops/fraud" icon="shield-check" />
        <StatTile label="Claimed, open claims" value={<Amount paise={x.openClaimedPaise} />} icon="rupee" />
        <StatTile label="Median registered to paid" value={formatHours(h.medianRegToPaidH)} href="/ops/analytics" icon="clock"
          hint={h.paidCount ? `Last 90 days · ${h.paidCount} paid` : 'No claims paid in the last 90 days'} />
        <StatTile label="Rejection rate" value={percentText(rejectionRate)} href="/ops/analytics" icon="x-circle"
          hint={h.decisions ? `Last 90 days · ${h.rejected} of ${h.decisions} decisions` : 'No decisions in the last 90 days'} />
        <StatTile label="Straight-through rate" value={percentText(stpRate)} href="/ops/analytics" icon="zap"
          hint={h.approvals ? `Last 90 days · ${h.straightThrough} of ${h.approvals} approvals` : 'No approvals in the last 90 days'} />
      </div>

      <div className="ops-split ops-split--wide-side">
        <div className="pg-stack pg-stack--loose">
          <div className="ops-charts">
            <Card><CardBody>
              {statusData.length ? (
                <BarChart title="Where claims sit" description="Claims by status" data={statusData} categoryLabel="Status" valueLabel="Claims" />
              ) : <EmptyState title="No claims" compact icon="file-text" />}
            </CardBody></Card>
            <Card><CardBody>
              {laneData.length ? (
                <BarChart title="Lanes in play" description="Active claims by processing lane" data={laneData} categoryLabel="Lane" valueLabel="Claims" />
              ) : <EmptyState title="No active lanes" compact icon="chart" />}
            </CardBody></Card>
          </div>

          <Card><CardBody>
            {slaRows.length ? (
              <HeatMap
                title="SLA pressure by stage"
                description="Open claims against their promise clock"
                rows={slaRows}
                columns={['On track', 'At risk (<12h)', 'Breached']}
                values={slaValues}
                rowHeader="Stage"
                unit="claims"
                legendLabel="Claims"
              />
            ) : <EmptyState title="No open claims to track" compact icon="clock" />}
          </CardBody></Card>

          <Card id="kill-switches">
            <CardHeader title="Kill switches" icon="power"
              subtitle={paused ? `${paused} paused. While paused, every case at that point goes to a person.` : 'All automatic decisions are running. Pause one and every case at that point goes to a person.'} />
            <CardBody>
              <ul className="pg-list pg-list--divided" role="list">
                {switches.map((k) => (
                  <li key={`${k.decisionPoint}:${k.scope}`} className="pg-cluster pg-cluster--between">
                    <span className="pg-stack pg-stack--tight">
                      <strong>{k.label}{k.scope !== 'all' ? ` · ${k.scope}` : ''}</strong>
                      <span className="pg-small pg-muted">{k.active ? `Paused${k.changedAt ? ` ${formatRelative(k.changedAt, 'en', nowMs)}` : ''}. ${k.effect ?? ''}` : k.whenPaused}</span>
                    </span>
                    <span className="pg-cluster">
                      <StatusChip tone={k.active ? 'warning' : 'good'} size="sm">{k.active ? 'Paused' : 'Running'}</StatusChip>
                      <KillSwitchConfirm
                        triggerLabel={k.active ? 'Resume' : 'Pause'}
                        triggerVariant={k.active ? 'secondary' : 'danger'}
                        title={`${k.active ? 'Resume' : 'Pause'}: ${k.label}`}
                        description={<p>{k.active ? 'Automatic decisions at this point start again.' : (k.effect ?? 'Automatic decisions at this point stop until resumed.')}</p>}
                        confirmPhrase={killSwitchPhrase(!k.active)}
                        confirmLabel={k.active ? 'Resume' : 'Pause'}
                        action={setKillSwitchFromOpsAction}
                        hiddenFields={{ decisionPoint: k.decisionPoint, scope: k.scope, active: String(!k.active) }}
                      />
                    </span>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Team workload" icon="users" subtitle="Open and in-progress tasks by queue and assignee" />
            <CardBody>
              <DataTable caption="Team workload" captionHidden rowKey={(w, i) => `${w.queueRole ?? 'none'}-${w.assignee ?? 'pool'}-${i}`} rows={d.workload}
                empty={<EmptyState title="No open tasks" compact icon="check-circle" />} columns={workloadCols} />
            </CardBody>
          </Card>
        </div>

        <div className="ops-side">
          <Card>
            <CardHeader title="Throughput" icon="trend-up" subtitle="Last 8 weeks, oldest first" />
            <CardBody>
              <MixRows label="Weekly throughput" items={[
                { label: <span><span className="pg-small pg-muted">Registered</span><br /><strong>{registered}</strong></span>, figure: <Sparkline data={x.intakeWeekly} label={`Claims registered per week, last 8 weeks, ${registered} in total`} width={160} height={36} /> },
                { label: <span><span className="pg-small pg-muted">Closed</span><br /><strong>{closed}</strong></span>, figure: <Sparkline data={x.closedWeekly} label={`Claims closed per week, last 8 weeks, ${closed} in total`} width={160} height={36} /> },
              ]} />
            </CardBody>
          </Card>
          <Card><CardBody>
            {lineSegments.length
              ? <Donut title="Open claims by line" segments={lineSegments} centerLabel="Open claims" />
              : <EmptyState title="No open claims" compact icon="chart" />}
          </CardBody></Card>
          <Card>
            <CardHeader title="Most overdue claims" icon="alert" subtitle="Promise clock already past" />
            <CardBody>
              {x.mostOverdue.length ? (
                <ul className="pg-list pg-list--divided" role="list">
                  {x.mostOverdue.map((c) => (
                    <li key={c.claimNo} className="pg-stack pg-stack--tight">
                      <div className="pg-cluster pg-cluster--between">
                        <Link href={`/ops/claims/${c.claimNo}`} className="pg-num">{c.claimNo}</Link>
                        <ClaimStatusChip status={c.status} audience="staff" size="sm" />
                      </div>
                      <span className="pg-small pg-muted">{c.holder} · due {formatRelative(c.slaDueAt, 'en', nowMs)}</span>
                    </li>
                  ))}
                </ul>
              ) : <EmptyState title="Nothing overdue" body="Every running promise clock is still within its deadline." compact icon="check-circle" />}
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
