import { now as clockNow } from '@/server/clock';
// O11 · Grievance desk — the complaints queue with its 14-day clock, escalation level and category.
import type { Metadata } from 'next';
import { formatDate, formatRelative } from '@/i18n';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { opsGrievances } from '@/server/read/ops';
import { Badge, Card, CardBody, DataTable, EmptyState, PageHeader, StatTile, StatusChip, type DataTableColumn } from '@/ui';
import { GRIEVANCE_CATEGORY_LABELS, GRIEVANCE_LEVEL_LABELS, GRIEVANCE_STATUS_LABELS } from '../labels';
import { GrievanceForm } from './GrievanceForm';

export const metadata: Metadata = { title: 'Grievance desk' };
export const dynamic = 'force-dynamic';

const STATUS_TONE: Record<string, 'good' | 'warning' | 'critical' | 'info' | 'neutral'> = {
  open: 'warning', acknowledged: 'info', investigating: 'info', awaiting_customer: 'warning', resolved: 'good', closed: 'neutral', escalated: 'critical',
};
const LEVEL_TONE: Record<string, 'neutral' | 'warning' | 'critical'> = { gro: 'neutral', bima_bharosa: 'warning', ombudsman: 'critical' };

export default async function OpsGrievancesPage() {
  const actor = await requirePageRole('ops', 'grievance_officer', 'claims_manager');
  const rows = await read((db) => opsGrievances(db));
  const canAct = actor.roles.includes('grievance_officer');
  const now = (await clockNow()).getTime();
  const openRows = rows.filter((g) => !['resolved', 'closed'].includes(g.status));
  const overdue = openRows.filter((g) => g.dueAt && Date.parse(g.dueAt) < now).length;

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
      <div className="pg-grid">
        <StatTile label="Open complaints" value={openRows.length} tone={openRows.length ? 'warning' : 'neutral'} icon="gavel" />
        <StatTile label="Overdue" value={overdue} tone={overdue ? 'critical' : 'neutral'} icon="alert" />
        <StatTile label="Total" value={rows.length} icon="list" />
      </div>
      <Card><CardBody>
        <DataTable caption="Grievance queue" captionHidden rowKey={(g) => g.complaintNo} rows={rows}
          empty={<EmptyState title="No complaints" icon="gavel" compact />} columns={columns} />
      </CardBody></Card>
      <p className="pg-sample">Synthetic demo data · complaints and customers are invented for the demo.</p>
    </div>
  );
}
