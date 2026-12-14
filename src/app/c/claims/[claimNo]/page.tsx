import Link from 'next/link';
import { notFound } from 'next/navigation';
import { formatDate, formatDateTime, getDictionary, getLocale } from '@/i18n';
import { clockOffsetMs } from '@/server/clock';
import { read } from '@/server/command';
import type { ClaimStatus } from '@/server/core/types';
import { requirePortal } from '@/server/portal';
import { customerClaim } from '@/server/read/customer';
import { customerClaimExtra } from '@/server/read/customer-overview';
import { Alert, Amount, ButtonLink, Card, CardBody, CardHeader, ClaimStatusChip, EmptyState, Icon, KeyValue, PageHeader, PromiseClock, StatTile, StatusChip, Timeline } from '@/ui';
import { slaLabel } from '@/app/_shell/sla-labels';
import { billView } from '@/server/domain/claims/bill-entry';
import { motorOfferView } from '@/server/domain/claims/motor';
import { localTitle } from '@/app/c/_components/page-title';
import { WithdrawClaim } from './WithdrawClaim';
import { CashOfferCard } from './CashOfferCard';

export const generateMetadata = async ({ params }: { params: Promise<{ claimNo: string }> }) =>
  localTitle('Claim', 'क्लेम', (await params).claimNo);

