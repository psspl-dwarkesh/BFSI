// O12 · Manager dashboards — the bottleneck view (claims by status), an SLA heat map by stage, and team workload.
import type { Metadata } from 'next';
import { CLAIM_STATUS_LABELS } from '@/server/core/types';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { opsDashboards } from '@/server/read/ops';
import { BarChart, Card, CardBody, CardHeader, DataTable, EmptyState, HeatMap, PageHeader, StatTile, type DataTableColumn } from '@/ui';
import { LANE_LABELS, titleCase } from '../labels';

export const metadata: Metadata = { title: 'Manager dashboards' };
export const dynamic = 'force-dynamic';

export default async function OpsDashboardsPage() {
  const actor = await requirePageRole('ops', 'claims_manager');
  const d = await read((db, at) => opsDashboards(db, at));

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
      <div className="pg-grid">
        <StatTile label="Open claims" value={d.openClaims} href="/ops/claims" icon="file-text" />
        <StatTile label="Breaching now" value={d.breaching} tone={d.breaching ? 'critical' : 'good'} icon="alert" />
        <StatTile label="Open grievances" value={d.openGrievances} tone={d.openGrievances ? 'warning' : 'neutral'} href="/ops/grievances" icon="gavel" />
        <StatTile label="Payments pending" value={d.pendingPayments} tone={d.pendingPayments ? 'info' : 'neutral'} href="/ops/payments" icon="bank" />
        <StatTile label="Open fraud alerts" value={d.openFraud} tone={d.openFraud ? 'warning' : 'neutral'} href="/ops/fraud" icon="shield-check" />
      </div>

      <div className="pg-grid pg-grid--wide">
        <Card><CardBody>
          {statusData.length ? (
            <BarChart title="Where claims sit" description="Open and recent claims by status" data={statusData} categoryLabel="Status" valueLabel="Claims" />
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

      <Card>
        <CardHeader title="Team workload" icon="users" subtitle="Open and in-progress tasks by queue and assignee" />
        <CardBody>
          <DataTable caption="Team workload" captionHidden rowKey={(w, i) => `${w.queueRole ?? 'none'}-${w.assignee ?? 'pool'}-${i}`} rows={d.workload}
            empty={<EmptyState title="No open tasks" compact icon="check-circle" />} columns={workloadCols} />
        </CardBody>
      </Card>
      <p className="pg-sample">Synthetic demo data · counts are derived from the invented demo dataset.</p>
    </div>
  );
}
