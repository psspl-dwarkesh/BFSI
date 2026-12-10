// P5 Garage estimate desk (garage): motor claims at this garage with the garage estimate adjudicated against
// the guided estimate: per-line variance and supplementary lines. Read-only.
import type { Metadata } from 'next';
import { formatDate, getLocale } from '@/i18n';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { garageEstimates, type BillLine, type EstimateCase } from '@/server/read/partner';
import { garageStats } from '@/server/read/partner-overview';
import {
  Amount, Badge, Card, CardBody, CardHeader, ClaimStatusChip, DataTable, EmptyState, PageHeader, StatTile,
  type DataTableColumn,
} from '@/ui';
import { GarageInsights, HelpCard } from '../_components/blocks';
import { EstimateForm } from './EstimateForm';

export const metadata: Metadata = { title: 'Estimate desk' };
export const dynamic = 'force-dynamic';

const STAGE_LABEL: Record<string, string> = {
  awaiting_estimate: 'Awaiting estimate', estimate_submitted: 'Estimate submitted', authorised: 'Authorised',
  in_repair: 'In repair', ready: 'Ready', delivered: 'Delivered',
};

function Variance({ line }: { line: BillLine; locale: 'en' | 'hi' }) {
  if (line.comparePaise == null) return <span className="pg-muted">—</span>;
  const delta = Number(line.claimedPaise) - Number(line.comparePaise);
  if (delta === 0) return <Badge tone="outline">Matches guided estimate</Badge>;
  const pct = Math.round((delta / Number(line.comparePaise)) * 100);
  return <Badge tone={delta > 0 ? 'sample' : 'accent'} icon={delta > 0 ? 'trend-up' : 'trend-down'}>{delta > 0 ? '+' : ''}{pct}% vs AI</Badge>;
}

export default async function EstimatesPage() {
  const [actor, locale] = await Promise.all([requirePageRole('partner', 'garage'), getLocale()]);
  const { cases, stats } = await read(async (db, at) => {
    const [cases, stats] = await Promise.all([garageEstimates(db, actor, at), garageStats(db, actor, at)]);
    return { cases, stats };
  });
  const withEstimate = cases.filter((c) => c.lines.length);
  const awaiting = cases.filter((c) => !c.lines.length).length;
  const estimateOptions = cases
    .filter((c) => c.claimNo)
    .map((c) => ({ claimNo: c.claimNo as string, customer: c.customer, hasEstimate: c.lines.length > 0 }));

  return (
    <div className="pg">
      <PageHeader title="Estimate desk" subtitle={actor.partnerName ?? undefined} />

      <div className="pp-kpis">
        <StatTile label="Motor claims" value={String(cases.length)} icon="car" />
        <StatTile label="Estimates submitted" value={String(withEstimate.length)} icon="wrench" tone="info" />
        <StatTile label="Awaiting estimate" value={String(awaiting)} icon="clock" tone={awaiting ? 'warning' : 'neutral'} />
        <StatTile label="Approved so far" value={<Amount paise={stats.approvedPaise} locale={locale} variant="payable" />} icon="check-circle" tone="good" hint="Across your submitted estimates" />
      </div>

      <div className="pp-layout">
        <div className="pp-main">
      {estimateOptions.length ? (
        <Card>
          <CardHeader title="Submit an estimate" subtitle="Capture parts and labour. Each line is compared with the guided estimate" icon="wrench" />
          <CardBody><EstimateForm claims={estimateOptions} /></CardBody>
        </Card>
      ) : null}

      {cases.length ? cases.map((c: EstimateCase, i) => {
        const columns: DataTableColumn<BillLine>[] = [
          { key: 'description', header: 'Part / labour', rowHeader: true, render: (l) => <span className="pg-stack pg-stack--tight"><span>{l.description}</span><span className="pg-small pg-muted">{l.category}</span></span> },
          { key: 'claimed', header: 'Garage estimate', align: 'end', render: (l) => <Amount paise={Number(l.claimedPaise)} locale={locale} /> },
          { key: 'compare', header: 'Guided estimate', align: 'end', render: (l) => (l.comparePaise != null ? <Amount paise={Number(l.comparePaise)} locale={locale} variant="muted" /> : <span className="pg-muted">—</span>) },
          { key: 'variance', header: 'Variance', render: (l) => <Variance line={l} locale={locale} /> },
          { key: 'payable', header: 'Approved', align: 'end', render: (l) => <Amount paise={Number(l.payablePaise)} locale={locale} variant="payable" /> },
        ];
        return (
          <Card key={c.claimNo ?? `row-${i}`}>
            <CardHeader
              title={<span className="pg-num">{c.claimNo ?? '—'}</span>}
              subtitle={c.customer}
              level={3}
              actions={<span className="pg-cluster">{c.repairStage ? <Badge tone="outline">{STAGE_LABEL[c.repairStage] ?? c.repairStage}</Badge> : null}<ClaimStatusChip status={c.status} audience="staff" size="sm" /></span>}
            />
            <CardBody className="pg-stack">
              <div className="pg-cluster pg-cluster--between pg-small pg-muted">
                <span>{c.reportedAt ? `Reported ${formatDate(c.reportedAt, locale)}` : ''}{c.kind === 'garage_supplementary' ? ' · Supplementary estimate' : ''}</span>
                <span>Claimed <Amount paise={Number(c.claimedPaise ?? 0)} locale={locale} strong /> · Approved <Amount paise={Number(c.assessedPaise ?? 0)} locale={locale} variant="payable" /></span>
              </div>
              {c.lines.length
                ? <DataTable caption={`Estimate lines for ${c.claimNo ?? 'claim'}`} captionHidden rowKey={(l) => l.id} rows={c.lines} columns={columns} />
                : <EmptyState title="Estimate not submitted yet" body="Submit parts and labour. Each line is compared with the guided estimate and appears here." icon="wrench" headingLevel={4} compact />}
            </CardBody>
          </Card>
        );
      }) : (
        <Card><CardBody><EmptyState title="No motor claims at this garage" body="Assigned own-damage claims will appear here for estimation." icon="car" compact /></CardBody></Card>
      )}
        </div>
        <aside className="pp-side">
          <GarageInsights stats={stats} locale={locale} />
          <HelpCard role="garage" locale={locale} />
        </aside>
      </div>
    </div>
  );
}
