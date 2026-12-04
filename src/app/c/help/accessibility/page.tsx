import type { Metadata } from 'next';
import { getLocale } from '@/i18n';
import { requirePortal } from '@/server/portal';
import { Card, CardBody, CardHeader, PageHeader } from '@/ui';

export const metadata: Metadata = { title: 'Accessibility' };

export default async function AccessibilityPage() {
  await requirePortal('customer');
  const hi = (await getLocale()) === 'hi';
  const points = hi
    ? [
        'कीबोर्ड से पूरा पोर्टल चलाया जा सकता है। फ़ोकस हमेशा दिखता है।',
        'स्क्रीन-रीडर के लिए सही लेबल, शीर्षक और लाइव-रीजन सूचनाएँ।',
        'रंग कंट्रास्ट WCAG AA स्तर का है। कोई भी जानकारी केवल रंग पर निर्भर नहीं है।',
        'हिंदी और अंग्रेज़ी में उपलब्ध। टेक्स्ट बड़ा करने पर भी लेआउट नहीं टूटता।',
        'डार्क मोड और कम-गति (reduced motion) पसंद का सम्मान।',
      ]
    : [
        'The whole portal works by keyboard. Focus is always visible.',
        'Proper labels, headings and live-region announcements for screen readers.',
        'Colour contrast meets WCAG AA. No information is conveyed by colour alone.',
        'Available in Hindi and English. The layout holds when text is enlarged.',
        'Dark mode and reduced-motion preferences are respected.',
      ];
  return (
    <div className="pg">
      <PageHeader title={hi ? 'सुलभता' : 'Accessibility'} subtitle={hi ? 'यह पोर्टल सभी के लिए उपयोगी हो, इसका ध्यान रखा गया है।' : 'Built to be usable by everyone.'} breadcrumbs={[{ label: hi ? 'मदद' : 'Help', href: '/c/help' }, { label: hi ? 'सुलभता' : 'Accessibility' }]} />
      <Card>
        <CardHeader title={hi ? 'हमारी प्रतिबद्धता' : 'Our commitment'} icon="shield" level={2} />
        <CardBody>
          <ul className="pg-list pg-list--divided" role="list">
            {points.map((p) => <li key={p}>{p}</li>)}
          </ul>
        </CardBody>
      </Card>
      <p className="pg-sample">{hi ? 'कोई बाधा मिले तो सहायक को बताएँ। हम उसे ठीक करेंगे।' : 'If anything gets in your way, tell the assistant and we will fix it.'}</p>
    </div>
  );
}
