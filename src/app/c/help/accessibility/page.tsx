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
        'कीबोर्ड से पूरा पोर्टल चलाया जा सकता है; फ़ोकस हमेशा दिखता है।',
        'स्क्रीन-रीडर के लिए सही लेबल, शीर्षक और लाइव-रीजन सूचनाएँ।',
        'रंग कंट्रास्ट WCAG AA स्तर का; केवल रंग पर निर्भर कोई जानकारी नहीं।',
        'हिंदी और अंग्रेज़ी; टेक्स्ट बड़ा करने पर भी लेआउट टूटता नहीं।',
        'डार्क मोड और कम-गति (reduced motion) पसंद का सम्मान।',
      ]
    : [
        'The whole portal works by keyboard; focus is always visible.',
        'Proper labels, headings and live-region announcements for screen readers.',
        'Colour contrast at WCAG AA; no information conveyed by colour alone.',
        'Hindi and English; the layout holds when text is enlarged.',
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
      <p className="pg-sample">{hi ? 'कोई बाधा मिले तो सहायक से बताएँ — हम सुधारेंगे।' : 'If anything gets in your way, tell the assistant — we will fix it.'}</p>
    </div>
  );
}
