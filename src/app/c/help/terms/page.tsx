import { getLocale } from '@/i18n';
import { requirePortal } from '@/server/portal';
import Link from 'next/link';
import { Card, CardBody, CardHeader, Icon, PageHeader, type IconName } from '@/ui';
import { localTitle } from '@/app/c/_components/page-title';

export const generateMetadata = () => localTitle('Terms of use', 'उपयोग की शर्तें');

export default async function TermsPage() {
  await requirePortal('customer');
  const hi = (await getLocale()) === 'hi';
  const sections = hi
    ? [
        { h: 'यह पोर्टल किसके लिए है', p: 'अपनी पॉलिसी देखने, क्लेम दर्ज करने और ट्रैक करने, रिन्यू करने और हमसे बात करने के लिए। सब कुछ एक ही जगह, एक स्पष्ट रिकॉर्ड के साथ।' },
        { h: 'सही जानकारी', p: 'कृपया सही और पूरी जानकारी दें। गलत जानकारी से क्लेम पर असर पड़ सकता है। देर से सूचना अकेले अस्वीकृति का कारण नहीं है, पर कारण बताएँ।' },
        { h: 'पॉलिसी शर्तें प्रभावी', p: 'भुगतान हमेशा आपकी पॉलिसी की शर्तों के अनुसार होता है। निपटान पत्र हर पंक्ति को संबंधित शर्त के साथ समझाता है।' },
      ]
    : [
        { h: 'What this portal is for', p: 'To view your policies, file and track claims, renew, and talk to us. Everything is in one place, with one clear record.' },
        { h: 'Accurate information', p: 'Please give accurate, complete information. Wrong information can affect a claim. Late intimation alone is not a reason to reject, but do tell us why.' },
        { h: 'Policy wording governs', p: 'Payment always follows your policy wording. The settlement letter explains every line against the relevant clause.' },
      ];
  return (
    <div className="pg">
      <PageHeader title={hi ? 'उपयोग की शर्तें' : 'Terms of use'} breadcrumbs={[{ label: hi ? 'मदद' : 'Help', href: '/c/help' }, { label: hi ? 'शर्तें' : 'Terms' }]} />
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
                {([['/c/help', 'help', hi ? 'मदद और गाइड' : 'Help and guides', hi ? 'कुछ होने पर क्या करें' : 'What to do when something happens'], ['/c/assistant', 'sparkle', hi ? 'AI इनसाइट्स से पूछें' : 'Ask AI insights', hi ? 'आपके रिकॉर्ड पर आधारित जवाब' : 'Answers from your own records'], ['/c/help/privacy', 'lock', hi ? 'गोपनीयता सूचना' : 'Privacy notice', hi ? 'आपका डेटा और सहमति' : 'Your data and consent']] as Array<[string, IconName, string, string]>).map(([href, icon, label, hint]) => (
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
