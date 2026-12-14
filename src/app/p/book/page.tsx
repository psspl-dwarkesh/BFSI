// P7 Agent customer book (agent): policies where this agent is on record, with policy status and the latest
// renewal status. Read-only.
import type { Metadata } from 'next';
import { formatDate, getLocale } from '@/i18n';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { agentBook, type BookPolicy } from '@/server/read/partner';
import { agentStats } from '@/server/read/partner-overview';
import {
  Amount, Badge, Card, CardBody, DataTable, EmptyState, PageHeader, RenewalStatusChip, StatTile, StatusChip,
  type DataTableColumn, type StatusTone,
} from '@/ui';
import { copyFor } from '../_components/copy';

export const metadata: Metadata = { title: 'Customer book' };
export const dynamic = 'force-dynamic';

const POLICY_TONE: Record<string, StatusTone> = { active: 'good', grace: 'warning', lapsed: 'critical', renewed: 'info', expired: 'neutral', cancelled: 'neutral', ported_out: 'neutral' };
const POLICY_LABEL: Record<string, string> = {
  active: 'Active', grace: 'In grace period', lapsed: 'Lapsed', renewed: 'Renewed', expired: 'Expired', cancelled: 'Cancelled', ported_out: 'Moved to another insurer',
};

export default async function BookPage() {
  const [actor, locale] = await Promise.all([requirePageRole('partner', 'agent'), getLocale()]);
  const { rows, stats } = await read(async (db, at) => {
    const [rows, stats] = await Promise.all([agentBook(db, actor), agentStats(db, actor, at)]);
    return { rows, stats };
  });
  const t = copyFor(locale);
  const active = rows.filter((r) => r.status === 'active').length;
  // Annual premium counts only policies in force today; lapsed, cancelled and expired ones earn nothing.
  const premium = rows.filter((r) => r.status === 'active').reduce((s, r) => s + Number(r.premiumPaise), 0);

  const columns: DataTableColumn<BookPolicy>[] = [
    { key: 'policyNo', header: 'Policy', rowHeader: true, render: (r) => <span className="pg-num">{r.policyNo}</span> },
    { key: 'customer', header: 'Customer', render: (r) => r.customer },
    { key: 'plan', header: 'Plan', hideBelow: 'md', render: (r) => <span className="pg-cluster"><Badge tone="outline" icon={r.line === 'health' ? 'heart-pulse' : 'car'}>{r.line === 'health' ? 'Health' : 'Motor'}</Badge>{r.planName}</span> },
    { key: 'policyStatus', header: 'Policy', render: (r) => <StatusChip tone={POLICY_TONE[r.status] ?? 'neutral'} size="sm">{POLICY_LABEL[r.status] ?? r.status}</StatusChip> },
    { key: 'sumInsured', header: 'Sum insured', align: 'end', hideBelow: 'md', render: (r) => <Amount paise={Number(r.sumInsuredPaise)} locale={locale} /> },
    { key: 'renewal', header: 'Renewal', render: (r) => (r.renewalStatus ? <RenewalStatusChip status={r.renewalStatus} size="sm" locale={locale} /> : <span className="pg-muted">—</span>) },
    { key: 'due', header: 'Renews', render: (r) => (r.renewalDue ? formatDate(r.renewalDue, locale) : formatDate(r.periodEnd, locale)) },
  ];

  return (
    <div className="pg">
      <PageHeader title="Customer book" subtitle={actor.partnerName ?? undefined} />

      <div className="pp-kpis">
        <StatTile label="Policies in book" value={String(rows.length)} icon="users" />
        <StatTile label="Active" value={String(active)} icon="shield-check" tone="good" />
        <StatTile label="Annual premium" value={<Amount paise={premium} locale={locale} />} icon="rupee" hint="Across active policies" />
        <StatTile label={t.aPremium30} value={<Amount paise={stats.premiumDue30Paise} locale={locale} />} icon="calendar" hint={`${t.aDue30}: ${stats.dueIn30}`} />
      </div>

      <Card><CardBody>
        <DataTable caption="Policies in my book" captionHidden rowKey={(r) => r.policyNo} rows={rows} columns={columns}
          empty={<EmptyState title="No policies in your book" body="Policies you have sourced will appear here." icon="users" compact />} />
      </CardBody></Card>
    </div>
  );
}
