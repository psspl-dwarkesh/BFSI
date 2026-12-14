// O8 · Payment operations: outgoing payments with their status and actions, and open reconciliation breaks.
// Releasing, confirming, failing and reissuing are finance officer actions; the creator of a payment never releases it.
import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate, formatDateTime } from '@/i18n';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { opsPayments } from '@/server/read/ops';
import { Amount, Card, CardBody, CardHeader, DataTable, EmptyState, PageHeader, StatusChip, type DataTableColumn } from '@/ui';
import { PAYMENT_STATUS_LABELS, RECON_BREAK_LABELS, titleCase } from '../labels';
import { PaymentRowActions, ResolveBreakForm } from './PaymentActions';

export const metadata: Metadata = { title: 'Payment operations' };
export const dynamic = 'force-dynamic';

const STATUS_TONE: Record<string, 'good' | 'warning' | 'critical' | 'info' | 'neutral'> = {
  confirmed: 'good', instructed: 'info', awaiting_release: 'warning', failed: 'critical', returned: 'critical', unknown: 'warning', reissued: 'neutral',
};

export default async function OpsPaymentsPage() {
  const actor = await requirePageRole('ops', 'finance_officer', 'claims_manager');
  const isFinance = actor.roles.includes('finance_officer');
  const { payments, reconBreaks } = await read((db) => opsPayments(db));

  const paymentCols: DataTableColumn<(typeof payments)[number]>[] = [
    { key: 'paymentNo', header: 'Payment', rowHeader: true, render: (p) => <span className="pg-num">{p.paymentNo}</span> },
    { key: 'claimNo', header: 'Claim', render: (p) => (p.claimNo ? <Link href={`/ops/claims/${p.claimNo}`} className="pg-num">{p.claimNo}</Link> : <span className="pg-muted">—</span>) },
    { key: 'payeeLabel', header: 'Payee', hideBelow: 'md', render: (p) => p.payeeLabel },
    { key: 'rail', header: 'Rail', hideBelow: 'md', render: (p) => p.rail.toUpperCase() },
    { key: 'amount', header: 'Amount', align: 'end', render: (p) => <Amount paise={p.amountPaise} /> },
    { key: 'status', header: 'Status', render: (p) => <StatusChip tone={STATUS_TONE[p.status] ?? 'neutral'} size="sm">{PAYMENT_STATUS_LABELS[p.status] ?? p.status}</StatusChip> },
    { key: 'ref', header: 'Bank ref', hideBelow: 'sm', render: (p) => (p.bankRef ? <span className="mono pg-small">{p.bankRef}</span> : (p.failureReason ? <span className="pg-small pg-muted">{p.failureReason}</span> : '—')) },
    { key: 'when', header: 'Created', align: 'end', hideBelow: 'md', render: (p) => formatDate(p.createdAt) },
    { key: 'action', header: 'Action', render: (p) => (isFinance ? <PaymentRowActions paymentNo={p.paymentNo} status={p.status} createdByMe={p.createdById === actor.id} /> : <span className="pg-muted pg-small">Finance acts</span>) },
  ];

  return (
    <div className="pg">
      <PageHeader title="Payment operations" subtitle="Settlement payouts and any reconciliation breaks. A failed or returned payment is reissued here and released by a second finance officer." />

      <div className="ops-split">
      <Card>
        <CardHeader title="Payments" icon="bank" />
        <CardBody>
          <DataTable caption="Payments" captionHidden rowKey={(p) => p.paymentNo} rows={payments}
            empty={<EmptyState title="No payments yet" icon="bank" compact />} columns={paymentCols} />
        </CardBody>
      </Card>

        <div className="ops-side">
        <Card>
          <CardHeader title="Reconciliation breaks" icon="scale" subtitle="Bank file vs instructions" />
          <CardBody>
            {reconBreaks.length ? (
              <ul className="pg-list pg-list--divided" role="list">
                {reconBreaks.map((rb) => (
                  <li key={rb.id} className="pg-stack pg-stack--tight">
                    <div className="pg-cluster pg-cluster--between">
                      <span>{RECON_BREAK_LABELS[rb.kind] ?? titleCase(rb.kind)}</span>
                      <Amount paise={rb.amountPaise} />
                    </div>
                    <span className="pg-small pg-muted">{rb.paymentNo ? `${rb.paymentNo} · ` : ''}opened {formatDateTime(rb.openedAt)}</span>
                    {isFinance ? <ResolveBreakForm breakId={rb.id} /> : null}
                  </li>
                ))}
              </ul>
            ) : <EmptyState title="No open breaks" body="Every instruction matched the bank file." compact icon="check-circle" />}
          </CardBody>
        </Card>
        </div>
      </div>
    </div>
  );
}
