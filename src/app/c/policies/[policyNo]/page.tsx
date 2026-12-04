import { notFound } from 'next/navigation';
import { formatDate, getLocale } from '@/i18n';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { customerPolicy } from '@/server/read/customer';
import { Amount, Card, CardBody, CardHeader, KeyValue, PageHeader } from '@/ui';

export default async function PolicyPage({ params }: { params: Promise<{ policyNo: string }> }) {
  const [{ policyNo }, actor, locale] = await Promise.all([params, requirePortal('customer'), getLocale()]);
  const policy = await read((db) => customerPolicy(db, actor, policyNo));
  if (!policy) notFound();
  const hi = locale === 'hi';
  const money = (paise: number) => <Amount paise={paise} locale={locale} />;
  return (
    <div className="pg">
      <PageHeader title={policy.plan} subtitle={policyNo} breadcrumbs={[{ label: hi ? 'पॉलिसियाँ' : 'Policies', href: '/c/policies' }, { label: policyNo }]} />
      <Card>
        <CardHeader title={hi ? 'कवर का सारांश' : 'Coverage summary'} />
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
          ]} />
        </CardBody>
      </Card>
      {policy.members.length ? (
        <Card>
          <CardHeader title={hi ? 'कवर किए गए सदस्य' : 'Covered members'} />
          <CardBody>
            <ul className="pg-list pg-list--divided" role="list">
              {policy.members.map((member) => (
                <li key={member.id} className="pg-cluster pg-cluster--between">
                  <strong>{member.name}</strong>
                  <span>{hi ? 'कवर शुरू' : 'Covered since'} {formatDate(member.coveredSince, locale)}</span>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}
