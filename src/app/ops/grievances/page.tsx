import { now as clockNow } from '@/server/clock';
// O11 · Grievance desk — the complaints queue with its 14-day clock, escalation level and category.
import type { Metadata } from 'next';
import { formatDate, formatRelative } from '@/i18n';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { opsGrievances } from '@/server/read/ops';
import { opsGrievanceMix } from '@/server/read/ops-overview';
import { BarChart, Badge, Card, CardBody, CardHeader, DataTable, Donut, EmptyState, Meter, PageHeader, StatTile, StatusChip, type DataTableColumn } from '@/ui';
import { GRIEVANCE_CATEGORY_LABELS, GRIEVANCE_LEVEL_LABELS, GRIEVANCE_STATUS_LABELS } from '../labels';
import { share } from '../parts';
import { GrievanceForm } from './GrievanceForm';

export const metadata: Metadata = { title: 'Grievance desk' };
export const dynamic = 'force-dynamic';

const STATUS_TONE: Record<string, 'good' | 'warning' | 'critical' | 'info' | 'neutral'> = {
  open: 'warning', acknowledged: 'info', investigating: 'info', awaiting_customer: 'warning', resolved: 'good', closed: 'neutral', escalated: 'critical',
};
const LEVEL_TONE: Record<string, 'neutral' | 'warning' | 'critical'> = { gro: 'neutral', bima_bharosa: 'warning', ombudsman: 'critical' };

export default async function OpsGrievancesPage() {
  const actor = await requirePageRole('ops', 'grievance_officer', 'claims_manager');
  const { rows, mix } = await read(async (db, at) => {
    const [rows, mix] = await Promise.all([opsGrievances(db), opsGrievanceMix(db, at)]);
    return { rows, mix };
  });
  const canAct = actor.roles.includes('grievance_officer');
  const now = (await clockNow()).getTime();
  const openRows = rows.filter((g) => !['resolved', 'closed'].includes(g.status));
  const overdue = openRows.filter((g) => g.dueAt && Date.parse(g.dueAt) < now).length;

  const categoryData = mix.openByCategory.map((c) => ({ label: GRIEVANCE_CATEGORY_LABELS[c.category] ?? c.category, value: c.count }));
  const levelSegments = mix.openByLevel.map((l) => ({ label: GRIEVANCE_LEVEL_LABELS[l.level] ?? l.level, value: l.count }));
  const statusData = mix.byStatus.map((s) => ({ label: GRIEVANCE_STATUS_LABELS[s.status] ?? s.status, value: s.count }));
  const onTimePct = mix.resolvedCount ? Math.round((mix.resolvedOnTime / mix.resolvedCount) * 100) : null;

  const columns: DataTableColumn<(typeof rows)[number]>[] = [
    { key: 'complaintNo', header: 'Complaint', rowHeader: true, render: (g) => <span className="pg-num">{g.complaintNo}</span> },
    { key: 'partyName', header: 'Customer', render: (g) => g.partyName },
    { key: 'category', header: 'Category', hideBelow: 'md', render: (g) => GRIEVANCE_CATEGORY_LABELS[g.category] ?? g.category },
    { key: 'level', header: 'Level', render: (g) => <StatusChip tone={LEVEL_TONE[g.level] ?? 'neutral'} size="sm">{GRIEVANCE_LEVEL_LABELS[g.level] ?? g.level}</StatusChip> },
    { key: 'status', header: 'Status', render: (g) => <Badge tone="outline">{GRIEVANCE_STATUS_LABELS[g.status] ?? g.status}</Badge> },
    {
      key: 'due', header: 'Response due', align: 'end', hideBelow: 'sm',
      render: (g) => {
        if (g.resolvedAt) return <span className="pg-small pg-muted">Resolved {formatDate(g.resolvedAt)}</span>;
        if (!g.dueAt) return <span className="pg-muted">—</span>;
        const late = Date.parse(g.dueAt) < now;
        return <StatusChip tone={late ? 'critical' : 'info'} size="sm" icon="clock">{late ? 'Overdue' : formatRelative(g.dueAt, 'en', now)}</StatusChip>;
      },
    },
    ...(canAct ? [{
      key: 'action', header: 'Action',
      render: (g) => (['resolved', 'closed'].includes(g.status) ? <span className="pg-muted pg-small">—</span> : <GrievanceForm complaintNo={g.complaintNo} />),
    } satisfies DataTableColumn<(typeof rows)[number]>] : []),
  ];

  return (
    <div className="pg">
      <PageHeader title="Grievance desk" subtitle="Complaints with the 14-day response promise and the GRO → Bima Bharosa → Ombudsman ladder." />
      <div className="ops-kpis">
        <StatTile label="Open complaints" value={openRows.length} tone={openRows.length ? 'warning' : 'neutral'} icon="gavel" />
        <StatTile label="Overdue" value={overdue} tone={overdue ? 'critical' : 'neutral'} icon="alert" />
        <StatTile label="Due within 3 days" value={mix.dueSoon} tone={mix.dueSoon ? 'warning' : 'neutral'} icon="clock" />
        <StatTile label="Average age, open" value={mix.avgOpenDays != null ? `${mix.avgOpenDays.toFixed(1)} days` : 'None open'} icon="calendar" />
        <StatTile label="Resolved" value={mix.resolvedCount} tone="good" icon="check-circle" />
        <StatTile label="Total" value={mix.byStatus.reduce((n, s) => n + s.count, 0)} icon="list" />
      </div>
      <div className="ops-split">
      <Card><CardBody>
        <DataTable caption="Grievance queue" captionHidden rowKey={(g) => g.complaintNo} rows={rows}
          empty={<EmptyState title="No complaints" icon="gavel" compact />} columns={columns} />
      </CardBody></Card>
        <div className="ops-side">
          <Card><CardBody>
            {categoryData.length
              ? <BarChart title="Open complaints by category" data={categoryData} categoryLabel="Category" valueLabel="Complaints" />
              : <EmptyState title="No open complaints" compact icon="gavel" />}
          </CardBody></Card>
          <Card><CardBody>
            {levelSegments.length
              ? <Donut title="Open complaints by level" segments={levelSegments} centerLabel="Open" />
              : <EmptyState title="No open complaints" compact icon="chart" />}
          </CardBody></Card>
          <Card>
            <CardHeader title="Resolution record" icon="check-circle" />
            <CardBody>
              {onTimePct != null ? (
                <Meter label="Resolved within the promise" value={onTimePct} tone={onTimePct >= 90 ? 'good' : onTimePct >= 70 ? 'warning' : 'critical'}
                  hint={`${mix.resolvedOnTime} of ${mix.resolvedCount} resolved complaints (${share(mix.resolvedOnTime, mix.resolvedCount)})`}
                  bands={[{ upTo: 69, label: 'Low' }, { upTo: 89, label: 'Fair' }, { upTo: 100, label: 'Good' }]} />
              ) : <EmptyState title="Nothing resolved yet" body="The on-time rate appears once a complaint is resolved." compact icon="check-circle" />}
            </CardBody>
          </Card>
          <Card><CardBody>
            {statusData.length
              ? <BarChart title="All complaints by status" data={statusData} categoryLabel="Status" valueLabel="Complaints" />
              : <EmptyState title="No complaints" compact icon="list" />}
          </CardBody></Card>
        </div>
      </div>
    </div>
  );
}
