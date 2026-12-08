import { now as clockNow } from '@/server/clock';
// C15 Profile & consent: contact details, language & channel, consent ledger with withdraw toggles,
// delegated-access grants, login devices. Changing contact details triggers verification (handled server-side).
import { getLocale, formatDate, formatRelative } from '@/i18n';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { customerProfile } from '@/server/read/customer';
import { Card, CardBody, CardHeader, PageHeader, KeyValueList, ConsentToggle, SubmitButton, EmptyState, StatusChip, StatTile, Icon, Alert } from '@/ui';
import { localTitle } from '@/app/c/_components/page-title';
import { toggleConsent, revokeDelegationAction, signOutDeviceAction } from './actions';
import { PreferencesForm } from './PreferencesForm';

export const generateMetadata = () => localTitle('Profile & consent', 'प्रोफ़ाइल और सहमति');
export const dynamic = 'force-dynamic';

const CONSENTS: Array<[string, string, string, string]> = [
  ['claims_service', 'app', 'Claim updates', 'क्लेम अपडेट'],
  ['renewal_reminders', 'whatsapp', 'Renewal reminders', 'रिन्यूअल रिमाइंडर'],
  ['whatsapp', 'whatsapp', 'WhatsApp messages', 'व्हाट्सऐप संदेश'],
  ['marketing', 'email', 'Offers & marketing', 'ऑफ़र और मार्केटिंग'],
  ['voice_calls', 'voice', 'Voice calls', 'वॉइस कॉल'],
  ['health_records_pull', 'app', 'Pull my health records (ABHA)', 'स्वास्थ्य रिकॉर्ड लाना (ABHA)'],
  ['data_sharing_partners', 'app', 'Share data with partners', 'पार्टनर के साथ डेटा साझा करना'],
  ['auto_debit', 'app', 'Auto-debit premiums', 'ऑटो-डेबिट प्रीमियम'],
];

