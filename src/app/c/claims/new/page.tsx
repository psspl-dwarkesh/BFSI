import { randomUUID } from 'node:crypto';
import { getLocale } from '@/i18n';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { visionConfigured } from '@/server/adapters/vision';
import { customerPolicies } from '@/server/read/customer';
import { Alert, Card, CardBody, CardHeader, EmptyState, Icon, PageHeader, StatusChip, type IconName } from '@/ui';
import { localTitle } from '@/app/c/_components/page-title';
import { ClaimForm, type NetworkOption } from './ClaimForm';

export const generateMetadata = () => localTitle('Start a claim', 'नया क्लेम दर्ज करें');

export default async function NewClaimPage({ searchParams }: { searchParams: Promise<{ partner?: string }> }) {
  const actor = await requirePortal('customer');
  const [{ partner }, locale, policies, network] = await Promise.all([searchParams, getLocale(), read((db) => customerPolicies(db, actor)),
    // §6.1: the claim records the network hospital or garage. Garages are offered only while they take cashless repairs.
    read((db) => db.query<NetworkOption>(
      `select partner_no as "partnerNo", name, city, type from insure.partners
        where empanelment_status = 'active' and (type = 'hospital' or (type = 'garage' and cashless_status = 'live'))
        order by city, name`))]);
  const hi = locale === 'hi';
  // "Start a claim here" from the network finder. A partner is preselected only when it matches a policy the customer holds.
  const asked = partner ? network.find((p) => p.partnerNo === partner) ?? null : null;
  const askedLine = asked?.type === 'garage' ? 'motor' : 'health';
  const preselect = asked && policies.some((p) => p.line === askedLine) ? asked : null;
  const partnerNote = !partner || preselect || !policies.length ? null
    : asked ? (hi ? `आपके पास हमारी कोई ${askedLine === 'motor' ? 'मोटर' : 'हेल्थ'} पॉलिसी नहीं है, इसलिए ${asked.name} पर क्लेम शुरू नहीं किया जा सकता। आप अपनी दूसरी पॉलिसी पर क्लेम कर सकते हैं।`
      : `You have no ${askedLine} policy with us, so a claim cannot start at ${asked.name}. You can still claim on another policy.`)
    : (hi ? 'वह अस्पताल या गैराज अभी हमारे ज़रिए नए क्लेम नहीं ले रहा। आप नीचे कोई दूसरा चुन सकते हैं।'
      : 'That hospital or garage is not taking new claims through us right now. You can choose another below.');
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
        <Card><CardBody className="pg-stack">
          {partnerNote ? <Alert tone="info" compact>{partnerNote}</Alert> : null}
          {policies.length ? <ClaimForm policies={policies.map(({ id, plan, policyNo, line }) => ({ id, plan, policyNo, line }))} network={network} preselect={preselect} requestKey={randomUUID()} locale={locale}
            photoSuggestions={visionConfigured()} />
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
