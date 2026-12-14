// Regulatory report: the 12-month figures an insurer reports to IRDAI, counted live from decisions and
// grievances. Read only, for managers and compliance. Print to file as a PDF. No targets are stored here; every
// number is a count from records, so the page never invents a figure.
import type { Metadata } from 'next';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { regulatoryReport } from '@/server/read/regulatory';
import { Badge, Card, CardBody, CardHeader, CsvExportButton, DataTable, EmptyState, PageHeader, PrintButton, StatTile, type DataTableColumn } from '@/ui';
import { GRIEVANCE_CATEGORY_LABELS, GRIEVANCE_LEVEL_LABELS, titleCase } from '../labels';

export const metadata: Metadata = { title: 'Regulatory report' };
export const dynamic = 'force-dynamic';

const pctText = (v: number | null) => (v == null ? '—' : `${v}%`);
const daysText = (hours: number | null) => (hours == null ? '—' : `${Math.round((hours / 24) * 10) / 10} days`);
/** A rate's tone from its value: 90% and over is good, under 70% is a failure, in between needs attention. */
type Tone = 'good' | 'warning' | 'critical' | 'neutral';
const rateTone = (v: number | null): Tone => (v == null ? 'neutral' : v >= 90 ? 'good' : v >= 70 ? 'warning' : 'critical');
const countTone = (n: number): Tone => (n > 0 ? 'warning' : 'neutral');

export default async function OpsReportsPage() {
  await requirePageRole('ops', 'claims_manager', 'grievance_officer', 'finance_officer');
  const report = await read((db, at) => regulatoryReport(db, at));
  const { settlement, grievance } = report;

  const lineColumns: DataTableColumn<(typeof report.byLine)[number]>[] = [
    { key: 'line', header: 'Line', rowHeader: true, render: (r) => (r.line ? titleCase(r.line) : 'All lines') },
    { key: 'decisions', header: 'Decided', align: 'end', render: (r) => <span className="pg-num">{r.decisions}</span> },
    { key: 'approvals', header: 'Settled', align: 'end', render: (r) => <span className="pg-num">{r.approvals}</span> },
    { key: 'rejected', header: 'Repudiated', align: 'end', render: (r) => <span className="pg-num">{r.rejected}</span> },
    { key: 'stp', header: 'Auto-settled', align: 'end', hideBelow: 'sm', render: (r) => <span className="pg-num">{r.straightThrough}</span> },
    { key: 'ratio', header: 'Settlement ratio', align: 'end', render: (r) => <strong className="pg-num">{pctText(r.settlementPct)}</strong> },
  ];

  const catColumns: DataTableColumn<(typeof grievance.byCategory)[number]>[] = [
    { key: 'category', header: 'Category', rowHeader: true, render: (r) => GRIEVANCE_CATEGORY_LABELS[r.category] ?? titleCase(r.category) },
    { key: 'count', header: 'Open', align: 'end', render: (r) => <span className="pg-num">{r.count}</span> },
  ];

  return (
    <div className="pg">
      <PageHeader title="Regulatory report" subtitle="Claim settlement and grievance figures for the last 12 months, counted live from records. Print to file as a PDF."
        actions={<><CsvExportButton filename="regulatory-report" headers={['Line', 'Decided', 'Settled', 'Repudiated', 'Auto-settled', 'Settlement ratio %']}
          rows={report.byLine.map((r) => [r.line ? titleCase(r.line) : 'All lines', r.decisions, r.approvals, r.rejected, r.straightThrough, r.settlementPct ?? ''])} />
        <PrintButton label="Print or save as PDF" size="sm" /></>} />

      <Card>
        <CardHeader title="Claim settlement" icon="scale" subtitle="Claims with a final decision in the last 12 months" />
        <CardBody>
          <div className="ops-kpis">
            <StatTile label="Settlement ratio" value={pctText(settlement.ratioPct)} tone={rateTone(settlement.ratioPct)} icon="check-circle" />
            <StatTile label="Claims decided" value={settlement.decidedClaims} icon="gavel" />
            <StatTile label="Settled" value={settlement.settledClaims} icon="check-circle" />
            <StatTile label="Repudiated" value={settlement.repudiatedClaims} tone={countTone(settlement.repudiatedClaims)} icon="x-circle" />
            <StatTile label="Median settlement time" value={daysText(settlement.medianSettlementH)} icon="clock" />
            <StatTile label="Claims paid" value={settlement.paidCount} icon="bank" />
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Settlement by line of business" icon="layers" />
        <CardBody>
          <DataTable caption="Claim settlement by line" captionHidden rowKey={(r) => r.line ?? 'all'} rows={report.byLine}
            empty={<EmptyState title="No decisions in the last 12 months" icon="gavel" compact />} columns={lineColumns} />
        </CardBody>
      </Card>

      <div className="ops-split">
        <Card>
          <CardHeader title="Grievance disposal" icon="gavel" subtitle="Complaints resolved within the regulatory timeline" />
          <CardBody className="pg-stack">
            <div className="ops-kpis">
              <StatTile label="Resolved in time" value={pctText(grievance.disposalPct)} tone={rateTone(grievance.disposalPct)} icon="check-circle" />
              <StatTile label="Resolved" value={grievance.resolved} icon="check-circle" />
              <StatTile label="Open" value={grievance.open} tone={countTone(grievance.open)} icon="inbox" />
              <StatTile label="Due within 3 days" value={grievance.dueSoon} tone={countTone(grievance.dueSoon)} icon="clock" />
            </div>
            {grievance.byLevel.length ? (
              <p className="pg-cluster">
                {grievance.byLevel.map((l) => (
                  <Badge key={l.level} tone="outline">{GRIEVANCE_LEVEL_LABELS[l.level] ?? titleCase(l.level)}: {l.count}</Badge>
                ))}
              </p>
            ) : null}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Open complaints by category" icon="list" />
          <CardBody>
            <DataTable caption="Open complaints by category" captionHidden rowKey={(r) => r.category} rows={grievance.byCategory}
              empty={<EmptyState title="No open complaints" icon="check-circle" compact />} columns={catColumns} />
          </CardBody>
        </Card>
      </div>

      <p className="pg-small pg-muted">Figures cover the last 12 months and are counted from decisions and grievances when the page loads. The settlement ratio is settled claims divided by claims with a final decision.</p>
    </div>
  );
}
