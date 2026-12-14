// O10 · Renewal campaigns — the renewal funnel by lifecycle stage, the propensity-band mix, and the open book, plus
// renewal analytics: conversion and premium retained by product, region, channel, payment method and agent. Each row
// opens the customer in Customer 360; renewal operations can prepare a fresh quote from here.
import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate } from '@/i18n';
import { RENEWAL_STATUS_LABELS, type RenewalStatus } from '@/server/core/types';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { opsRenewals } from '@/server/read/ops';
import { opsRenewalMix } from '@/server/read/ops-overview';
import { renewalAnalytics, type RenewalBreakdownRow, type RenewalDimension } from '@/server/read/renewal-analytics';
import { PERIODS, PERIOD_LABELS, analyticsHref, conversionRate, csvPercent, parsePeriod, percentText, rate, rupees } from '@/server/read/analytics-math';
import { Amount, BarChart, Card, CardBody, CardHeader, CsvExportButton, DataTable, Donut, EmptyState, FunnelChart, PageHeader, RenewalStatusChip, StatTile, type DataTableColumn } from '@/ui';
import { titleCase } from '../labels';
import { RefreshQuoteForm } from './RefreshQuoteForm';
import { LINE_LABELS, share } from '../parts';
import { FilterGroup } from '../analytics/FilterBar';
import '../analytics/analytics.css';

export const metadata: Metadata = { title: 'Renewal campaigns' };
export const dynamic = 'force-dynamic';

const FUNNEL_ORDER: RenewalStatus[] = ['upcoming', 'notified', 'quote_viewed', 'in_progress', 'payment_pending', 'paid', 'issued'];
const BAND_LABELS: Record<string, string> = { likely: 'Likely', uncertain: 'Uncertain', at_risk: 'At risk', very_high_risk: 'Very high risk', unscored: 'Unscored' };
const SEGMENT_LABELS: Record<string, string> = { high_value: 'High value', mass: 'Mass market' };
type ShownDimension = Exclude<RenewalDimension, 'group'>;
const DIMENSION_TITLES: Record<ShownDimension, { title: string; column: string }> = {
  product: { title: 'By product', column: 'Product' },
  region: { title: 'By region', column: 'Region' },
  channel: { title: 'By channel', column: 'Channel' },
  method: { title: 'By payment method', column: 'Payment method' },
  agent: { title: 'By agent', column: 'Agent' },
};
const DIMENSION_ORDER: ShownDimension[] = ['product', 'region', 'channel', 'method', 'agent'];
/** Statuses where a fresh quote can be prepared by staff (a referred renewal waits for the underwriter). */
const REQUOTABLE: RenewalStatus[] = ['upcoming', 'notified', 'quote_viewed', 'in_progress', 'payment_failed', 'grace', 'reinstatement_in_progress'];

