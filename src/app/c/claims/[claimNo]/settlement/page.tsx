import Link from 'next/link';
import { notFound } from 'next/navigation';
import { formatDateTime, getLocale } from '@/i18n';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { customerSettlement } from '@/server/read/customer';
import { Amount, ButtonLink, Card, CardBody, CardHeader, EmptyState, Icon, KeyValue, LineItemTable, PageHeader, StatTile } from '@/ui';
import { localTitle } from '@/app/c/_components/page-title';

export const generateMetadata = async ({ params }: { params: Promise<{ claimNo: string }> }) =>
  localTitle('Settlement statement', 'निपटान विवरण', (await params).claimNo);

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
  const confirmed = record.payments.filter((p) => p.status === 'confirmed');
  const paid = confirmed.reduce((n, p) => n + p.amountPaise + p.interestPaise, 0);
  const claimed = showLines && record.assessment ? record.assessment.totalClaimedPaise : null;
  const payable = showLines && record.assessment ? record.assessment.totalPayablePaise : null;
  return (
    <div className="pg">
      <PageHeader title={title} subtitle={hi ? 'क्या मंज़ूर हुआ, क्या कटा और पैसा कहाँ पहुँचा।' : 'What was approved, what was deducted and where the money went.'} breadcrumbs={[{ label: claimNo, href: `/c/claims/${claimNo}` }, { label: title }]} />
      {outcome ? (
        <section className="cp-kpis" aria-label={hi ? 'सारांश' : 'Summary'}>
          {claimed !== null ? <StatTile icon="file-text" label={hi ? 'क्लेम की गई राशि' : 'Claimed'} value={<Amount paise={claimed} locale={locale} size="lg" />} /> : null}
          <StatTile icon="check-circle" tone="good" label={hi ? 'स्वीकृत राशि' : 'Approved'} value={<Amount paise={outcome.amountPaise} locale={locale} size="lg" />} />
          {claimed !== null && payable !== null ? <StatTile icon="minus" label={hi ? 'कुल कटौती' : 'Total deducted'} value={<Amount paise={Math.max(0, claimed - payable)} locale={locale} size="lg" variant="deduction" />} /> : null}
          <StatTile icon="bank" label={hi ? 'अब तक भुगतान' : 'Paid so far'} value={<Amount paise={paid} locale={locale} size="lg" />} />
        </section>
      ) : null}
      <div className="cp-cols">
        <div className="pg-stack pg-stack--loose">
          {outcome ? (
            <Card>
              <CardHeader title={hi ? 'दर्ज निर्णय' : 'Recorded decision'} subtitle={outcome.decisionNo} icon="gavel" />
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
              <CardHeader title={bill} icon="receipt" />
              <LineItemTable locale={locale} caption={bill} captionHidden items={record.lines.map((line) => ({
                ...line, deductedPaise: line.deductionPaise, reason: line.explanation,
                clause: line.clause ? { label: line.clause } : undefined,
              }))} />
            </Card>
          ) : null}
        </div>
        <aside className="cp-side">
          <Card>
            <CardHeader title={hi ? 'भुगतान' : 'Confirmed payments'} icon="bank" level={3} />
            <CardBody>
              {confirmed.length ? (
                <ul className="pg-list pg-list--divided" role="list">
                  {confirmed.map((p) => (
                    <li key={p.paymentNo} className="pg-cluster pg-cluster--between">
                      <span className="pg-stack pg-stack--tight"><span>{p.bankRef ?? p.paymentNo}</span>{p.settledAt ? <span className="pg-small pg-muted">{formatDateTime(p.settledAt, locale)}</span> : null}</span>
                      <Amount paise={p.amountPaise} locale={locale} />
                    </li>
                  ))}
                </ul>
              ) : <EmptyState compact title={hi ? 'अभी कोई भुगतान नहीं' : 'No payment confirmed yet'} body={hi ? 'भुगतान होते ही वह यहाँ दिखेगा।' : 'It shows here as soon as money is sent.'} icon="bank" headingLevel={4} />}
            </CardBody>
          </Card>
          <Card tone="muted">
            <CardHeader title={hi ? 'निर्णय से असहमत?' : 'Disagree with a line?'} icon="help" level={3} />
            <CardBody className="pg-stack">
              <p className="pg-muted">{hi ? 'हर कटौती के साथ पॉलिसी की धारा दी गई है। सवाल हो तो हमें बताएँ।' : 'Every deduction names the policy clause behind it. If something looks wrong, tell us.'}</p>
              <div className="pg-actions">
                <ButtonLink href="/c/grievances" size="sm" variant="secondary" icon="gavel">{hi ? 'शिकायत दर्ज करें' : 'Raise a complaint'}</ButtonLink>
                <ButtonLink href="/c/payments" size="sm" variant="ghost" icon="bank">{hi ? 'भुगतान देखें' : 'All payments'}</ButtonLink>
              </div>
            </CardBody>
          </Card>
          <Card>
            <CardBody>
              <ul className="cp-quick" role="list">
                <li><Link className="cp-quick__item" href={`/c/claims/${claimNo}`}><span className="cp-quick__icon"><Icon name="arrow-left" size={18} /></span><span className="cp-quick__text"><span className="cp-quick__label">{hi ? 'क्लेम पर लौटें' : 'Back to claim'}</span></span></Link></li>
              </ul>
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
