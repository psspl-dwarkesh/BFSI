// O6 · Fraud alerts — the SIU queue: score, band, top reasons and status, each linked to its claim.
import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate } from '@/i18n';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { opsFraudAlerts } from '@/server/read/ops';
import { opsFraudMix } from '@/server/read/ops-overview';
import { BarChart, Badge, Card, CardBody, DataTable, Donut, EmptyState, PageHeader, StatTile, StatusChip, type DataTableColumn } from '@/ui';
import { FRAUD_STATUS_LABELS, titleCase } from '../labels';
import { FraudDispositionForm } from './FraudDispositionForm';

export const metadata: Metadata = { title: 'Fraud alerts' };
export const dynamic = 'force-dynamic';

const BAND_TONE = { high: 'critical', medium: 'warning', low: 'neutral' } as const;

export default async function OpsFraudPage() {
  const actor = await requirePageRole('ops', 'fraud_investigator', 'claims_manager');
  const { rows, mix } = await read(async (db, at) => {
    const [rows, mix] = await Promise.all([opsFraudAlerts(db, actor, at), opsFraudMix(db, actor, at)]);
    return { rows, mix };
  });
  const BAND_ORDER = ['high', 'medium', 'low'];
  const bandSegments = [...mix.byBand].sort((a, b) => BAND_ORDER.indexOf(a.band) - BAND_ORDER.indexOf(b.band)).map((b) => ({ label: titleCase(b.band), value: b.count }));
  const layerData = mix.byLayer.map((l) => ({ label: titleCase(l.layer), value: l.count }));
  const statusData = mix.byStatus.map((s) => ({ label: FRAUD_STATUS_LABELS[s.status] ?? titleCase(s.status), value: s.count }));
  const statusCount = (st: string) => mix.byStatus.find((s) => s.status === st)?.count ?? 0;
  const total = mix.byStatus.reduce((n, s) => n + s.count, 0);
  const open = rows.filter((r) => r.status === 'open').length;
  const high = rows.filter((r) => r.band === 'high').length;

  const columns: DataTableColumn<(typeof rows)[number]>[] = [
    { key: 'alertNo', header: 'Alert', rowHeader: true, render: (r) => <span className="pg-num">{r.alertNo}</span> },
    { key: 'claimNo', header: 'Claim', render: (r) => <Link href={`/ops/claims/${r.claimNo}`} className="pg-num">{r.claimNo}</Link> },
    { key: 'holder', header: 'Policyholder', hideBelow: 'md', render: (r) => r.holder },
    { key: 'score', header: 'Score', align: 'end', render: (r) => <StatusChip tone={BAND_TONE[r.band]} size="sm">{r.score} · {titleCase(r.band)}</StatusChip> },
    { key: 'layers', header: 'Layers', hideBelow: 'md', render: (r) => <span className="pg-small pg-muted">{r.layers.join(', ')}</span> },
    { key: 'reasons', header: 'Top reasons', hideBelow: 'sm', render: (r) => <span className="pg-small">{r.reasons?.map((x) => x.note ?? x.code).filter(Boolean).slice(0, 2).join('; ') || '—'}</span> },
    { key: 'status', header: 'Status', render: (r) => <Badge tone="outline">{FRAUD_STATUS_LABELS[r.status] ?? r.status}</Badge> },
    { key: 'raised', header: 'Raised', align: 'end', hideBelow: 'sm', render: (r) => formatDate(r.raisedAt) },
    { key: 'action', header: 'Action', render: (r) => (r.status === 'open' ? <FraudDispositionForm alertNo={r.alertNo} /> : <span className="pg-muted pg-small">{r.disposition ? titleCase(r.disposition) : '—'}</span>) },
  ];

  return (
    <div className="pg">
      <PageHeader title="Fraud alerts" subtitle="Model-raised alerts for claims in your scope. Highest score and open alerts first." />
      <div className="ops-kpis">
        <StatTile label="Open alerts" value={open} tone={open ? 'warning' : 'neutral'} icon="shield-check" />
        <StatTile label="High band" value={high} tone={high ? 'critical' : 'neutral'} icon="alert" />
        <StatTile label="Average open score" value={mix.avgOpenScore != null ? Math.round(mix.avgOpenScore) : '0'} icon="activity" />
        <StatTile label="Cases opened" value={statusCount('case_opened')} icon="briefcase" />
        <StatTile label="Dismissed" value={statusCount('dismissed')} icon="x-circle" />
        <StatTile label="Total in scope" value={total} icon="list" />
      </div>
      <div className="ops-split">
      <Card><CardBody>
        <DataTable
          caption="Fraud alert queue"
          captionHidden
          rowKey={(r) => r.alertNo}
          rows={rows}
          empty={<EmptyState title="No fraud alerts in your scope" icon="shield-check" compact />}
          columns={columns}
        />
      </CardBody></Card>
        <div className="ops-side">
          <Card><CardBody>
            {bandSegments.length
              ? <Donut title="Alerts by band" segments={bandSegments} centerLabel="Alerts" />
              : <EmptyState title="No alerts" compact icon="shield-check" />}
          </CardBody></Card>
          <Card><CardBody>
            {layerData.length
              ? <BarChart title="Alerts by detection layer" data={layerData} categoryLabel="Layer" valueLabel="Alerts" />
              : <EmptyState title="No layers fired" compact icon="layers" />}
          </CardBody></Card>
          <Card><CardBody>
            {statusData.length
              ? <BarChart title="Alerts by outcome" data={statusData} categoryLabel="Status" valueLabel="Alerts" />
              : <EmptyState title="No alerts" compact icon="list" />}
          </CardBody></Card>
        </div>
      </div>
    </div>
  );
}