export default async function ClaimPage({ params }: { params: Promise<{ claimNo: string }> }) {
  const [{ claimNo }, actor, locale] = await Promise.all([params, requirePortal('customer'), getLocale()]);
  const { claim, extra, bill, offer } = await read(async (db, at) => {
    const partyId = actor.partyId ?? '';
    const [claim, extra, bill, offer] = await Promise.all([
      customerClaim(db, actor, claimNo, at.toISOString()), customerClaimExtra(db, actor, claimNo),
      billView(db, claimNo, { partyId }), motorOfferView(db, at, claimNo, { partyId }),
    ]);
    return { claim, extra, bill, offer };
  });
  if (!claim) notFound();
  const offset = await clockOffsetMs();
  const hi = locale === 'hi';
  const claims = hi ? 'क्लेम' : 'Claims';
  const timeline = hi ? 'क्लेम का इतिहास' : 'Claim timeline';
  const labels = getDictionary(locale).claimStatus;
  const path = `/c/claims/${claimNo}`;
  const typeLabel = claim.line === 'health' ? (hi ? 'स्वास्थ्य' : 'Health') : (hi ? 'मोटर' : 'Motor');
  return (
    <div className="pg">
      <PageHeader
        title={claimNo} status={<ClaimStatusChip status={claim.status} locale={locale} />}
        subtitle={`${typeLabel}${extra ? ` · ${extra.plan}` : ''}`}
        breadcrumbs={[{ label: claims, href: '/c/claims' }, { label: claimNo }]}
        actions={<ButtonLink href={`${path}/documents`} icon="upload">{hi ? 'दस्तावेज़' : 'Documents'}</ButtonLink>}
      />
      {claim.openQuery ? (
        <Alert tone="warning" title={hi ? 'आपके दस्तावेज़ चाहिए' : 'Documents are needed to continue'} actions={<ButtonLink href={`${path}/documents`} size="sm" variant="secondary">{hi ? 'अपलोड करें' : 'Upload now'}</ButtonLink>}>
          {claim.openQuery.deadlineAt ? <p>{hi ? 'इस समय तक भेजें' : 'Send by'} {formatDateTime(claim.openQuery.deadlineAt, locale)}</p> : null}
          <ul>{claim.openQuery.items.map((item, i) => <li key={i}>{hi && item.labelHi ? item.labelHi : item.label}</li>)}</ul>
        </Alert>
      ) : null}

      <section className="cp-kpis" aria-label={hi ? 'मुख्य आँकड़े' : 'Key figures'}>
        <StatTile icon="rupee" label={hi ? 'क्लेम राशि' : 'Claimed amount'} value={claim.claimedPaise !== null ? <Amount paise={claim.claimedPaise} locale={locale} size="lg" /> : (hi ? 'तय नहीं' : 'Not set')} />
        <StatTile icon="paperclip" label={hi ? 'दस्तावेज़' : 'Documents'} value={extra?.documentCount ?? 0} href={`${path}/documents`} />
        <StatTile icon="check-circle" label={hi ? 'अब तक भुगतान' : 'Paid so far'} value={<Amount paise={extra?.paidPaise ?? 0} locale={locale} size="lg" />} />
      </section>

      <div className="cp-cols cp-cols--stack">
        <div className="pg-stack pg-stack--loose">
          {offer && offer.state.kind !== 'none' ? (
            <CashOfferCard claimNo={claimNo} locale={locale} kind={offer.state.kind} reason={offer.state.reason}
              amountPaise={offer.state.offer?.amountPaise ?? null} validUntil={offer.state.offer?.validUntil ?? null}
              canAccept={offer.state.canAccept} canDecline={offer.state.canDecline} />
          ) : null}
          {bill && bill.claimType === 'reimbursement' ? (
            <Card>
              <CardHeader title={hi ? 'बिल का ब्यौरा' : 'Bill break-up'} icon="receipt"
                actions={bill.breakup?.confirmedBy ? <StatusChip tone="good" size="sm">{hi ? 'जाँचा गया' : 'Checked'}</StatusChip>
                  : bill.breakup?.lines.length ? <StatusChip tone="info" size="sm">{hi ? 'जाँच बाकी' : 'Awaiting check'}</StatusChip> : undefined} />
              <CardBody className="pg-stack pg-stack--tight">
                {bill.breakup?.lines.length ? (
                  <p>{hi ? `${bill.breakup.lines.length} पंक्तियाँ, कुल ` : `${bill.breakup.lines.length} lines, total `}<Amount paise={bill.totalPaise} locale={locale} strong /></p>
                ) : (
                  <p className="pg-muted">{bill.hasFinalBill
                    ? (hi ? 'अपने अंतिम बिल की पंक्तियाँ भरें। यह ज़रूरी नहीं, पर इससे निपटान जल्दी होता है।' : 'Enter the lines of your final bill. It is optional, but it helps us settle faster.')
                    : (hi ? 'अंतिम अस्पताल बिल अपलोड करने के बाद आप उसकी पंक्तियाँ भर सकते हैं। इससे निपटान जल्दी होता है।' : 'After you upload the final hospital bill, you can enter its lines. It helps us settle faster.')}</p>
                )}
                {bill.mismatches.length && !bill.breakup?.confirmedBy ? <p className="pg-small pg-muted">{hi ? 'पंक्तियों का जोड़ क्लेम राशि से अलग है। हमारी टीम इसे देखेगी।' : 'The lines total differs from the claimed amount. Our team will look at it.'}</p> : null}
                <div className="pg-actions">
                  {bill.hasFinalBill || bill.breakup ? (
                    <ButtonLink href={`${path}/bill`} size="sm" variant={bill.breakup?.lines.length ? 'secondary' : 'primary'} icon={bill.breakup?.lines.length ? 'eye' : 'edit'}>
                      {bill.breakup?.lines.length ? (bill.customerCanEdit ? (hi ? 'देखें या बदलें' : 'View or change') : (hi ? 'देखें' : 'View')) : (hi ? 'बिल का ब्यौरा भरें' : 'Add the bill break-up')}
                    </ButtonLink>
                  ) : <ButtonLink href={`${path}/documents`} size="sm" variant="secondary" icon="upload">{hi ? 'अंतिम बिल अपलोड करें' : 'Upload the final bill'}</ButtonLink>}
                </div>
              </CardBody>
            </Card>
          ) : null}
          <Card>
            <CardHeader title={hi ? 'वर्तमान स्थिति' : 'Current stage'} icon="activity" />
            <CardBody className="pg-stack">
              <KeyValue columns={2} items={[
                { label: hi ? 'पॉलिसी' : 'Policy', value: <Link href={`/c/policies/${claim.policyNo}`}>{claim.policyNo}</Link> },
                { label: hi ? 'क्लेम किसके पास है' : 'Claim with', value: claim.holder ?? (hi ? 'हमारी क्लेम टीम' : 'Our claims team') },
                ...(claim.claimedPaise !== null ? [{ label: hi ? 'क्लेम राशि' : 'Claimed amount', value: <Amount paise={claim.claimedPaise} locale={locale} /> }] : []),
                ...(claim.reportedAt ? [{ label: hi ? 'दर्ज किया गया' : 'Reported', value: formatDateTime(claim.reportedAt, locale) }] : []),
              ]} />
              {claim.slaStartedAt && claim.slaDueAt ? (
                <PromiseClock startedAt={claim.slaStartedAt} dueAt={claim.slaDueAt} pausedAt={claim.slaPausedAt} label={slaLabel(claim.slaLabel, locale)} serverNowOffsetMs={offset} reassure locale={locale} />
              ) : null}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={timeline} icon="history" />
            <CardBody>
              {claim.timeline.length ? (
                <Timeline label={timeline} locale={locale} items={claim.timeline.map((item, i) => ({
                  id: item.id, at: item.at, title: labels[item.status as ClaimStatus] ?? (hi ? 'अपडेट' : 'Claim updated'),
                  state: i === claim.timeline.length - 1 ? 'current' : 'done',
                }))} />
              ) : <EmptyState title={hi ? 'अभी कोई अपडेट नहीं' : 'No updates yet'} compact />}
            </CardBody>
          </Card>
        </div>

        <aside className="cp-side">
          {claim.incidentAt || claim.place || claim.description ? (
            <Card>
              <CardHeader title={hi ? 'घटना का विवरण' : 'What happened'} icon="file-text" level={3} />
              <CardBody className="pg-stack">
                <dl className="cp-facts">
                  {claim.incidentAt ? <div><dt>{hi ? 'घटना की तारीख' : 'Date of incident'}</dt><dd>{formatDate(claim.incidentAt, locale)}</dd></div> : null}
                  {claim.place ? <div><dt>{hi ? 'स्थान' : 'Place'}</dt><dd>{claim.place}</dd></div> : null}
                </dl>
                {claim.description ? <p className="pg-muted">{claim.description}</p> : null}
              </CardBody>
            </Card>
          ) : null}
          <Card>
            <CardHeader title={hi ? 'इस क्लेम के पेज' : 'More on this claim'} icon="layers" level={3} />
            <CardBody>
              <ul className="cp-quick" role="list">
                <li><Link href={`${path}/documents`} className="cp-quick__item"><span className="cp-quick__icon"><Icon name="paperclip" size={18} /></span><span className="cp-quick__text"><span className="cp-quick__label">{hi ? 'दस्तावेज़' : 'Documents'}</span><span className="cp-quick__hint">{hi ? 'अपलोड और स्थिति' : 'Upload and check status'}</span></span></Link></li>
                {bill && bill.claimType === 'reimbursement' ? <li><Link href={`${path}/bill`} className="cp-quick__item"><span className="cp-quick__icon"><Icon name="receipt" size={18} /></span><span className="cp-quick__text"><span className="cp-quick__label">{hi ? 'बिल का ब्यौरा' : 'Bill break-up'}</span><span className="cp-quick__hint">{hi ? 'अंतिम बिल की पंक्तियाँ' : 'Lines of the final bill'}</span></span></Link></li> : null}
                {claim.hasCoverage ? <li><Link href={`${path}/coverage`} className="cp-quick__item"><span className="cp-quick__icon"><Icon name="shield-check" size={18} /></span><span className="cp-quick__text"><span className="cp-quick__label">{hi ? 'कवर की जाँच' : 'Coverage'}</span><span className="cp-quick__hint">{hi ? 'कौन-सी शर्तें जाँची गईं' : 'Which rules were checked'}</span></span></Link></li> : null}
                {claim.hasSettlement ? <li><Link href={`${path}/settlement`} className="cp-quick__item"><span className="cp-quick__icon"><Icon name="receipt" size={18} /></span><span className="cp-quick__text"><span className="cp-quick__label">{hi ? 'निपटान' : 'Settlement'}</span><span className="cp-quick__hint">{hi ? 'राशि और कटौतियाँ' : 'Amounts and deductions'}</span></span></Link></li> : null}
              </ul>
            </CardBody>
          </Card>
          <Card tone="muted">
            <CardHeader title={hi ? 'कुछ ठीक नहीं लगा?' : 'Something not right?'} icon="help" level={3} />
            <CardBody className="pg-stack">
              <p className="pg-muted">{hi ? 'सहायक से पूछें या शिकायत दर्ज करें। हम जवाब देंगे।' : 'Ask the assistant or raise a complaint. We will reply.'}</p>
              <div className="pg-actions">
                <ButtonLink href="/c/assistant" size="sm" variant="secondary" icon="sparkle">{hi ? 'सहायक से पूछें' : 'Ask the assistant'}</ButtonLink>
                <ButtonLink href="/c/grievances" size="sm" variant="ghost" icon="gavel">{hi ? 'शिकायत' : 'Complaint'}</ButtonLink>
              </div>
              {['registered', 'documents_pending', 'under_validation', 'under_assessment'].includes(claim.status) ? <WithdrawClaim claimNo={claimNo} locale={locale} /> : null}
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
