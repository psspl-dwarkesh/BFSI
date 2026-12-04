import { randomUUID } from 'node:crypto';
import { getLocale } from '@/i18n';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { customerPolicies } from '@/server/read/customer';
import { Card, CardBody, CardHeader, EmptyState, Icon, PageHeader, StatusChip, type IconName } from '@/ui';
import { ClaimForm } from './ClaimForm';

export default async function NewClaimPage() {
  const actor = await requirePortal('customer');
  const [locale, policies] = await Promise.all([getLocale(), read((db) => customerPolicies(db, actor))]);
  const hi = locale === 'hi';
  const next: Array<[IconName, string, string]> = hi ? [
    ['check-circle', 'तुरंत पावती', 'क्लेम नंबर मिलता है और आप उसे ट्रैक कर सकते हैं।'], ['clipboard', 'एक ही सूची', 'हम बताते हैं कि कौन-से दस्तावेज़ चाहिए, एक ही बार में।'], ['clock', 'हर चरण पर समय-सीमा', 'हर चरण की समय-सीमा आपको दिखती है।'],
  ] : [
    ['check-circle', 'An instant receipt', 'You get a claim number and can track it straight away.'], ['clipboard', 'One consolidated list', 'We tell you every document we need in one go.'], ['clock', 'A clock at every stage', 'You see the time promised for each step.'],
  ];
  const title = hi ? 'नया क्लेम दर्ज करें' : 'Start a claim';
  return (
    <div className="pg">
      <PageHeader title={title} breadcrumbs={[{ label: hi ? 'क्लेम' : 'Claims', href: '/c/claims' }, { label: title }]} />
      <div className="cp-cols cp-cols--wide-side">
        <Card><CardBody>
          {policies.length ? <ClaimForm policies={policies.map(({ id, plan, policyNo, line }) => ({ id, plan, policyNo, line }))} requestKey={randomUUID()} locale={locale} />
            : <EmptyState title={hi ? 'आपके खाते पर कोई पॉलिसी नहीं मिली' : 'No policies found on your account'} />}
        </CardBody></Card>
        <aside className="cp-side">
          <Card tone="muted">
            <CardHeader title={hi ? 'आगे क्या होगा' : 'What happens next'} icon="info" level={3} />
            <CardBody>
              <ul className="cp-points" role="list">
                {next.map(([icon, label, body]) => (
                  <li key={label}><Icon name={icon} size={18} className="cp-points__icon" /><span className="cp-points__body"><span className="cp-points__title">{label}</span><span className="pg-small pg-muted">{body}</span></span></li>
                ))}
              </ul>
            </CardBody>
          </Card>
          {policies.length ? (
            <Card>
              <CardHeader title={hi ? 'आपकी पॉलिसियाँ' : 'Your policies'} icon="umbrella" level={3} />
              <CardBody>
                <ul className="pg-list pg-list--divided" role="list">
                  {policies.map((p) => (
                    <li key={p.id} className="pg-cluster pg-cluster--between">
                      <span className="pg-stack pg-stack--tight"><strong>{p.plan}</strong><span className="pg-small pg-muted pg-num">{p.policyNo}</span></span>
                      <StatusChip tone={p.status === 'active' ? 'good' : 'neutral'} size="sm">{p.status === 'active' ? (hi ? 'सक्रिय' : 'Active') : p.status}</StatusChip>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
