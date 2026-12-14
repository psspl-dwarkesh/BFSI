import Link from 'next/link';
import { notFound } from 'next/navigation';
import { formatDate, getDictionary, getLocale } from '@/i18n';
import { read } from '@/server/command';
import type { ClaimStatus } from '@/server/core/types';
import { requirePortal } from '@/server/portal';
import { customerPolicy } from '@/server/read/customer';
import { customerPolicyActivity } from '@/server/read/customer-overview';
import { customerPolicyBenefits } from '@/server/read/plans';
import { availableDocuments, loadPolicyDocumentData } from '@/server/documents/policy-documents';
import { PolicyDocuments } from '../../_components/PolicyDocuments';
import { BenefitDetail } from '../../plans/_components/Benefits';
import { Alert, Amount, ButtonLink, Card, CardBody, CardHeader, ClaimStatusChip, EmptyState, KeyValue, Meter, PageHeader, PrintButton, StatTile, StatusChip, type StatusTone } from '@/ui';
import { localTitle } from '@/app/c/_components/page-title';
import { JumpToHash } from '@/app/c/_components/JumpToHash';
import '../../plans/plans.css';

const TONE: Record<string, StatusTone> = { active: 'good', grace: 'warning', lapsed: 'critical', renewed: 'info', expired: 'neutral', cancelled: 'neutral', ported_out: 'neutral' };

export const generateMetadata = async ({ params }: { params: Promise<{ policyNo: string }> }) =>
  localTitle('Policy', 'पॉलिसी', (await params).policyNo);

export default async function PolicyPage({ params }: { params: Promise<{ policyNo: string }> }) {
  const [{ policyNo }, actor, locale] = await Promise.all([params, requirePortal('customer'), getLocale()]);
  const { policy, activity, benefits, documents } = await read(async (db, at) => {
    const [policy, activity, benefits, docData] = await Promise.all([
      customerPolicy(db, actor, policyNo), customerPolicyActivity(db, actor, policyNo, at.toISOString()),
      customerPolicyBenefits(db, actor, policyNo, at),
      actor.partyId ? loadPolicyDocumentData(db, actor.partyId, policyNo) : null,
    ]);
    return { policy, activity, benefits, documents: docData ? availableDocuments(docData) : [] };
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
        actions={
          <span className="pg-cluster pl-noprint">
            {active ? <ButtonLink href="/c/claims/new" icon="plus">{hi ? 'क्लेम शुरू करें' : 'Start a claim'}</ButtonLink> : null}
            <PrintButton label={hi ? 'प्रिंट करें' : 'Print'} />
          </span>
        }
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
            <CardHeader title={hi ? 'पॉलिसी का ब्यौरा' : 'Policy details'} icon="file-text" />
            <CardBody>
              <KeyValue columns={2} items={[
                { label: hi ? 'कवर की अवधि' : 'Coverage period', value: `${formatDate(policy.periodStart, locale)} – ${formatDate(policy.periodEnd, locale)}` },
                { label: hi ? 'प्रीमियम' : 'Premium', value: money(policy.premiumPaise) },
                ...(policy.eCardNo ? [{ label: hi ? 'ई-कार्ड नंबर' : 'E-card number', value: policy.eCardNo }] : []),
                ...(policy.financier ? [{ label: hi ? 'फाइनेंसर' : 'Financier', value: policy.financier }] : []),
              ]} />
            </CardBody>
          </Card>

          {benefits ? (
            <section id="benefits" className="pg-stack pg-stack--loose cp-anchor" aria-label={hi ? 'आपके लाभ' : 'Your benefits'}>
              <JumpToHash id="benefits" />
              {active ? null : (
                <Alert tone="warning" title={hi ? 'यह पॉलिसी अब सक्रिय नहीं है' : 'This policy is no longer active'}>
                  {hi ? 'नीचे दिए लाभ उस अवधि के हैं जब पॉलिसी सक्रिय थी।' : 'The benefits below are for the time the policy was active.'}
                </Alert>
              )}
              <BenefitDetail b={benefits} locale={locale} />
              <p className="pg-small pg-muted">
                {hi
                  ? `यह आपकी पॉलिसी का आसान सारांश है। पूरी शर्तें पॉलिसी की शर्तों (संस्करण ${benefits.wordingVersion}) में हैं। दोनों में अंतर हो, तो पॉलिसी की शर्तें लागू होती हैं।`
                  : `This is a plain summary of your policy. The full terms are in your policy wording (version ${benefits.wordingVersion}). If the two differ, the policy wording applies.`}
              </p>
            </section>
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
          {/* Cover used is a health idea (sum insured used by claims). Motor IDV is not drawn down the same way. */}
          {policy.line === 'health' ? (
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
            ) : null}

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