function segmentLabel(segment: string | null): string {
  if (!segment) return 'Unsegmented';
  if (SEGMENT_LABELS[segment]) return SEGMENT_LABELS[segment];
  const s = segment.replace(/_/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export default async function OpsRenewalsPage({ searchParams }: { searchParams: Promise<{ period?: string | string[] }> }) {
  const actor = await requirePageRole('ops', 'renewal_ops', 'claims_manager');
  const canQuote = actor.roles.includes('renewal_ops');
  const period = parsePeriod((await searchParams).period, 365);
  const { byStatus, byBand, rows, mix, ra } = await read(async (db, at) => {
    const [r, mix, ra] = await Promise.all([opsRenewals(db), opsRenewalMix(db, at), renewalAnalytics(db, at, period)]);
    return { ...r, mix, ra };
  });
  const dueData = mix.dueBuckets.map((b) => ({ label: b.label, value: b.count }));
  const lineSegments = mix.byLine.map((l) => ({ label: LINE_LABELS[l.line] ?? l.line, value: l.count }));
  const overdue = mix.dueBuckets.find((b) => b.label === 'Overdue')?.count ?? 0;
  const dueThisWeek = mix.dueBuckets.find((b) => b.label === 'This week')?.count ?? 0;
  const closedOut = mix.paidCount + mix.lostCount;
  const countFor = (s: RenewalStatus) => byStatus.find((x) => x.status === s)?.count ?? 0;
  const stages = FUNNEL_ORDER.map((s) => ({ label: RENEWAL_STATUS_LABELS[s], value: countFor(s) })).filter((s) => s.value > 0);
  const bandSegments = byBand.filter((b) => b.count > 0).map((b) => ({ label: BAND_LABELS[b.band] ?? titleCase(b.band), value: b.count }));

  const columns: DataTableColumn<(typeof rows)[number]>[] = [
    { key: 'renewalNo', header: 'Renewal', rowHeader: true, render: (r) => <span className="pg-num">{r.renewalNo}</span> },
    { key: 'partyName', header: 'Customer', render: (r) => <Link href={`/ops/customers/${r.partyNo}`}>{r.partyName}</Link> },
    { key: 'policyNo', header: 'Policy', hideBelow: 'md', render: (r) => <span className="pg-num">{r.policyNo}</span> },
    { key: 'line', header: 'Line', render: (r) => (r.line === 'health' ? 'Health' : 'Motor') },
    { key: 'status', header: 'Status', render: (r) => <RenewalStatusChip status={r.status} audience="staff" size="sm" /> },
    { key: 'segment', header: 'Segment', hideBelow: 'md', render: (r) => segmentLabel(r.segment) },
    { key: 'band', header: 'Band', hideBelow: 'md', render: (r) => (r.band ? BAND_LABELS[r.band] ?? titleCase(r.band) : 'Unscored') },
    { key: 'propensity', header: 'Propensity', align: 'end', hideBelow: 'sm', render: (r) => (r.propensity != null ? `${Math.round(r.propensity * 100)}%` : 'Unscored') },
    { key: 'due', header: 'Due', align: 'end', render: (r) => formatDate(r.dueDate) },
    ...(canQuote ? [{
      key: 'action', header: 'Action',
      render: (r) => (REQUOTABLE.includes(r.status) ? <RefreshQuoteForm renewalNo={r.renewalNo} /> : <span className="pg-small pg-muted">{r.status === 'referred' ? 'With underwriting' : '—'}</span>),
    } satisfies DataTableColumn<(typeof rows)[number]>] : []),
  ];
  const openCsv = rows.map((r) => [
    r.renewalNo, r.partyName, r.policyNo, LINE_LABELS[r.line] ?? r.line, RENEWAL_STATUS_LABELS[r.status] ?? r.status, segmentLabel(r.segment),
    r.band ? BAND_LABELS[r.band] ?? r.band : 'Unscored', r.propensity != null ? Math.round(r.propensity * 100) : '', r.dueDate, r.owner ?? '',
  ]);

  // ---------------------------------------------------------------- analytics
  const t = ra.totals;
  const closedCount = t.issued + t.lost + t.lapsed;
  const breakdownCols = (dim: ShownDimension): DataTableColumn<RenewalBreakdownRow>[] => [
    { key: 'label', header: DIMENSION_TITLES[dim].column, rowHeader: true, render: (r) => r.label },
    { key: 'issued', header: 'Issued', align: 'end', render: (r) => <span className="pg-num">{r.issued}</span> },
    { key: 'lost', header: 'Lost', align: 'end', hideBelow: 'sm', render: (r) => <span className="pg-num">{r.lost}</span> },
    { key: 'lapsed', header: 'Lapsed', align: 'end', hideBelow: 'sm', render: (r) => <span className="pg-num">{r.lapsed}</span> },
    { key: 'conversion', header: 'Conversion', align: 'end', render: (r) => <span className="pg-num">{percentText(conversionRate(r))}</span> },
    { key: 'retained', header: 'Premium retained', align: 'end', hideBelow: 'md', render: (r) => <Amount paise={r.retainedPaise} /> },
    { key: 'retention', header: 'By premium', align: 'end', hideBelow: 'md', render: (r) => <span className="pg-num">{percentText(rate(r.retainedPaise, r.retainedPaise + r.lostPaise))}</span> },
  ];
  const breakdownCsv = DIMENSION_ORDER.flatMap((dim) => ra.byDimension[dim].map((r) => [
    DIMENSION_TITLES[dim].column, r.label, r.issued, r.lost, r.lapsed, csvPercent(conversionRate(r)),
    rupees(r.retainedPaise), rupees(r.lostPaise), rupees(r.renewedPaise), csvPercent(rate(r.retainedPaise, r.retainedPaise + r.lostPaise)),
  ]));

  return (
    <div className="pg">
      <PageHeader title="Renewal campaigns" subtitle="Where the book sits in the renewal journey, the propensity mix, every open renewal and how many renewals we keep." />
      <div className="ops-kpis">
        <StatTile label="Open renewals" value={mix.openCount} icon="refresh" />
        <StatTile label="Overdue" value={overdue} tone={overdue ? 'critical' : 'good'} icon="alert" />
        <StatTile label="Due this week" value={dueThisWeek} tone={dueThisWeek ? 'warning' : 'neutral'} icon="calendar" />
        <StatTile label="Paid or issued" value={mix.paidCount} tone="good" icon="check-circle" />
        <StatTile label="Lost or ported out" value={mix.lostCount} tone={mix.lostCount ? 'warning' : 'neutral'} icon="trend-down"
          hint={closedOut ? `${share(mix.paidCount, closedOut)} of closed renewals were kept` : undefined} />
      </div>
      <div className="ops-split">
        <Card>
          <CardHeader title="Open renewals" icon="refresh" level={2} subtitle="The next 100 by due date."
            actions={<CsvExportButton filename="open-renewals" disabled={rows.length === 0}
              headers={['Renewal', 'Customer', 'Policy', 'Line', 'Status', 'Segment', 'Band', 'Propensity (%)', 'Due', 'Owner']} rows={openCsv} />} />
          <CardBody>
            <DataTable caption="Open renewals" captionHidden rowKey={(r) => r.renewalNo} rows={rows}
              empty={<EmptyState title="No open renewals" icon="refresh" compact />} columns={columns} />
          </CardBody>
        </Card>
        <div className="ops-side">
          <Card><CardBody>
            {stages.length ? (
              <FunnelChart title="Renewal funnel" description="Open renewals by lifecycle stage" stages={stages} labels={{ stage: 'Stage', value: 'Renewals' }} />
            ) : <EmptyState title="No renewals in flight" compact icon="trend-up" />}
          </CardBody></Card>
          <Card><CardBody>
            {dueData.some((d) => d.value > 0)
              ? <BarChart title="When renewals fall due" description="Open renewals by due date" data={dueData} categoryLabel="Due" valueLabel="Renewals" />
              : <EmptyState title="Nothing falling due" compact icon="calendar" />}
          </CardBody></Card>
          <Card><CardBody>
            {bandSegments.length ? (
              <Donut title="Propensity bands" segments={bandSegments} centerLabel="Renewals" />
            ) : <EmptyState title="No scored renewals" compact icon="chart" />}
          </CardBody></Card>
          <Card><CardBody>
            {lineSegments.length
              ? <Donut title="Open renewals by line" segments={lineSegments} centerLabel="Open" />
              : <EmptyState title="No open renewals" compact icon="chart" />}
          </CardBody></Card>
        </div>
      </div>

      <section className="an-section" aria-labelledby="ren-analytics">
        <div className="an-section__head">
          <h2 id="ren-analytics" className="an-section__title">Renewal conversion</h2>
          <CsvExportButton filename={`renewal-conversion-${period}d`} disabled={closedCount === 0}
            headers={['Breakdown', 'Group', 'Issued', 'Lost', 'Lapsed', 'Conversion (%)', 'Premium retained (INR)', 'Premium lost (INR)', 'Renewed premium (INR)', 'Retention by premium (%)']}
            rows={breakdownCsv}>Export conversion</CsvExportButton>
        </div>
        <p className="ops-note">Renewals that closed in the period. Conversion is issued over issued, lost and lapsed. Lost includes ported out.</p>
        <div className="an-filters">
          <FilterGroup label="Period" current={String(period)}
            options={PERIODS.map((p) => ({ key: String(p), label: PERIOD_LABELS[p], href: analyticsHref('/ops/renewals', { period: p }, { period: 365 }) }))} />
        </div>
        <div className="ops-kpis">
          <StatTile label="Conversion" value={percentText(t.conversion)} icon="trend-up" tone={t.conversion !== null && t.conversion < 0.5 ? 'warning' : 'neutral'}
            hint={closedCount ? `${t.issued} issued of ${closedCount} closed` : 'No renewals closed in this period'} />
          <StatTile label="Premium retained" value={<Amount paise={t.retainedPaise} />} icon="rupee"
            hint={t.premiumRetention !== null ? `${percentText(t.premiumRetention)} of expiring premium` : 'No renewals closed in this period'} />
          <StatTile label="Premium lost" value={<Amount paise={t.lostPaise} />} icon="trend-down" tone={t.lostPaise > 0 ? 'warning' : 'neutral'}
            hint={`${t.lost} lost, ${t.lapsed} lapsed`} />
          <StatTile label="Renewed premium" value={<Amount paise={t.renewedPaise} />} icon="refresh" hint="Premium on the issued renewals" />
        </div>
        {closedCount ? (
          <div className="an-pair">
            {DIMENSION_ORDER.map((dim) => (
              <Card key={dim}>
                <CardHeader title={DIMENSION_TITLES[dim].title} level={3} />
                <CardBody>
                  <DataTable caption={`Renewal conversion ${DIMENSION_TITLES[dim].title.toLowerCase()}`} captionHidden dense rowKey={(r) => `${dim}-${r.key}`}
                    rows={ra.byDimension[dim]} empty={<EmptyState title="No renewals closed" compact icon="refresh" />} columns={breakdownCols(dim)} />
                </CardBody>
              </Card>
            ))}
          </div>
        ) : (
          <Card><CardBody>
            <EmptyState title="No renewals closed in this period" body="Pick a longer period to see conversion by product, region, channel and agent." compact icon="refresh" />
          </CardBody></Card>
        )}
      </section>
    </div>
  );
}
