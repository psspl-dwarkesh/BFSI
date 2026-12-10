// One referred application for an underwriter to decide. Shows what the customer declared, why the rules referred it,
// and the standard quote, then the accept or decline form. Underwriters only; the write happens in the server action.
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { underwritingProposal } from '@/server/read/plans';
import { HEALTH_QUESTIONS, MOTOR_QUESTIONS } from '@/server/domain/sales/underwriting';
import { formatINR } from '@/server/core/money';
import { formatDate } from '@/i18n';
import { Card, CardBody, CardHeader, PageHeader, StatusChip } from '@/ui';
import { DecideForm } from '../DecideForm';

export const metadata: Metadata = { title: 'Underwriting' };
export const dynamic = 'force-dynamic';

const ANSWER = (v: string) => (v === 'yes' ? 'Yes' : v === 'no' ? 'No' : v);

export default async function UnderwritingProposalPage({ params }: { params: Promise<{ proposalNo: string }> }) {
  const { proposalNo } = await params;
  const actor = await requirePageRole('ops', 'underwriter');
  const p = await read((db, now) => underwritingProposal(db, actor, proposalNo, now));
  if (!p) notFound();

  const decided = p.status !== 'referred';
  const health = p.declarations?.line === 'health' ? p.declarations.health : null;
  const motor = p.declarations?.line === 'motor' ? p.declarations.motor : null;

  return (
    <div className="pg">
      <PageHeader
        title={p.planName.en}
        subtitle={`${p.customer} · ${p.line === 'health' ? 'Health' : 'Motor'} · Application ${p.proposalNo}`}
        actions={<Link href="/ops/underwriting" className="pg-small">Back to the queue</Link>}
      />

      {decided ? (
        <Card><CardBody>
          <StatusChip tone={p.status === 'declined' ? 'critical' : 'good'} size="sm">
            {p.status === 'declined' ? 'Declined' : 'Accepted'}
          </StatusChip>
          {p.decision?.note ? <p className="pg-small" style={{ marginTop: 'var(--space-2)' }}>{p.decision.note}</p> : null}
        </CardBody></Card>
      ) : null}

      <div className="pg-grid pg-grid--two">
        <Card>
          <CardHeader title="Why it was referred" icon="flag"
            subtitle="The acceptance rules refer an application they cannot clear. They never decline." />
          <CardBody>
            {p.referral?.reasons.length ? (
              <ul className="pg-list pg-list--divided" role="list">
                {p.referral.reasons.map((r) => (
                  <li key={r.code} className="pg-stack pg-stack--tight">
                    <span className="pg-small">{r.text.en}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="pg-small pg-muted">No referral reasons recorded.</p>}
            {p.referral?.dueAt ? <p className="pg-small pg-muted" style={{ marginTop: 'var(--space-2)' }}>Decision due {formatDate(p.referral.dueAt)}.</p> : null}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="The standard quote" icon="rupee" subtitle="Priced on standard terms. Accepting with a loading reprices it." />
          <CardBody>
            {p.quote ? (
              <dl className="pg-defs">
                <div><dt>Cover</dt><dd>{formatINR(p.quote.coverPaise)}</dd></div>
                <div><dt>Premium before tax</dt><dd>{formatINR(p.quote.premiumPaise)}</dd></div>
                <div><dt>Tax ({p.quote.taxRatePercent}%)</dt><dd>{formatINR(p.quote.taxPaise)}</dd></div>
                <div><dt>Total a year</dt><dd><strong className="pg-num">{formatINR(p.quote.totalPaise)}</strong></dd></div>
              </dl>
            ) : <p className="pg-small pg-muted">No quote on file.</p>}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="What the customer declared" icon="clipboard" subtitle="Their own answers on the application." />
        <CardBody>
          {health ? (
            <ul className="pg-list pg-list--divided" role="list">
              {HEALTH_QUESTIONS.map((q) => (
                <li key={q.key} className="pg-cluster pg-cluster--between">
                  <span className="pg-small">{q.text.en}</span>
                  <StatusChip tone={health[q.key] === 'yes' ? 'warning' : 'neutral'} size="sm">{ANSWER(health[q.key])}</StatusChip>
                </li>
              ))}
              {health.memberConditions.length ? (
                <li className="pg-stack pg-stack--tight">
                  <span className="pg-small"><strong>What they told us</strong></span>
                  {health.memberConditions.map((c, i) => {
                    const who = p.members.find((m) => m.index === c.member);
                    return <span key={i} className="pg-small pg-muted">{who ? who.name : `Member ${c.member}`}: {c.text}</span>;
                  })}
                </li>
              ) : null}
            </ul>
          ) : null}
          {motor ? (
            <ul className="pg-list pg-list--divided" role="list">
              {MOTOR_QUESTIONS.map((q) => (
                <li key={q.key} className="pg-cluster pg-cluster--between">
                  <span className="pg-small">{q.text.en}</span>
                  <StatusChip tone={motor[q.key] === 'no' ? 'warning' : 'neutral'} size="sm">{ANSWER(motor[q.key])}</StatusChip>
                </li>
              ))}
            </ul>
          ) : null}
          {!health && !motor ? <p className="pg-small pg-muted">The customer has not answered the questions yet.</p> : null}
        </CardBody>
      </Card>

      {!decided ? (
        <Card>
          <CardHeader title="Your decision" icon="gavel" subtitle="Recorded against your name. A decline sends the reason to the customer." />
          <CardBody><DecideForm proposalNo={p.proposalNo} /></CardBody>
        </Card>
      ) : null}
    </div>
  );
}
