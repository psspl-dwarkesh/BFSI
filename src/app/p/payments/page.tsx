// P4/P6 Partner payment advice (any partner): settlements paid to this partner (with deduction/failure
// reasons and status), and for agents the commission payouts. Read-only.
import type { Metadata } from 'next';
import { formatDate, getLocale } from '@/i18n';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { partnerPayments, type CommissionEntry, type PartnerPayment } from '@/server/read/partner';
import { partnerOverview } from '@/server/read/partner-overview';
import {
  Amount, Badge, Card, CardBody, CardHeader, DataTable, EmptyState, PageHeader, StatTile, StatusChip,
  type DataTableColumn, type StatusTone,
} from '@/ui';
import { PaidTrendCard } from '../_components/blocks';
import { copyFor } from '../_components/copy';

export const metadata: Metadata = { title: 'Payments' };
export const dynamic = 'force-dynamic';

const TONE: Record<string, StatusTone> = {
  confirmed: 'good', instructed: 'info', awaiting_release: 'warning', unknown: 'neutral', reissued: 'warning', failed: 'critical', returned: 'critical',
};
const LABEL: Record<string, string> = {
  confirmed: 'Confirmed', instructed: 'Instructed', awaiting_release: 'Awaiting release', unknown: 'Sent, awaiting bank confirmation', reissued: 'Reissued', failed: 'Failed', returned: 'Returned',
};
const PURPOSE: Record<string, string> = {
  claim_settlement: 'Claim settlement', interest: 'Interest', refund: 'Refund', ombudsman_award: 'Ombudsman award', premium_refund: 'Premium refund',
};

export default async function PaymentsPage() {
  const [actor, locale] = await Promise.all([requirePortal('partner'), getLocale()]);
  const { payments, commissions, isAgent, overview } = await read(async (db, at) => {
    const [pay, overview] = await Promise.all([partnerPayments(db, actor), partnerOverview(db, actor, at)]);
    return { ...pay, overview };
  });
  const t = copyFor(locale);
  const confirmed = payments.filter((p) => p.status === 'confirmed');
  // Every money figure on this page includes interest paid with the settlement, as 'Paid this month' does.
  const received = (p: PartnerPayment) => Number(p.amountPaise) + Number(p.interestPaise ?? 0);
  const confirmedTotal = confirmed.reduce((s, p) => s + received(p), 0);
  const commissionPaid = commissions.filter((c) => c.status === 'paid').reduce((s, c) => s + Number(c.amountPaise), 0);

  const columns: DataTableColumn<PartnerPayment>[] = [
    { key: 'paymentNo', header: 'Payment', rowHeader: true, render: (p) => <span className="pg-num">{p.paymentNo}</span> },
    { key: 'ref', header: 'For', render: (p) => <span className="pg-stack pg-stack--tight"><span>{p.claimNo ?? PURPOSE[p.purpose] ?? p.purpose}</span>{p.failureReason ? <span className="pg-small pg-muted">{p.failureReason}</span> : null}</span> },
    { key: 'rail', header: 'Rail', hideBelow: 'md', render: (p) => <Badge tone="outline">{p.rail.toUpperCase()}</Badge> },
    {
      key: 'amount', header: 'Amount', align: 'end',
      render: (p) => (Number(p.interestPaise ?? 0) > 0
        ? <span className="pg-stack pg-stack--tight"><Amount paise={received(p)} locale={locale} strong /><span className="pg-small pg-muted">Includes interest <Amount paise={Number(p.interestPaise)} locale={locale} /></span></span>
        : <Amount paise={received(p)} locale={locale} strong />),
    },
    { key: 'status', header: 'Status', render: (p) => <StatusChip tone={TONE[p.status] ?? 'neutral'} size="sm">{LABEL[p.status] ?? p.status}</StatusChip> },
    { key: 'ref2', header: 'Bank ref', hideBelow: 'md', render: (p) => <span className="pg-num pg-small">{p.bankRef ?? '—'}</span> },
    { key: 'date', header: 'Date', render: (p) => formatDate(p.atDate, locale) },
  ];

  const commissionColumns: DataTableColumn<CommissionEntry>[] = [
    { key: 'policyNo', header: 'Policy', rowHeader: true, render: (r) => <span className="pg-num">{r.policyNo}</span> },
    { key: 'customer', header: 'Customer', hideBelow: 'md' },
    { key: 'amount', header: 'Commission', align: 'end', render: (r) => <Amount paise={Number(r.amountPaise)} locale={locale} /> },
    { key: 'status', header: 'Status', render: (r) => <StatusChip tone={r.status === 'paid' ? 'good' : 'info'} size="sm">{r.status === 'paid' ? 'Paid' : 'Accrued'}</StatusChip> },
    { key: 'at', header: 'Date', render: (r) => formatDate(r.at, locale) },
  ];

  return (
    <div className="pg">
      <PageHeader title="Payments" subtitle={actor.partnerName ?? undefined} />

      <div className="pp-kpis">
        <StatTile label="Payments" value={String(payments.length)} icon="bank" />
        <StatTile label="Confirmed received" value={<Amount paise={confirmedTotal} locale={locale} />} icon="check-circle" tone="good" hint="Including interest" />
        {isAgent ? <StatTile label="Commission paid" value={<Amount paise={commissionPaid} locale={locale} />} icon="percent" tone="info" /> : null}
        <StatTile label={t.paidThisMonth} value={<Amount paise={overview.paidThisMonthPaise} locale={locale} />} icon="calendar" tone="good" />
        <StatTile label={t.pendingPayout} value={<Amount paise={overview.pendingPaise} locale={locale} />} icon="clock" tone={overview.pendingPaise ? 'info' : 'neutral'} />
      </div>

      <div className="pp-layout pg-flow">
        <div className="pp-main">
      <Card>
        <CardHeader title="Settlements to your account" icon="bank" />
        <CardBody>
          <DataTable caption="Payments to this partner" captionHidden rowKey={(p) => p.paymentNo} rows={payments} columns={columns}
            empty={<EmptyState title="No payments yet" body="Settlements paid to your bank account will be listed here with their status and any deduction reasons." icon="bank" compact />} />
        </CardBody>
      </Card>

      {isAgent ? (
        <Card>
          <CardHeader title="Commission payouts" icon="percent" />
          <CardBody>
            <DataTable caption="Commission payouts" captionHidden rowKey={(r, i) => `${r.policyNo}-${i}`} rows={commissions} columns={commissionColumns}
              empty={<EmptyState title="No commission yet" compact icon="percent" />} />
          </CardBody>
        </Card>
      ) : null}
        </div>
        <aside className="pp-side">
          <PaidTrendCard overview={overview} locale={locale} />
        </aside>
      </div>
    </div>
  );
}
