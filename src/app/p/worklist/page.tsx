// P7 Renewal worklist (agent): the agent's open renewals ranked by propensity band (highest risk first), then
// premium, with top churn reasons and the model's next-best-action as a suggested script. Read-only. Only the
// at-risk and very-high-risk bands count as premium at risk.
import type { Metadata } from 'next';
import { formatDate, getLocale } from '@/i18n';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { agentWorklist, type WorklistReason, type WorklistRenewal } from '@/server/read/partner';
import { agentStats } from '@/server/read/partner-overview';
import {
  Amount, Badge, Card, CardBody, DataTable, EmptyState, PageHeader, RenewalStatusChip, StatTile,
  type DataTableColumn,
} from '@/ui';
import { AgentInsights } from '../_components/blocks';
import { copyFor } from '../_components/copy';

export const metadata: Metadata = { title: 'Renewal worklist' };
export const dynamic = 'force-dynamic';

const BAND_LABEL: Record<string, string> = { likely: 'Likely', uncertain: 'Uncertain', at_risk: 'At risk', very_high_risk: 'Very high risk' };
const REASON_LABEL: Record<string, string> = {
  PRICE_SENSITIVE: 'Price sensitive', LONG_TENURE: 'Long tenure', PRIOR_COMPLAINT: 'Prior complaint', CLAIM_REJECTED: 'Claim rejected',
};
const NBA_LABEL: Record<string, string> = {
  // Codes the next-best-action engine writes.
  standard_reminder: 'Send the standard reminder', change_channel: 'Try another channel', auto_renew_invite: 'Offer auto-debit renewal',
  instalment_plan: 'Offer instalments', cover_adjustment: 'Show cover options that lower the price', loyalty_benefit: 'Mention the loyalty benefit',
  agent_call: 'Call the customer', retention_call: 'Retention call', service_recovery_first: 'Resolve the open issue first',
  // Older short codes.
  call: 'Call the customer', remind: 'Send a reminder', visit: 'Field visit', offer: 'Present an offer',
};
const humanise = (code: string) => code.replace(/_/g, ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase());
function reasonLabel(reason: WorklistReason, hi: boolean): string {
  if ('code' in reason) return REASON_LABEL[reason.code] ?? humanise(reason.code);
  return hi ? reason.hi : reason.en;
}

export default async function WorklistPage() {
  const [actor, locale] = await Promise.all([requirePageRole('partner', 'agent'), getLocale()]);
  const { rows, stats } = await read(async (db, at) => {
    const [rows, stats] = await Promise.all([agentWorklist(db, actor), agentStats(db, actor, at)]);
    return { rows, stats };
  });
  const t = copyFor(locale);
  const atRisk = rows.filter((r) => r.band === 'at_risk' || r.band === 'very_high_risk');
  const premiumAtRisk = atRisk.reduce((s, r) => s + Number(r.premiumPaise), 0);

  const columns: DataTableColumn<WorklistRenewal>[] = [
    { key: 'renewalNo', header: 'Renewal', rowHeader: true, render: (r) => <span className="pg-stack pg-stack--tight"><span className="pg-num">{r.renewalNo}</span><span className="pg-small pg-muted">{r.customer}</span></span> },
    { key: 'due', header: 'Due', render: (r) => formatDate(r.dueDate, locale) },
    { key: 'premium', header: 'Premium', align: 'end', render: (r) => <Amount paise={Number(r.premiumPaise)} locale={locale} strong /> },
    { key: 'band', header: 'Propensity', render: (r) => (r.band ? <Badge tone="outline">{BAND_LABEL[r.band] ?? r.band}</Badge> : '—') },
    { key: 'status', header: 'Stage', render: (r) => <RenewalStatusChip status={r.status} size="sm" locale={locale} /> },
    {
      key: 'nba', header: 'Next best action',
      render: (r) => (
        <span className="pg-stack pg-stack--tight">
          <strong>{r.nbaAction ? (NBA_LABEL[r.nbaAction] ?? humanise(r.nbaAction)) : 'Review'}</strong>
          {r.topReasons.length ? <span className="pg-small pg-muted">{r.topReasons.map((c) => reasonLabel(c, locale === 'hi')).join(' · ')}</span> : null}
        </span>
      ),
    },
  ];

  return (
    <div className="pg">
      <PageHeader title="Renewal worklist" subtitle={actor.partnerName ?? undefined}
        meta={<span className="pg-sample">Order and next steps come from the renewal score. You choose what to do.</span>} />

      <div className="pp-kpis">
        <StatTile label="Renewals to work" value={String(rows.length)} icon="list" />
        <StatTile label="At risk" value={String(atRisk.length)} icon="alert-circle" tone={atRisk.length ? 'warning' : 'neutral'} />
        <StatTile label="Premium at risk" value={<Amount paise={premiumAtRisk} locale={locale} />} icon="rupee" tone={premiumAtRisk ? 'warning' : 'neutral'} hint="At risk and very high risk renewals" />
        <StatTile label={t.aDue30} value={String(stats.dueIn30)} icon="calendar" tone={stats.overdue ? 'warning' : 'neutral'} hint={stats.overdue ? `${t.aOverdue}: ${stats.overdue}` : t.aDue30Hint} />
      </div>

      <div className="pp-layout">
        <div className="pp-main">
      <Card><CardBody>
        <DataTable caption="Renewals ranked by risk, then premium" captionHidden rowKey={(r) => r.renewalNo} rows={rows} columns={columns}
          empty={<EmptyState title="No renewals to work" body="Upcoming renewals in your book will be ranked here." icon="list" compact />} />
      </CardBody></Card>
        </div>
        <aside className="pp-side">
          <AgentInsights stats={stats} locale={locale} />
        </aside>
      </div>
    </div>
  );
}
