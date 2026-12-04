import { now as clockNow } from '@/server/clock';
// C15 Profile & consent: contact details, language & channel, consent ledger with withdraw toggles,
// delegated-access grants, login devices. Changing contact details triggers verification (handled server-side).
import type { Metadata } from 'next';
import { getLocale, formatDate, formatRelative } from '@/i18n';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { customerProfile } from '@/server/read/customer';
import { Card, CardBody, CardHeader, PageHeader, KeyValueList, ConsentToggle, Button, EmptyState, StatusChip, Icon, Alert } from '@/ui';
import { toggleConsent, revokeDelegationAction, signOutDeviceAction } from './actions';
import { PreferencesForm } from './PreferencesForm';

export const metadata: Metadata = { title: 'Profile & consent' };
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

  return (
    <div className="pg">
      <PageHeader title={hi ? 'प्रोफ़ाइल और सहमति' : 'Profile & consent'} subtitle={hi ? 'आपकी संपर्क जानकारी, भाषा, सहमतियाँ, डेलिगेट पहुँच और लॉगिन डिवाइस।' : 'Your contact details, language, consents, delegated access and login devices.'} />

      <div className="pg-split">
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

        <div className="pg-stack">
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
                        <Button type="submit" variant="ghost" size="sm">{hi ? 'हटाएँ' : 'Revoke'}</Button>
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
                          <Button type="submit" variant="ghost" size="sm">{hi ? 'साइन आउट' : 'Sign out'}</Button>
                        </form>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : <EmptyState compact title={hi ? 'कोई डिवाइस नहीं' : 'No devices'} icon="power" headingLevel={4} />}
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
