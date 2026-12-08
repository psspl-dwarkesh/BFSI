import { getLocale } from '@/i18n';
import { requirePortal } from '@/server/portal';
import Link from 'next/link';
import { Card, CardBody, CardHeader, Icon, PageHeader, type IconName } from '@/ui';
import { localTitle } from '@/app/c/_components/page-title';

export const generateMetadata = () => localTitle('Privacy notice', 'गोपनीयता सूचना');

export default async function PrivacyPage() {
  await requirePortal('customer');
  const hi = (await getLocale()) === 'hi';
  const sections = hi
    ? [
        { h: 'हम कौन-सा डेटा रखते हैं', p: 'पॉलिसी, क्लेम और संपर्क विवरण: केवल सेवा देने के लिए ज़रूरी जानकारी। संवेदनशील क्षेत्र मास्क रहते हैं और हर बार देखने का रिकॉर्ड रहता है।' },
        { h: 'हम इसका उपयोग कैसे करते हैं', p: 'क्लेम निपटाने, रिन्यूअल और नियामक रिपोर्टिंग के लिए। मार्केटिंग केवल आपकी सहमति से, जिसे आप कभी भी प्रोफ़ाइल में बंद कर सकते हैं।' },
        { h: 'आपके अधिकार (DPDP)', p: 'अपना डेटा देखना, सुधारना और सहमति वापस लेना आपका अधिकार है। खुली शिकायत के दौरान हम कोई प्रचार संदेश नहीं भेजते।' },
        { h: 'हम क्या कभी नहीं माँगते', p: 'फ़ोन, ईमेल या WhatsApp पर OTP, PIN या कार्ड नंबर कभी नहीं माँगते।' },
      ]
    : [
        { h: 'What data we hold', p: 'Policy, claim and contact details: only what we need to serve you. Sensitive fields stay masked and every reveal is logged.' },
        { h: 'How we use it', p: 'To settle claims, process renewals and meet regulatory reporting. Marketing only with your consent, which you can switch off any time in your profile.' },
        { h: 'Your rights (DPDP)', p: 'You can see your data, correct it and withdraw consent. While a complaint is open we send no promotional messages.' },
        { h: 'What we never ask for', p: 'We never ask for your OTP, PIN or card number by phone, email or WhatsApp.' },
      ];
  return (
    <div className="pg">
      <PageHeader title={hi ? 'गोपनीयता सूचना' : 'Privacy notice'} subtitle={hi ? 'आपका डेटा, आपके नियंत्रण में।' : 'Your data, under your control.'} breadcrumbs={[{ label: hi ? 'मदद' : 'Help', href: '/c/help' }, { label: hi ? 'गोपनीयता' : 'Privacy' }]} />
      <div className="cp-cols">
        <ul className="cp-grid cp-grid--lg" role="list">
          {sections.map((s) => (
            <li key={s.h}>
              <Card>
                <CardHeader title={s.h} level={2} />
                <CardBody><p>{s.p}</p></CardBody>
              </Card>
            </li>
          ))}
        </ul>
        <aside className="cp-side">
          <Card tone="muted">
            <CardHeader title={hi ? 'आगे क्या करें' : 'Where to next'} icon="arrow-right" level={3} />
            <CardBody>
              <ul className="cp-quick" role="list">
                {([['/c/profile', 'user', hi ? 'सहमति बदलें' : 'Change your consents', hi ? 'कभी भी चालू या बंद करें' : 'Switch each on or off any time'], ['/c/notifications', 'bell', hi ? 'हमारे संदेश देखें' : 'See what we sent you', hi ? 'हर माध्यम का रिकॉर्ड' : 'A record on every channel'], ['/c/grievances', 'gavel', hi ? 'शिकायत दर्ज करें' : 'Raise a concern', hi ? '14 दिन में जवाब' : 'A reply within 14 days']] as Array<[string, IconName, string, string]>).map(([href, icon, label, hint]) => (
                  <li key={href}><Link href={href} className="cp-quick__item"><span className="cp-quick__icon"><Icon name={icon} size={18} /></span><span className="cp-quick__text"><span className="cp-quick__label">{label}</span><span className="cp-quick__hint">{hint}</span></span></Link></li>
                ))}
              </ul>
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
