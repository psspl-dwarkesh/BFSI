// P8 Assist a customer (agent): start a claim or renewal on the customer's behalf (OTP consent), with the
// agent's open casework and a read-only commission statement. Read-only this pass (no mutations wired).
import type { Metadata } from 'next';
import { formatDate, getLocale } from '@/i18n';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { agentAssist, type AssistItem, type CommissionEntry } from '@/server/read/partner';
import {
  Alert, Amount, Badge, Button, Card, CardBody, CardHeader, ClaimStatusChip, DataTable, EmptyState, PageHeader,
  type DataTableColumn,
} from '@/ui';
import { CommissionCard, HelpCard } from '../_components/blocks';
import { ContactLogForm } from './ContactLogForm';

export const metadata: Metadata = { title: 'Assist a customer' };
export const dynamic = 'force-dynamic';

export default async function AssistPage() {
  const [actor, locale] = await Promise.all([requirePageRole('partner', 'agent'), getLocale()]);
  const data = await read((db, at) => agentAssist(db, actor, at));
  const contactOptions = data.openClaims.filter((c) => c.claimNo).map((c) => ({ claimNo: c.claimNo as string, customer: c.customer }));

  const claimColumns: DataTableColumn<AssistItem>[] = [
    { key: 'claimNo', header: 'Claim', rowHeader: true, render: (r) => <span className="pg-num">{r.claimNo ?? '—'}</span> },
    { key: 'customer', header: 'Customer' },
    { key: 'line', header: 'Line', render: (r) => <Badge tone="outline" icon={r.line === 'health' ? 'heart-pulse' : 'car'}>{r.line === 'health' ? 'Health' : 'Motor'}</Badge> },
    { key: 'status', header: 'Status', render: (r) => <ClaimStatusChip status={r.status} audience="staff" size="sm" /> },
    { key: 'reported', header: 'Reported', render: (r) => (r.reportedAt ? formatDate(r.reportedAt, locale) : '—') },
  ];

  const commissionColumns: DataTableColumn<CommissionEntry>[] = [
    { key: 'policyNo', header: 'Policy', rowHeader: true, render: (r) => <span className="pg-num">{r.policyNo}</span> },
    { key: 'customer', header: 'Customer', hideBelow: 'md' },
    { key: 'premium', header: 'Premium', align: 'end', render: (r) => <Amount paise={Number(r.premiumPaise)} locale={locale} variant="muted" /> },
    { key: 'rate', header: 'Rate', align: 'end', render: (r) => `${Number(r.ratePercent)}%` },
    { key: 'amount', header: 'Commission', align: 'end', render: (r) => <Amount paise={Number(r.amountPaise)} locale={locale} /> },
    { key: 'status', header: 'Status', render: (r) => <Badge tone={r.status === 'paid' ? 'brand' : 'neutral'}>{r.status === 'paid' ? 'Paid' : 'Accrued'}</Badge> },
    { key: 'at', header: 'Date', render: (r) => formatDate(r.at, locale) },
  ];

  return (
    <div className="pg">
      <PageHeader title="Assist a customer" subtitle={actor.partnerName ?? undefined} />

      <div className="pp-layout">
        <div className="pp-main">
          <Card>
            <CardHeader title="Your customers' open claims" subtitle={`${data.openClaims.length} open`} icon="file-text" />
            <CardBody>
              <DataTable caption="Open claims for customers in my book" captionHidden rowKey={(r, i) => r.claimNo ?? `row-${i}`} rows={data.openClaims} columns={claimColumns}
                empty={<EmptyState title="No open claims right now" compact icon="check-circle" />} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Commission statement" subtitle="Read-only" icon="percent"
              actions={<span className="pg-cluster"><Badge tone="outline">Accrued <Amount paise={data.accruedPaise} locale={locale} /></Badge><Badge tone="brand">Paid <Amount paise={data.paidPaise} locale={locale} /></Badge></span>} />
            <CardBody>
              <DataTable caption="Commission entries" captionHidden rowKey={(r, i) => `${r.policyNo}-${i}`} rows={data.commissions} columns={commissionColumns}
                empty={<EmptyState title="No commission entries" compact icon="percent" />} />
            </CardBody>
          </Card>
        </div>

        <aside className="pp-side">
          <Card>
            <CardHeader title="Act on a customer's behalf" icon="user-check" level={3} />
            <CardBody className="pg-stack">
              <p className="pg-muted">Start a claim or renewal for a customer in your book. The customer confirms with a one-time passcode (OTP) sent to their registered mobile before anything is submitted in their name. Their consent is recorded against the action.</p>
              <Alert tone="info" compact title="Consent required">Assisted actions are disabled in this read-only view.</Alert>
              <div className="pg-actions">
                <Button icon="plus" disabled>Start a claim</Button>
                <Button variant="secondary" icon="refresh" disabled>Start a renewal</Button>
              </div>
            </CardBody>
          </Card>

          {contactOptions.length ? (
            <Card>
              <CardHeader title="Log a service contact" subtitle="Record a call or message with a customer in your book" icon="message" level={3} />
              <CardBody><ContactLogForm customers={contactOptions} /></CardBody>
            </Card>
          ) : null}

          <CommissionCard accruedPaise={data.accruedPaise} paidPaise={data.paidPaise} locale={locale} />
          <HelpCard role="agent" locale={locale} />
        </aside>
      </div>
    </div>
  );
}
