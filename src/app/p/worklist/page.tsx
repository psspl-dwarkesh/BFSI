// P7 Renewal worklist (agent): the agent's open renewals ranked by premium at risk, with propensity band,
// top churn reasons and the model's next-best-action as a suggested script. Read-only.
import type { Metadata } from 'next';
import { formatDate, getLocale } from '@/i18n';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { agentWorklist, type WorklistRenewal } from '@/server/read/partner';
import {
  Amount, Badge, Card, CardBody, DataTable, EmptyState, PageHeader, RenewalStatusChip, StatTile,
  type DataTableColumn,
} from '@/ui';

export const metadata: Metadata = { title: 'Renewal worklist' };
export const dynamic = 'force-dynamic';

const BAND_LABEL: Record<string, string> = { likely: 'Likely', uncertain: 'Uncertain', at_risk: 'At risk', very_high_risk: 'Very high risk' };
const REASON_LABEL: Record<string, string> = {
  PRICE_SENSITIVE: 'Price sensitive', LONG_TENURE: 'Long tenure', PRIOR_COMPLAINT: 'Prior complaint', CLAIM_REJECTED: 'Claim rejected',
};
const NBA_LABEL: Record<string, string> = { call: 'Call the customer', remind: 'Send a reminder', visit: 'Field visit', offer: 'Present an offer' };

export default async function WorklistPage() {
  const [actor, locale] = await Promise.all([requirePageRole('partner', 'agent'), getLocale()]);
  const rows = await read((db) => agentWorklist(db, actor));
  const atRisk = rows.filter((r) => r.band === 'at_risk' || r.band === 'very_high_risk');
  const premiumAtRisk = atRisk.reduce((s, r) => s + Number(r.premiumPaise), 0);

  const columns: DataTableColumn<WorklistRenewal>[] = [
    { key: 'renewalNo', header: 'Renewal', rowHeader: true, render: (r) => <span className="pg-stack pg-stack--tight"><span className="pg-num">{r.renewalNo}</span><span className="pg-small pg-muted">{r.customer}</span></span> },
    { key: 'due', header: 'Due', render: (r) => formatDate(r.dueDate, locale) },
    { key: 'premium', header: 'Premium at risk', align: 'end', render: (r) => <Amount paise={Number(r.premiumPaise)} locale={locale} strong /> },
    { key: 'band', header: 'Propensity', render: (r) => (r.band ? <Badge tone="outline">{BAND_LABEL[r.band] ?? r.band}</Badge> : '—') },
    { key: 'status', header: 'Stage', render: (r) => <RenewalStatusChip status={r.status} size="sm" /> },
    {
      key: 'nba', header: 'Next best action',
      render: (r) => (
        <span className="pg-stack pg-stack--tight">
          <strong>{r.nbaAction ? (NBA_LABEL[r.nbaAction] ?? r.nbaAction) : 'Review'}</strong>
          {r.topReasons.length ? <span className="pg-small pg-muted">{r.topReasons.map((c) => REASON_LABEL[c] ?? c).join(', ')}</span> : null}
        </span>
      ),
    },
  ];

  return (
    <div className="pg">
      <PageHeader title="Renewal worklist" subtitle={actor.partnerName ?? undefined}
        meta={<span className="pg-sample">Sample data · scores and actions are model suggestions invented for the demo.</span>} />

      <div className="pg-grid pg-grid--wide">
        <StatTile label="Renewals to work" value={String(rows.length)} icon="list" />
        <StatTile label="At risk" value={String(atRisk.length)} icon="alert-circle" tone={atRisk.length ? 'warning' : 'neutral'} />
        <StatTile label="Premium at risk" value={<Amount paise={premiumAtRisk} locale={locale} />} icon="rupee" tone={premiumAtRisk ? 'critical' : 'neutral'} />
      </div>

      <Card><CardBody>
        <DataTable caption="Renewals ranked by premium at risk" captionHidden rowKey={(r) => r.renewalNo} rows={rows} columns={columns}
          empty={<EmptyState title="No renewals to work" body="Upcoming renewals in your book will be ranked here." icon="list" compact />} />
      </CardBody></Card>
    </div>
  );
}