export default async function ProfilePage() {
  const actor = await requirePortal('customer');
  const [locale, data] = await Promise.all([getLocale(), read((db) => customerProfile(db, actor))]);
  const hi = locale === 'hi';
  const now = (await clockNow()).getTime();
  const consentMap = new Map(data.consents.map((c) => [c.purpose, c]));
  const grantedCount = CONSENTS.filter(([purpose]) => consentMap.get(purpose)?.action === 'grant').length;
  const channelNames: Record<string, string> = { app: hi ? 'ऐप' : 'In-app', sms: 'SMS', whatsapp: 'WhatsApp', email: hi ? 'ईमेल' : 'Email', voice: hi ? 'फ़ोन' : 'Phone' };

  return (
    <div className="pg">
      <PageHeader title={hi ? 'प्रोफ़ाइल और सहमति' : 'Profile & consent'} subtitle={hi ? 'आपकी संपर्क जानकारी, भाषा, सहमतियाँ, डेलिगेट पहुँच और लॉगिन डिवाइस।' : 'Your contact details, language, consents, delegated access and login devices.'} />

      <section className="cp-kpis" aria-label={hi ? 'सारांश' : 'Summary'}>
        <StatTile icon="message" label={hi ? 'पसंदीदा चैनल' : 'Preferred channel'} value={channelNames[data.party?.preferredChannel ?? ''] ?? '-'} hint={data.party?.language === 'hi' ? 'हिन्दी' : 'English'} />
        <StatTile icon="shield-check" label={hi ? 'चालू सहमतियाँ' : 'Consents on'} value={`${grantedCount} / ${CONSENTS.length}`} />
        <StatTile icon="user-check" label={hi ? 'डेलिगेट पहुँच' : 'People with access'} value={data.delegations.length} />
        <StatTile icon="laptop" label={hi ? 'हाल के लॉगिन डिवाइस' : 'Recent devices'} value={data.devices.length} />
      </section>

      <div className="cp-cols">
        <div className="pg-stack">
          <Card>
            <CardHeader title={hi ? 'संपर्क जानकारी' : 'Contact details'} icon="user" level={3} />
            <CardBody className="pg-stack">
              <KeyValueList columns={2} items={[
                { label: hi ? 'नाम' : 'Name', value: data.party?.name ?? '—' },
                { label: hi ? 'मोबाइल' : 'Mobile', value: data.party?.mobile ?? '—' },
                { label: hi ? 'ईमेल' : 'Email', value: data.party?.email ?? '—' },
                { label: hi ? 'शहर' : 'City', value: data.party?.city ?? '—' },
              ]} />
              <Alert tone="info" compact icon="shield">{hi ? 'मोबाइल या ईमेल बदलने पर OTP सत्यापन होता है।' : 'Changing your mobile or email needs an OTP verification.'}</Alert>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={hi ? 'भाषा और चैनल' : 'Language & channels'} icon="message" level={3} />
            <CardBody><PreferencesForm locale={locale} current={{ language: data.party?.language ?? 'en', preferredChannel: data.party?.preferredChannel ?? 'whatsapp' }} /></CardBody>
          </Card>

          <Card>
            <CardHeader title={hi ? 'सहमति लेज़र' : 'Consent ledger'} subtitle={hi ? 'कभी भी चालू या बंद करें।' : 'Turn each on or off at any time.'} icon="shield-check" level={3} />
            <CardBody>
              <ul className="pg-list pg-list--divided" role="list">
                {CONSENTS.map(([purpose, channel, en, h]) => {
                  const c = consentMap.get(purpose);
                  return (
                    <li key={purpose}>
                      <ConsentToggle
                        purpose={purpose} purposeLabel={hi ? h : en} channel={channel}
                        granted={c?.action === 'grant'} changedAt={c?.at ?? null}
                        action={toggleConsent} hiddenFields={{ purpose }} locale={locale}
                      />
                    </li>
                  );
                })}
              </ul>
            </CardBody>
          </Card>
        </div>

        <div className="cp-side">
          <Card as="aside">
            <CardHeader title={hi ? 'डेलिगेट पहुँच' : 'Delegated access'} icon="user-check" level={3} />
            <CardBody>
              {data.delegations.length ? (
                <ul className="pg-list pg-list--divided" role="list">
                  {data.delegations.map((d) => (
                    <li key={d.id} className="pg-cluster pg-cluster--between">
                      <span className="pg-stack pg-stack--tight">
                        <strong>{d.granteeName}</strong>
                        <span className="pg-small pg-muted">{d.scope.join(', ')}{d.expiresAt ? ` · ${hi ? 'समाप्ति' : 'until'} ${formatDate(d.expiresAt, locale)}` : ''}</span>
                      </span>
                      <form action={revokeDelegationAction}>
                        <input type="hidden" name="delegationId" value={d.id} />
                        <SubmitButton variant="ghost" size="sm">{hi ? 'हटाएँ' : 'Revoke'}</SubmitButton>
                      </form>
                    </li>
                  ))}
                </ul>
              ) : <EmptyState compact title={hi ? 'किसी को पहुँच नहीं दी' : 'No one has access'} body={hi ? 'आप परिवार के किसी सदस्य को क्लेम ट्रैक करने की अनुमति दे सकते हैं।' : 'You can let a family member track claims on your behalf.'} icon="user-check" headingLevel={4} />}
            </CardBody>
          </Card>

          <Card as="aside">
            <CardHeader title={hi ? 'लॉगिन डिवाइस' : 'Login devices'} icon="power" level={3} />
            <CardBody>
              {data.devices.length ? (
                <ul className="pg-list pg-list--divided" role="list">
                  {data.devices.map((d, i) => (
                    <li key={d.id} className="pg-cluster pg-cluster--between">
                      <span className="pg-stack pg-stack--tight">
                        <span className="pg-cluster"><Icon name="power" size={16} /> <strong>{d.device}</strong>{i === 0 ? <StatusChip tone="good" size="sm">{hi ? 'यह डिवाइस' : 'This device'}</StatusChip> : null}</span>
                        <span className="pg-small pg-muted">{d.method} · {formatRelative(d.at, locale, now)}</span>
                      </span>
                      {i !== 0 ? (
                        <form action={signOutDeviceAction}>
                          <input type="hidden" name="loginEventId" value={d.id} />
                          <SubmitButton variant="ghost" size="sm">{hi ? 'साइन आउट' : 'Sign out'}</SubmitButton>
                        </form>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : <EmptyState compact title={hi ? 'कोई डिवाइस नहीं' : 'No devices'} icon="power" headingLevel={4} />}
            </CardBody>
          </Card>
          <Card tone="muted">
            <CardHeader title={hi ? 'खाते की सुरक्षा' : 'Keep your account safe'} icon="lock" level={3} />
            <CardBody>
              <ul className="cp-points" role="list">
                {(hi
                  ? [['key', 'OTP साझा न करें', 'हम कभी OTP, PIN या कार्ड नंबर नहीं माँगते।'], ['laptop', 'अनजान डिवाइस हटाएँ', 'जो डिवाइस आपका नहीं, उसे साइन आउट करें।'], ['user-check', 'पहुँच की समीक्षा करें', 'जिसकी ज़रूरत नहीं, उसकी पहुँच हटा दें।']]
                  : [['key', 'Never share an OTP', 'We never ask for an OTP, PIN or card number.'], ['laptop', 'Sign out unknown devices', 'If a device is not yours, sign it out.'], ['user-check', 'Review who has access', 'Remove anyone who no longer needs it.']]
                ).map(([icon, title, body]) => (
                  <li key={title}><Icon name={icon as 'key'} size={18} className="cp-points__icon" /><span className="cp-points__body"><span className="cp-points__title">{title}</span><span className="pg-small pg-muted">{body}</span></span></li>
                ))}
              </ul>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
