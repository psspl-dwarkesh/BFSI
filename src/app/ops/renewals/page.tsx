// O10 · Renewal campaigns — the renewal funnel by lifecycle stage, the propensity-band mix, and the open book.
import type { Metadata } from 'next';
import { formatDate } from '@/i18n';
import { RENEWAL_STATUS_LABELS, type RenewalStatus } from '@/server/core/types';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { opsRenewals } from '@/server/read/ops';
import { Card, CardBody, DataTable, Donut, EmptyState, FunnelChart, PageHeader, RenewalStatusChip, type DataTableColumn } from '@/ui';
import { titleCase } from '../labels';

export const metadata: Metadata = { title: 'Renewal campaigns' };
export const dynamic = 'force-dynamic';

const FUNNEL_ORDER: RenewalStatus[] = ['upcoming', 'notified', 'quote_viewed', 'in_progress', 'payment_pending', 'paid', 'issued'];
const BAND_LABELS: Record<string, string> = { likely: 'Likely', uncertain: 'Uncertain', at_risk: 'At risk', very_high_risk: 'Very high risk', unscored: 'Unscored' };

export default async function OpsRenewalsPage() {
  const actor = await requirePageRole('ops', 'renewal_ops', 'claims_manager');
  const { byStatus, byBand, rows } = await read((db) => opsRenewals(db));
  const countFor = (s: RenewalStatus) => byStatus.find((x) => x.status === s)?.count ?? 0;
  const stages = FUNNEL_ORDER.map((s) => ({ label: RENEWAL_STATUS_LABELS[s], value: countFor(s) })).filter((s) => s.value > 0);
  const bandSegments = byBand.filter((b) => b.count > 0).map((b) => ({ label: BAND_LABELS[b.band] ?? titleCase(b.band), value: b.count }));

  const columns: DataTableColumn<(typeof rows)[number]>[] = [
    { key: 'renewalNo', header: 'Renewal', rowHeader: true, render: (r) => <span className="pg-num">{r.renewalNo}</span> },
    { key: 'partyName', header: 'Customer', render: (r) => r.partyName },
    { key: 'policyNo', header: 'Policy', hideBelow: 'md', render: (r) => <span className="pg-num">{r.policyNo}</span> },
    { key: 'line', header: 'Line', render: (r) => (r.line === 'health' ? 'Health' : 'Motor') },
    { key: 'status', header: 'Status', render: (r) => <RenewalStatusChip status={r.status} audience="staff" size="sm" /> },
    { key: 'band', header: 'Band', hideBelow: 'md', render: (r) => (r.band ? BAND_LABELS[r.band] ?? titleCase(r.band) : '—') },
    { key: 'propensity', header: 'Propensity', align: 'end', hideBelow: 'sm', render: (r) => (r.propensity != null ? `${Math.round(r.propensity * 100)}%` : '—') },
    { key: 'due', header: 'Due', align: 'end', render: (r) => formatDate(r.dueDate) },
  ];

  return (
    <div className="pg">
      <PageHeader title="Renewal campaigns" subtitle="Where the book sits in the renewal journey, the propensity mix, and every open renewal." />
      <div className="pg-grid pg-grid--wide">
        <Card><CardBody>
          {stages.length ? (
            <FunnelChart title="Renewal funnel" description="Open renewals by lifecycle stage" stages={stages} labels={{ stage: 'Stage', value: 'Renewals' }} />
          ) : <EmptyState title="No renewals in flight" compact icon="trend-up" />}
        </CardBody></Card>
        <Card><CardBody>
          {bandSegments.length ? (
            <Donut title="Propensity bands" segments={bandSegments} centerLabel="Renewals" />
          ) : <EmptyState title="No scored renewals" compact icon="chart" />}
        </CardBody></Card>
      </div>
      <Card><CardBody>
        <DataTable caption="Open renewals" captionHidden rowKey={(r) => r.renewalNo} rows={rows}
          empty={<EmptyState title="No open renewals" icon="refresh" compact />} columns={columns} />
      </CardBody></Card>
      <p className="pg-sample">Synthetic demo data · renewals, scores and customers are invented for the demo.</p>
    </div>
  );
}
