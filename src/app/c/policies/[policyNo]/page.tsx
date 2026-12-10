import Link from 'next/link';
import { notFound } from 'next/navigation';
import { formatDate, getDictionary, getLocale } from '@/i18n';
import { read } from '@/server/command';
import type { ClaimStatus } from '@/server/core/types';
import { requirePortal } from '@/server/portal';
import { customerPolicy } from '@/server/read/customer';
import { customerPolicyActivity } from '@/server/read/customer-overview';
import { availableDocuments, loadPolicyDocumentData } from '@/server/documents/policy-documents';
import { PolicyDocuments } from '../../_components/PolicyDocuments';
import { Amount, Badge, ButtonLink, Card, CardBody, CardHeader, ClaimStatusChip, EmptyState, KeyValue, Meter, PageHeader, StatTile, StatusChip, type StatusTone } from '@/ui';
import { localTitle } from '@/app/c/_components/page-title';

const TONE: Record<string, StatusTone> = { active: 'good', grace: 'warning', lapsed: 'critical', renewed: 'info', expired: 'neutral', cancelled: 'neutral', ported_out: 'neutral' };

export const generateMetadata = async ({ params }: { params: Promise<{ policyNo: string }> }) =>
  localTitle('Policy', 'पॉलिसी', (await params).policyNo);

