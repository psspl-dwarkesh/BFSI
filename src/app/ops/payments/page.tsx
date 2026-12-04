// O8 · Payment operations — batches, outgoing payments with status, and open reconciliation breaks.
import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate, formatDateTime } from '@/i18n';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { opsPayments } from '@/server/read/ops';
import { Amount, Card, CardBody, CardHeader, DataTable, EmptyState, PageHeader, StatTile, StatusChip, type DataTableColumn } from '@/ui';
import { PAYMENT_STATUS_LABELS, titleCase } from '../labels';
import { PaymentRowActions, ResolveBreakForm } from './PaymentActions';

export const metadata: Metadata = { title: 'Payment operations' };
export const dynamic = 'force-dynamic';

const STATUS_TONE: Record<string, 'good' | 'warning' | 'critical' | 'info' | 'neutral'> = {
  confirmed: 'good', instructed: 'info', awaiting_release: 'warning', failed: 'critical', returned: 'critical', unknown: 'warning', reissued: 'neutral',
};

export default async function OpsPaymentsPage() {
  const actor = await requirePageRole('ops', 'finance_officer', 'claims_manager');
  const { batches, payments, reconBreaks } = await read((db) => opsPayments(db));
  const inflight = payments.filter((p) => ['awaiting_release', 'instructed'].includes(p.status));
  const failed = payments.filter((p) => ['failed', 'returned'].includes(p.status));

  const paymentCols: DataTableColumn<(typeof payments)[number]>[] = [
    { key: 'paymentNo', header: 'Payment', rowHeader: true, render: (p) => <span className="pg-num">{p.paymentNo}</span> },
    { key: 'claimNo', header: 'Claim', render: (p) => (p.claimNo ? <Link href={`/ops/claims/${p.claimNo}`} className="pg-num">{p.claimNo}</Link> : <span className="pg-muted">—</span>) },
    { key: 'payeeLabel', header: 'Payee', hideBelow: 'md', render: (p) => p.payeeLabel },
    { key: 'rail', header: 'Rail', hideBelow: 'md', render: (p) => p.rail.toUpperCase() },
    { key: 'amount', header: 'Amount', align: 'end', render: (p) => <Amount paise={p.amountPaise} /> },
    { key: 'status', header: 'Status', render: (p) => <StatusChip tone={STATUS_TONE[p.status] ?? 'neutral'} size="sm">{PAYMENT_STATUS_LABELS[p.status] ?? p.status}</StatusChip> },
    { key: 'ref', header: 'Bank ref', hideBelow: 'sm', render: (p) => (p.bankRef ? <span className="mono pg-small">{p.bankRef}</span> : (p.failureReason ? <span className="pg-small pg-muted">{p.failureReason}</span> : '—')) },
    { key: 'when', header: 'Created', align: 'end', hideBelow: 'md', render: (p) => formatDate(p.createdAt) },
    { key: 'action', header: 'Action', render: (p) => <PaymentRowActions paymentNo={p.paymentNo} status={p.status} /> },
  ];

  return (
    <div className="pg">
      <PageHeader title="Payment operations" subtitle="Settlement payouts, their batches and any reconciliation breaks." />
      <div className="pg-grid">
        <StatTile label="In flight" value={inflight.length} tone={inflight.length ? 'info' : 'neutral'} icon="bank" />
        <StatTile label="Failed / returned" value={failed.length} tone={failed.length ? 'critical' : 'neutral'} icon="alert" />
        <StatTile label="Open recon breaks" value={reconBreaks.length} tone={reconBreaks.length ? 'warning' : 'neutral'} icon="scale" />
      </div>

      <Card>
        <CardHeader title="Payments" icon="bank" />
        <CardBody>
          <DataTable caption="Payments" captionHidden rowKey={(p) => p.paymentNo} rows={payments}
            empty={<EmptyState title="No payments yet" icon="bank" compact />} columns={paymentCols} />
        </CardBody>
      </Card>

      <div className="pg-grid pg-grid--wide">
        <Card>
          <CardHeader title="Batches" icon="layers" />
          <CardBody>
            {batches.length ? (
              <ul className="pg-list pg-list--divided" role="list">
                {batches.map((b) => (
                  <li key={b.batchNo} className="pg-cluster pg-cluster--between">
                    <span className="pg-num">{b.batchNo}</span>
                    <span className="pg-cluster">
                      <StatusChip tone={b.status === 'released' ? 'good' : b.status === 'blocked' ? 'critical' : 'warning'} size="sm">{titleCase(b.status)}</StatusChip>
                      <span className="pg-small pg-muted">{b.releasedAt ? `Released ${formatDate(b.releasedAt)}` : `Prepared ${formatDate(b.preparedAt)}`}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : <EmptyState title="No batches" compact icon="layers" />}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Reconciliation breaks" icon="scale" subtitle="Bank file vs instructions" />
          <CardBody>
            {reconBreaks.length ? (
              <ul className="pg-list pg-list--divided" role="list">
                {reconBreaks.map((rb) => (
                  <li key={rb.id} className="pg-stack pg-stack--tight">
                    <div className="pg-cluster pg-cluster--between">
                      <span>{titleCase(rb.kind)}</span>
                      <Amount paise={rb.amountPaise} />
                    </div>
                    <span className="pg-small pg-muted">{rb.paymentNo ? `${rb.paymentNo} · ` : ''}opened {formatDateTime(rb.openedAt)}</span>
                    <ResolveBreakForm breakId={rb.id} />
                  </li>
                ))}
              </ul>
            ) : <EmptyState title="No open breaks" body="Every instruction matched the bank file." compact icon="check-circle" />}
          </CardBody>
        </Card>
      </div>
      <p className="pg-sample">Synthetic demo data · payee names and references are invented for the demo.</p>
    </div>
  );
}
