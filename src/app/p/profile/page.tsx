// P11 Partner profile (any partner): empanelment and cashless status, category, scorecard, rate cards and the
// masked settlement bank account. Read-only.
import type { Metadata } from 'next';
import { formatDate, getLocale } from '@/i18n';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { partnerProfile, type RateCard } from '@/server/read/partner';
import { partnerOverview } from '@/server/read/partner-overview';
import {
  Badge, Card, CardBody, CardHeader, DataTable, EmptyState, KeyValueList, PageHeader, StatusChip,
  type DataTableColumn, type KeyValueItem, type StatusTone,
} from '@/ui';
import { HelpCard, OverviewKpis, RecentActivityCard, guideRole } from '../_components/blocks';

export const metadata: Metadata = { title: 'Partner profile' };
export const dynamic = 'force-dynamic';

const labelize = (v: string) => v.replace(/_/g, ' ');
const EMPANEL_TONE: Record<string, StatusTone> = { active: 'good', pipeline: 'info', suspended: 'warning', delisted: 'critical' };
const CASHLESS_TONE: Record<string, StatusTone> = { live: 'good', suspended: 'warning', not_applicable: 'neutral' };

function scorecardItems(scorecard: Record<string, unknown>): KeyValueItem[] {
  const items: KeyValueItem[] = [];
  if (typeof scorecard.tat_hours === 'number') items.push({ label: 'Average turnaround', value: `${scorecard.tat_hours} hrs` });
  if (typeof scorecard.dispute_rate === 'number') items.push({ label: 'Dispute rate', value: `${Math.round(scorecard.dispute_rate * 100)}%` });
  return items;
}

export default async function ProfilePage() {
  const [actor, locale] = await Promise.all([requirePortal('partner'), getLocale()]);
  const { partner, rateCards, accounts, overview } = await read(async (db, at) => {
    const [profile, overview] = await Promise.all([partnerProfile(db, actor), partnerOverview(db, actor, at)]);
    return { ...profile, overview };
  });

  const details: KeyValueItem[] = partner ? [
    { label: 'Name', value: partner.name },
    { label: 'Partner no.', value: partner.partnerNo },
    { label: 'Type', value: labelize(partner.type) },
    { label: 'Category', value: partner.category ?? '—' },
    { label: 'City', value: `${partner.city} · ${labelize(partner.region)}` },
    { label: 'Contact', value: partner.phoneMasked ?? '—' },
    { label: 'GSTIN', value: partner.gstin ?? '—' },
    { label: 'Agreement accepted', value: partner.agreementAcceptedAt ? formatDate(partner.agreementAcceptedAt, locale) : '—' },
  ] : [];

  const rateColumns: DataTableColumn<RateCard>[] = [
    { key: 'version', header: 'Version', rowHeader: true, render: (r) => `v${r.version}` },
    { key: 'state', header: 'State', render: (r) => <Badge tone="outline">{labelize(r.state)}</Badge> },
    { key: 'items', header: 'Lines', hideBelow: 'md', render: (r) => String(Object.keys(r.rates ?? {}).length) },
    { key: 'effectiveFrom', header: 'Effective from', render: (r) => formatDate(r.effectiveFrom, locale) },
  ];

  return (
    <div className="pg">
      <PageHeader title="Partner profile" subtitle={actor.partnerName ?? undefined}
        status={partner ? <span className="pg-cluster">
          <StatusChip tone={EMPANEL_TONE[partner.empanelmentStatus] ?? 'neutral'} size="sm">Empanelment: {labelize(partner.empanelmentStatus)}</StatusChip>
          <StatusChip tone={CASHLESS_TONE[partner.cashlessStatus] ?? 'neutral'} size="sm">Cashless: {labelize(partner.cashlessStatus)}</StatusChip>
        </span> : undefined} />

      <div className="pp-kpis"><OverviewKpis overview={overview} locale={locale} /></div>

      <div className="pp-layout">
        <div className="pp-main">
        <Card>
          <CardHeader title="Partner details" icon="building" />
          <CardBody>{partner ? <KeyValueList items={details} columns={2} /> : <EmptyState title="Partner details unavailable" compact />}</CardBody>
        </Card>

      <Card>
        <CardHeader title="Rate cards" icon="file-text" />
        <CardBody>
          <DataTable caption="Rate cards" captionHidden rowKey={(r) => `v${r.version}`} rows={rateCards} columns={rateColumns}
            empty={<EmptyState title="No rate cards" body="Your empanelment rate cards will be listed here." icon="file-text" compact />} />
        </CardBody>
      </Card>

          <RecentActivityCard overview={overview} locale={locale} />
        </div>
        <aside className="pp-side">
        <Card>
          <CardHeader title="Scorecard" icon="chart" />
          <CardBody>
            {partner && scorecardItems(partner.scorecard).length
              ? <KeyValueList items={[...scorecardItems(partner.scorecard), { label: 'Risk score', value: `${partner.riskScore} / 100` }]} />
              : <EmptyState title="No scorecard yet" compact icon="chart" />}
          </CardBody>
        </Card>
      <Card>
        <CardHeader title="Settlement account" icon="bank" />
        <CardBody>
          {accounts.length ? (
            <ul className="pg-list pg-list--divided" role="list">
              {accounts.map((a, i) => (
                <li key={i} className="pg-cluster pg-cluster--between">
                  <span className="pg-stack pg-stack--tight">
                    <strong>{a.holderName}</strong>
                    <span className="pg-small pg-muted pg-num">{a.bankName} · A/c ••••{a.accountLast4} · {a.ifsc}</span>
                  </span>
                  <StatusChip tone={a.status === 'active' ? 'good' : 'warning'} size="sm">{a.status === 'active' ? 'Verified' : labelize(a.status)}</StatusChip>
                </li>
              ))}
            </ul>
          ) : <EmptyState title="No settlement account on file" compact icon="bank" />}
        </CardBody>
      </Card>
          <HelpCard role={guideRole(actor.roles)} locale={locale} />
        </aside>
      </div>
    </div>
  );
}
