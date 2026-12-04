import Link from 'next/link';
import { notFound } from 'next/navigation';
import { formatDateTime, getDictionary, getLocale } from '@/i18n';
import { clockOffsetMs } from '@/server/clock';
import { read } from '@/server/command';
import type { ClaimStatus } from '@/server/core/types';
import { requirePortal } from '@/server/portal';
import { customerClaim } from '@/server/read/customer';
import { Alert, Amount, ButtonLink, Card, CardBody, CardHeader, ClaimStatusChip, EmptyState, KeyValue, PageHeader, PromiseClock, Timeline } from '@/ui';
import { slaLabel } from '@/app/_shell/sla-labels';

export default async function ClaimPage({ params }: { params: Promise<{ claimNo: string }> }) {
  const [{ claimNo }, actor, locale] = await Promise.all([params, requirePortal('customer'), getLocale()]);
  const claim = await read((db, at) => customerClaim(db, actor, claimNo, at.toISOString()));
  if (!claim) notFound();
  const offset = await clockOffsetMs();
  const hi = locale === 'hi';
  const claims = hi ? 'क्लेम' : 'Claims';
  const timeline = hi ? 'क्लेम का इतिहास' : 'Claim timeline';
  const labels = getDictionary(locale).claimStatus;
  const path = `/c/claims/${claimNo}`;
  return (
    <div className="pg">
      <PageHeader title={claimNo} status={<ClaimStatusChip status={claim.status} locale={locale} />} breadcrumbs={[{ label: claims, href: '/c/claims' }, { label: claimNo }]} />
      <div className="pg-actions">
        <ButtonLink href={`${path}/documents`}>{hi ? 'दस्तावेज़' : 'Documents'}</ButtonLink>
        {claim.hasCoverage ? <ButtonLink href={`${path}/coverage`}>{hi ? 'कवर की जाँच' : 'Coverage'}</ButtonLink> : null}
        {claim.hasSettlement ? <ButtonLink href={`${path}/settlement`}>{hi ? 'निपटान' : 'Settlement'}</ButtonLink> : null}
      </div>
      {claim.openQuery ? (
        <Alert tone="warning" title={hi ? 'आपके दस्तावेज़ चाहिए' : 'Documents are needed to continue'}>
          {claim.openQuery.deadlineAt ? <p>{hi ? 'इस समय तक भेजें' : 'Send by'} {formatDateTime(claim.openQuery.deadlineAt, locale)}</p> : null}
          <ul>{claim.openQuery.items.map((item, i) => <li key={i}>{item.label}</li>)}</ul>
        </Alert>
      ) : null}
      <Card>
        <CardHeader title={hi ? 'वर्तमान स्थिति' : 'Current stage'} />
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
        <CardHeader title={timeline} />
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
  );
}
