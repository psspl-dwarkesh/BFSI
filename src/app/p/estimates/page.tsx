// P5 Garage estimate desk (garage): motor claims at this garage with the garage estimate compared with the guided
// estimate (per-line variance, supplementary estimates) and the amount the repair was authorised for. An estimate can
// be sent only while the repair is not yet authorised (estimateOpen, enforced again in submitGarageEstimate).
import type { Metadata } from 'next';
import { formatDate, getLocale } from '@/i18n';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { estimateOpen } from '@/server/domain/claims/motor';
import { garageEstimates, type BillLine, type EstimateCase } from '@/server/read/partner';
import {
  Amount, Badge, Card, CardBody, CardHeader, ClaimStatusChip, DataTable, EmptyState, PageHeader,
  type DataTableColumn,
} from '@/ui';
import { EstimateForm } from './EstimateForm';

export const metadata: Metadata = { title: 'Estimate desk' };
export const dynamic = 'force-dynamic';

const STAGE_LABEL: Record<string, string> = {
  awaiting_estimate: 'Awaiting estimate', estimate_submitted: 'Estimate submitted', authorised: 'Authorised',
  in_repair: 'In repair', ready: 'Ready', delivered: 'Delivered',
};
const CATEGORY_LABEL: Record<string, string> = { part: 'Part', labour: 'Labour', paint: 'Paint' };

function Variance({ line }: { line: BillLine }) {
  if (line.comparePaise == null) return <span className="pg-muted">—</span>;
  const delta = Number(line.claimedPaise) - Number(line.comparePaise);
  if (delta === 0) return <Badge tone="outline">Matches guided estimate</Badge>;
  const pct = Math.round((delta / Number(line.comparePaise)) * 100);
  return <Badge tone={delta > 0 ? 'neutral' : 'accent'} icon={delta > 0 ? 'trend-up' : 'trend-down'}>{delta > 0 ? `${pct}% over guided estimate` : `${-pct}% under guided estimate`}</Badge>;
}

export default async function EstimatesPage() {
  const [actor, locale] = await Promise.all([requirePageRole('partner', 'garage'), getLocale()]);
  const cases = await read((db, at) => garageEstimates(db, actor, at));
  const estimateOptions = cases
    .filter((c) => c.claimNo && estimateOpen({ status: c.status, repairStage: c.repairStage }))
    .map((c) => ({ claimNo: c.claimNo as string, customer: c.customer, hasEstimate: c.lines.length > 0 }));

  const columns: DataTableColumn<BillLine>[] = [
    { key: 'description', header: 'Part / labour', rowHeader: true, render: (l) => <span className="pg-stack pg-stack--tight"><span>{l.description}</span><span className="pg-small pg-muted">{CATEGORY_LABEL[l.category] ?? l.category}</span></span> },
    { key: 'claimed', header: 'Garage estimate', align: 'end', render: (l) => <Amount paise={Number(l.claimedPaise)} locale={locale} /> },
    { key: 'compare', header: 'Guided estimate', align: 'end', render: (l) => (l.comparePaise != null ? <Amount paise={Number(l.comparePaise)} locale={locale} variant="muted" /> : <span className="pg-muted">—</span>) },
    { key: 'variance', header: 'Variance', render: (l) => <Variance line={l} /> },
    { key: 'payable', header: 'Payable under the policy', align: 'end', render: (l) => <Amount paise={Number(l.payablePaise)} locale={locale} variant="payable" /> },
  ];

  return (
    <div className="pg">
      <PageHeader title="Estimate desk" subtitle={actor.partnerName ?? undefined} />

      <div className="pp-layout pp-layout--single">
        <div className="pp-main">
      <Card>
        <CardHeader title="Submit an estimate" subtitle="Capture parts and labour. Each line is compared with the guided estimate" icon="wrench" />
        <CardBody>
          <EstimateForm claims={estimateOptions}
            empty={<EmptyState title="No estimates due" body="A repair that is waiting for your estimate appears here. Authorised repairs move to repairs and delivery." icon="wrench" compact />} />
        </CardBody>
      </Card>

      {cases.length ? cases.map((c: EstimateCase, i) => (
        <Card key={c.claimNo ?? `row-${i}`}>
          <CardHeader
            title={<span className="pg-num">{c.claimNo ?? '—'}</span>}
            subtitle={c.customer}
            level={3}
            actions={<span className="pg-cluster">{c.repairStage ? <Badge tone="outline">{STAGE_LABEL[c.repairStage] ?? c.repairStage}</Badge> : null}<ClaimStatusChip status={c.status} audience="customer" locale={locale} size="sm" /></span>}
          />
          <CardBody className="pg-stack">
            <div className="pg-cluster pg-cluster--between pg-small pg-muted">
              <span>{c.reportedAt ? `Reported ${formatDate(c.reportedAt, locale)}` : ''}{c.kind === 'garage_supplementary' ? ' · Supplementary estimate' : ''}</span>
              <span>
                Claimed <Amount paise={Number(c.claimedPaise ?? 0)} locale={locale} strong />
                {' · '}
                {c.authorisedPaise != null
                  ? <>Authorised <Amount paise={Number(c.authorisedPaise)} locale={locale} variant="payable" /></>
                  : 'Not authorised yet'}
              </span>
            </div>
            {c.lines.length
              ? <DataTable caption={`Estimate lines for ${c.claimNo ?? 'claim'}`} captionHidden rowKey={(l) => l.id} rows={c.lines} columns={columns} />
              : <EmptyState title="Estimate not submitted yet" body="Submit parts and labour. Each line is compared with the guided estimate and appears here." icon="wrench" headingLevel={4} compact />}
          </CardBody>
        </Card>
      )) : (
        <Card><CardBody><EmptyState title="No motor claims at this garage" body="Assigned own-damage claims will appear here for estimation." icon="car" compact /></CardBody></Card>
      )}
        </div>
      </div>
    </div>
  );
}
