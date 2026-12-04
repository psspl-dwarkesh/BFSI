import type { Metadata } from 'next';
import { getLocale } from '@/i18n';
import { requirePortal } from '@/server/portal';
import { Alert, Card, CardBody, CardHeader, PageHeader } from '@/ui';

export const metadata: Metadata = { title: 'Terms of use' };

export default async function TermsPage() {
  await requirePortal('customer');
  const hi = (await getLocale()) === 'hi';
  const sections = hi
    ? [
        { h: 'यह पोर्टल किसके लिए है', p: 'अपनी पॉलिसी देखने, क्लेम दर्ज करने और ट्रैक करने, रिन्यू करने और हमसे बात करने के लिए। सब कुछ एक ही जगह, एक स्पष्ट रिकॉर्ड के साथ।' },
        { h: 'सही जानकारी', p: 'कृपया सही और पूरी जानकारी दें। गलत जानकारी से क्लेम पर असर पड़ सकता है। देर से सूचना अकेले अस्वीकृति का कारण नहीं है, पर कारण बताएँ।' },
        { h: 'पॉलिसी शर्तें प्रभावी', p: 'भुगतान हमेशा आपकी पॉलिसी की शर्तों के अनुसार होता है। निपटान पत्र हर पंक्ति को संबंधित शर्त के साथ समझाता है।' },
        { h: 'यह एक डेमो है', p: 'यह काल्पनिक बीमाकर्ता "Abhaya Insurance (demo)" है। कोई वास्तविक पॉलिसी, भुगतान या अनुबंध नहीं बनता।' },
      ]
    : [
        { h: 'What this portal is for', p: 'To view your policies, file and track claims, renew, and talk to us — all in one place, with one clear record.' },
        { h: 'Accurate information', p: 'Please give accurate, complete information. Wrong information can affect a claim. Late intimation alone is not a reason to reject, but do tell us why.' },
        { h: 'Policy wording governs', p: 'Payment always follows your policy wording. The settlement letter explains every line against the relevant clause.' },
        { h: 'This is a demo', p: 'This is the fictional insurer "Abhaya Insurance (demo)". No real policy, payment or contract is created.' },
      ];
  return (
    <div className="pg">
      <PageHeader title={hi ? 'उपयोग की शर्तें' : 'Terms of use'} breadcrumbs={[{ label: hi ? 'मदद' : 'Help', href: '/c/help' }, { label: hi ? 'शर्तें' : 'Terms' }]} />
      <Alert tone="info" icon="shield" title={hi ? 'डेमो सूचना' : 'Demo notice'}>{hi ? 'सभी डेटा सिंथेटिक है और केवल प्रदर्शन के लिए है।' : 'All data is synthetic and for demonstration only.'}</Alert>
      {sections.map((s) => (
        <Card key={s.h}>
          <CardHeader title={s.h} level={2} />
          <CardBody><p>{s.p}</p></CardBody>
        </Card>
      ))}
    </div>
  );
}
