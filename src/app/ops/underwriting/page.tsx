// Underwriting queue for new-business applications (customer Plans). The acceptance rules can accept a clean
// application or refer it, but they never decline: a referred application waits here for an underwriter to accept it
// (with or without a premium loading) or decline it with a reason. Underwriters only; reads one query, no writes.
import type { Metadata } from 'next';
import Link from 'next/link';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { underwritingQueue } from '@/server/read/plans';
import { formatINR } from '@/server/core/money';
import { formatDate } from '@/i18n';
import { Card, CardBody, CardHeader, EmptyState, PageHeader, StatusChip } from '@/ui';

export const metadata: Metadata = { title: 'Underwriting' };
export const dynamic = 'force-dynamic';

export default async function UnderwritingQueuePage() {
  const actor = await requirePageRole('ops', 'underwriter');
  const { items, nowMs } = await read(async (db, now) => ({ items: await underwritingQueue(db, actor), nowMs: now.getTime() }));

  return (
    <div className="pg">
      <PageHeader
        title="Underwriting"
        subtitle="Applications the acceptance rules referred for a person to decide. The rules never decline: you accept, add a loading, or decline with a reason the customer is sent."
        meta={[`${items.length} waiting`]}
      />
      <Card>
        <CardHeader title="Referred applications" icon="inbox" subtitle="Oldest first. You see only lines you underwrite, and never an applicant you are connected to." />
        <CardBody>
          {items.length ? (
            <ul className="pg-list pg-list--divided" role="list">
              {items.map((it) => {
                const overdue = it.dueAt ? Date.parse(it.dueAt) < nowMs : false;
                return (
                  <li key={it.proposalNo} className="pg-stack pg-stack--tight">
                    <div className="pg-cluster pg-cluster--between">
                      <span>
                        <Link href={`/ops/underwriting/${it.proposalNo}`} className="pg-num">{it.proposalNo}</Link>{' '}
                        <span className="pg-muted">· {it.planName}</span>
                      </span>
                      {it.dueAt
                        ? <StatusChip tone={overdue ? 'critical' : 'info'} size="sm" icon="clock">{overdue ? 'Deadline passed' : `Due ${formatDate(it.dueAt)}`}</StatusChip>
                        : null}
                    </div>
                    <p className="pg-small">{it.customer} · {it.line === 'health' ? 'Health' : 'Motor'}{it.totalPaise !== null ? ` · ${formatINR(it.totalPaise)} a year` : ''}{it.referredAt ? ` · Referred ${formatDate(it.referredAt)}` : ''}</p>
                    {it.reasons.length ? (
                      <ul className="pg-list" role="list" aria-label={`Why ${it.proposalNo} was referred`}>
                        {it.reasons.map((r) => <li key={r.code} className="pg-small pg-muted">{r.text.en}</li>)}
                      </ul>
                    ) : null}
                    <p><Link href={`/ops/underwriting/${it.proposalNo}`} className="pg-small">Open and decide</Link></p>
                  </li>
                );
              })}
            </ul>
          ) : <EmptyState title="Nothing waiting" body="A referred application appears here until an underwriter decides it." icon="inbox" compact />}
        </CardBody>
      </Card>
    </div>
  );
}
