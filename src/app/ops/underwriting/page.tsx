// Underwriting queue: new-business applications (customer Plans) and renewals the renewal rules referred. The rules
// can accept a clean case or refer it, but they never decline or load: a referred case waits here for an underwriter
// to accept it (with or without a premium loading) or decline it with a reason the customer is sent. Underwriters only.
import type { Metadata } from 'next';
import Link from 'next/link';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { underwritingQueue } from '@/server/read/plans';
import { opsRenewalReferrals } from '@/server/read/ops';
import { referralReasonCodes } from '@/server/domain/renewals/referrals';
import { formatINR } from '@/server/core/money';
import { RENEWAL_STATUS_LABELS } from '@/server/core/types';
import { formatDate } from '@/i18n';
import { Card, CardBody, CardHeader, EmptyState, PageHeader, StatusChip } from '@/ui';
import { RenewalReferralForm } from './RenewalReferralForm';

export const metadata: Metadata = { title: 'Underwriting' };
export const dynamic = 'force-dynamic';

export default async function UnderwritingQueuePage() {
  const actor = await requirePageRole('ops', 'underwriter');
  const { items, referrals, nowMs } = await read(async (db, now) => ({
    items: await underwritingQueue(db, actor),
    referrals: await opsRenewalReferrals(db, actor),
    nowMs: now.getTime(),
  }));

  return (
    <div className="pg">
      <PageHeader
        title="Underwriting"
        subtitle="Applications and renewals the rules referred for a person to decide. The rules never decline: you accept, add a loading, or decline with a reason the customer is sent."
        meta={[`${items.length + referrals.length} waiting`]}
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

      <Card>
        <CardHeader title="Referred renewals" icon="refresh" subtitle="Renewals the renewal rules could not price on their own. Earliest deadline first, within your lines and regions." />
        <CardBody>
          {referrals.length ? (
            <ul className="pg-list pg-list--divided" role="list">
              {referrals.map((rf) => {
                const overdue = Date.parse(rf.dueAt) < nowMs;
                return (
                  <li key={rf.id} className="pg-stack pg-stack--tight">
                    <div className="pg-cluster pg-cluster--between">
                      <span><strong className="pg-num">{rf.renewalNo}</strong> <span className="pg-muted">· policy</span> <span className="pg-num">{rf.policyNo}</span></span>
                      <StatusChip tone={overdue ? 'critical' : 'info'} size="sm" icon="clock">{overdue ? 'Deadline passed' : `Decide by ${formatDate(rf.dueAt)}`}</StatusChip>
                    </div>
                    <p className="pg-small">{rf.partyName} · {rf.line === 'health' ? 'Health' : 'Motor'}{rf.isGroup ? ' group' : ''} · renewal due {formatDate(rf.dueDate)} · {RENEWAL_STATUS_LABELS[rf.status] ?? rf.status}</p>
                    {rf.reasons.length ? (
                      <ul className="pg-list" role="list" aria-label={`Why ${rf.renewalNo} was referred`}>
                        {rf.reasons.map((reason, i) => <li key={i} className="pg-small pg-muted">{reason}</li>)}
                      </ul>
                    ) : null}
                    <RenewalReferralForm
                      referralId={rf.id}
                      loadingCodes={referralReasonCodes('loading', rf.line, rf.isGroup)}
                      declineCodes={referralReasonCodes('decline', rf.line, rf.isGroup)}
                      canDecline={rf.status === 'referred'}
                    />
                  </li>
                );
              })}
            </ul>
          ) : <EmptyState title="No renewals waiting" body="A renewal the rules refer appears here until an underwriter decides it." icon="refresh" compact />}
        </CardBody>
      </Card>
    </div>
  );
}