export default async function PolicyPage({ params }: { params: Promise<{ policyNo: string }> }) {
  const [{ policyNo }, actor, locale] = await Promise.all([params, requirePortal('customer'), getLocale()]);
  const { policy, activity, documents } = await read(async (db, at) => {
    const [policy, activity, docData] = await Promise.all([
      customerPolicy(db, actor, policyNo), customerPolicyActivity(db, actor, policyNo, at.toISOString()),
      actor.partyId ? loadPolicyDocumentData(db, actor.partyId, policyNo) : null,
    ]);
    return { policy, activity, documents: docData ? availableDocuments(docData) : [] };
  });
  if (!policy) notFound();
  const hi = locale === 'hi';
  const money = (paise: number) => <Amount paise={paise} locale={locale} />;
  const statusText: Record<string, string> = hi
    ? { active: 'सक्रिय', grace: 'ग्रेस अवधि में', lapsed: 'लैप्स', renewed: 'रिन्यू हुई', expired: 'समाप्त', cancelled: 'रद्द', ported_out: 'दूसरे बीमाकर्ता को गई' }
    : { active: 'Active', grace: 'In grace period', lapsed: 'Lapsed', renewed: 'Renewed', expired: 'Expired', cancelled: 'Cancelled', ported_out: 'Moved to another insurer' };
  const relation: Record<string, string> = hi ? { self: 'स्वयं', spouse: 'जीवनसाथी', son: 'पुत्र', daughter: 'पुत्री', father: 'पिता', mother: 'माता' } : { self: 'Self', spouse: 'Spouse', son: 'Son', daughter: 'Daughter', father: 'Father', mother: 'Mother' };
  const labels = getDictionary(locale).claimStatus;
  const pct = policy.sumInsuredPaise > 0 ? Math.min(100, Math.round((activity.paidPaise / policy.sumInsuredPaise) * 100)) : 0;
  const active = policy.status === 'active' || policy.status === 'grace';

  return (
    <div className="pg">
      <PageHeader
        title={policy.plan} subtitle={policyNo}
        status={<StatusChip tone={TONE[policy.status] ?? 'neutral'}>{statusText[policy.status] ?? policy.status}</StatusChip>}
        breadcrumbs={[{ label: hi ? 'पॉलिसियाँ' : 'Policies', href: '/c/policies' }, { label: policyNo }]}
        actions={active ? <ButtonLink href="/c/claims/new" icon="plus">{hi ? 'क्लेम शुरू करें' : 'Start a claim'}</ButtonLink> : undefined}
      />

      <section className="cp-kpis" aria-label={hi ? 'मुख्य आँकड़े' : 'Key figures'}>
        <StatTile icon="shield-check" label={hi ? 'बीमा राशि' : 'Sum insured'} value={<Amount paise={policy.sumInsuredPaise} locale={locale} size="lg" />} />
        <StatTile icon="rupee" label={hi ? 'प्रीमियम' : 'Premium'} value={<Amount paise={policy.premiumPaise} locale={locale} size="lg" />} />
        {policy.line === 'health'
          ? <StatTile icon="trend-up" label={hi ? 'संचित बोनस' : 'Cumulative bonus'} value={<Amount paise={policy.bonusPaise} locale={locale} size="lg" />} />
          : <StatTile icon="trend-up" label={hi ? 'नो-क्लेम बोनस' : 'No-claim bonus'} value={`${policy.ncbPercent}%`} />}
        <StatTile icon="calendar" label={hi ? 'कवर समाप्त' : 'Cover ends'} value={formatDate(policy.periodEnd, locale)} hint={`${hi ? 'शुरू' : 'Started'} ${formatDate(policy.firstInception, locale)}`} />
      </section>

      <div className="cp-cols">
        <div className="pg-stack pg-stack--loose">
          <Card>
            <CardHeader title={hi ? 'कवर का सारांश' : 'Coverage summary'} icon="shield-check"
              actions={<ButtonLink href={`/c/plans/benefits/${policyNo}`} size="sm" variant="secondary" iconEnd="arrow-right">{hi ? 'लाभ आसान शब्दों में' : 'Benefits in plain words'}</ButtonLink>} />
            <CardBody>
              <KeyValue columns={2} items={[
                { label: hi ? 'कवर की अवधि' : 'Coverage period', value: `${formatDate(policy.periodStart, locale)} – ${formatDate(policy.periodEnd, locale)}` },
                { label: hi ? 'बीमा राशि' : 'Sum insured', value: money(policy.sumInsuredPaise) },
                { label: hi ? 'प्रीमियम' : 'Premium', value: money(policy.premiumPaise) },
                { label: hi ? 'कटौती योग्य राशि' : 'Deductible', value: money(policy.deductiblePaise) },
                ...(policy.line === 'health' ? [
                  { label: hi ? 'संचित बोनस' : 'Cumulative bonus', value: money(policy.bonusPaise) },
                  { label: hi ? 'सह-भुगतान' : 'Co-payment', value: `${policy.copayPercent}%` },
                ] : [{ label: hi ? 'नो-क्लेम बोनस' : 'No-claim bonus', value: `${policy.ncbPercent}%` }]),
                ...(policy.eCardNo ? [{ label: hi ? 'ई-कार्ड नंबर' : 'E-card number', value: policy.eCardNo }] : []),
                ...(policy.financier ? [{ label: hi ? 'फाइनेंसर' : 'Financier', value: policy.financier }] : []),
                { label: hi ? 'शर्तों का संस्करण' : 'Wording version', value: policy.wordingVersion },
              ]} />
              {policy.addOns.length ? (
                <div className="pg-cluster" style={{ marginTop: 'var(--space-4)' }}>
                  <span className="pg-small pg-muted">{hi ? 'ऐड-ऑन' : 'Add-ons'}</span>
                  {policy.addOns.map((a) => <Badge key={a}>{a.replace(/_/g, ' ')}</Badge>)}
                </div>
              ) : null}
            </CardBody>
          </Card>

          {policy.members.length ? (
            <Card>
              <CardHeader title={hi ? 'कवर किए गए सदस्य' : 'Covered members'} icon="users" />
              <CardBody>
                <ul className="cp-grid cp-grid--sm" role="list">
                  {policy.members.map((member) => (
                    <li key={member.id} className="pg-linkcard">
                      <span className="pg-linkcard__title">{member.name}</span>
                      <span className="pg-small pg-muted">{relation[member.relation] ?? member.relation} · {hi ? 'जन्म' : 'Born'} {formatDate(member.dob, locale)}</span>
                      <span className="pg-small">{hi ? 'कवर शुरू' : 'Covered since'} {formatDate(member.coveredSince, locale)}</span>
                      {member.preExisting.length ? <span className="pg-cluster">{member.preExisting.map((c) => <Badge key={c}>{c}</Badge>)}</span> : null}
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          ) : null}

          {policy.nominees.length ? (
            <Card>
              <CardHeader title={hi ? 'नामित व्यक्ति' : 'Nominees'} icon="user-check" />
              <CardBody>
                <ul className="pg-list pg-list--divided" role="list">
                  {policy.nominees.map((n) => (
                    <li key={n.name} className="pg-cluster pg-cluster--between">
                      <span className="pg-stack pg-stack--tight"><strong>{n.name}</strong><span className="pg-small pg-muted">{relation[n.relation] ?? n.relation}</span></span>
                      <span className="pg-num">{n.sharePercent}%</span>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          ) : null}
        </div>

        <aside className="cp-side">
          {documents.length ? (
            <Card>
              <CardHeader title={hi ? 'पॉलिसी दस्तावेज़' : 'Policy documents'} icon="file-text" level={3} />
              <CardBody>
                <PolicyDocuments policyNo={policyNo} kinds={documents} locale={locale} />
              </CardBody>
            </Card>
          ) : null}
          <Card>
            <CardHeader title={hi ? 'कवर का उपयोग' : 'Cover used'} icon="chart" level={3} />
            <CardBody className="pg-stack">
              <Meter value={pct} label={hi ? 'कवर के मुकाबले भुगतान' : 'Paid out against cover'} tone="good" bands={[{ upTo: 100, label: '%' }]} locale={locale} />
              <dl className="cp-facts">
                <div><dt>{hi ? 'अब तक भुगतान' : 'Paid so far'}</dt><dd>{money(activity.paidPaise)}</dd></div>
                <div><dt>{hi ? 'बची बीमा राशि' : 'Cover remaining'}</dt><dd>{money(Math.max(0, policy.sumInsuredPaise - activity.paidPaise))}</dd></div>
              </dl>
            </CardBody>
          </Card>

          {activity.renewal ? (
            <Card tone="accent">
              <CardHeader title={hi ? 'रिन्यूअल' : 'Renewal'} icon="refresh" level={3} />
              <CardBody className="pg-stack">
                <dl className="cp-facts">
                  <div><dt>{hi ? 'देय तारीख' : 'Due'}</dt><dd>{formatDate(activity.renewal.dueDate, locale)}</dd></div>
                  {activity.renewal.premiumPaise !== null ? <div><dt>{hi ? 'प्रस्तावित प्रीमियम' : 'Quoted premium'}</dt><dd>{money(activity.renewal.premiumPaise)}</dd></div> : null}
                </dl>
                <div>
                  <ButtonLink href={activity.renewal.status === 'paid' ? `/c/renew/${activity.renewal.renewalNo}/done` : `/c/renew/${activity.renewal.renewalNo}`} size="sm" icon="refresh">
                    {activity.renewal.status === 'paid' ? (hi ? 'रसीद देखें' : 'View receipt') : (hi ? 'देखें और रिन्यू करें' : 'Review and renew')}
                  </ButtonLink>
                </div>
              </CardBody>
            </Card>
          ) : null}

          <Card>
            <CardHeader title={hi ? 'इस पॉलिसी के क्लेम' : 'Claims on this policy'} icon="file-text" level={3} />
            <CardBody>
              {activity.claims.length ? (
                <ul className="pg-list pg-list--divided" role="list">
                  {activity.claims.map((c) => (
                    <li key={c.claimNo} className="pg-cluster pg-cluster--between">
                      <span className="pg-stack pg-stack--tight">
                        <Link href={`/c/claims/${c.claimNo}`} className="pg-linkcard__title">{c.claimNo}</Link>
                        <span className="pg-small pg-muted">{labels[c.status as ClaimStatus] ?? c.status}{c.changedAt ? ` · ${formatDate(c.changedAt, locale)}` : ''}</span>
                      </span>
                      <ClaimStatusChip status={c.status as ClaimStatus} audience="customer" locale={locale} size="sm" />
                    </li>
                  ))}
                </ul>
              ) : <EmptyState compact title={hi ? 'इस पॉलिसी पर कोई क्लेम नहीं' : 'No claims on this policy'} icon="check-circle" headingLevel={4} />}
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
