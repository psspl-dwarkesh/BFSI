import { notFound } from 'next/navigation';
import { formatDateTime, getLocale } from '@/i18n';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { customerSettlement } from '@/server/read/customer';
import { Amount, Card, CardBody, CardHeader, EmptyState, KeyValue, LineItemTable, PageHeader } from '@/ui';

export default async function SettlementPage({ params }: { params: Promise<{ claimNo: string }> }) {
  const [{ claimNo }, actor, locale] = await Promise.all([params, requirePortal('customer'), getLocale()]);
  const record = await read((db, at) => customerSettlement(db, actor, claimNo, at.toISOString()));
  if (!record) notFound();
  const hi = locale === 'hi';
  const title = hi ? 'निपटान विवरण' : 'Settlement statement';
  const outcome = record.decision;
  const bill = hi ? 'बिल का मदवार विवरण' : 'Itemised bill';
  // An accepted working assessment must not be disclosed before an outward decision.
  const showLines = outcome && ['approved', 'partly_approved', 'overturned'].includes(outcome.outcome);
  return (
    <div className="pg">
      <PageHeader title={title} breadcrumbs={[{ label: claimNo, href: `/c/claims/${claimNo}` }, { label: title }]} />
      {outcome ? (
        <Card>
          <CardHeader title={hi ? 'दर्ज निर्णय' : 'Recorded decision'} subtitle={outcome.decisionNo} />
          <CardBody>
            <KeyValue columns={2} items={[
              { label: hi ? 'निर्णय की तारीख' : 'Decision date', value: formatDateTime(outcome.decidedAt, locale) },
              { label: hi ? 'स्वीकृत राशि' : 'Approved amount', value: <Amount paise={outcome.amountPaise} locale={locale} /> },
            ]} />
          </CardBody>
        </Card>
      ) : <EmptyState title={hi ? 'निपटान अभी उपलब्ध नहीं' : 'Settlement is pending'} icon="receipt" />}
      {showLines && record.lines.length ? (
        <Card>
          <CardHeader title={bill} />
          <LineItemTable locale={locale} caption={bill} captionHidden items={record.lines.map((line) => ({
            ...line, deductedPaise: line.deductionPaise, reason: line.explanation,
            clause: line.clause ? { label: line.clause } : undefined,
          }))} />
        </Card>
      ) : null}
      {record.payments.some((p) => p.status === 'confirmed') ? (
        <Card>
          <CardHeader title={hi ? 'भुगतान' : 'Confirmed payments'} />
          <CardBody>
            <ul className="pg-list pg-list--divided" role="list">
              {record.payments.filter((p) => p.status === 'confirmed').map((p) => (
                <li key={p.paymentNo} className="pg-cluster pg-cluster--between">
                  <span>{p.bankRef ?? p.paymentNo}{p.settledAt ? ` · ${formatDateTime(p.settledAt, locale)}` : ''}</span><Amount paise={p.amountPaise} locale={locale} />
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}
