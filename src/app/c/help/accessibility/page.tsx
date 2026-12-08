import { getLocale } from '@/i18n';
import { requirePortal } from '@/server/portal';
import Link from 'next/link';
import { ButtonLink, Card, CardBody, CardHeader, Icon, PageHeader } from '@/ui';
import { localTitle } from '@/app/c/_components/page-title';

export const generateMetadata = () => localTitle('Accessibility', 'सुलभता');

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
      <div className="cp-cols">
        <Card>
          <CardHeader title={hi ? 'हमारी प्रतिबद्धता' : 'Our commitment'} icon="shield" level={2} />
          <CardBody>
            <ul className="cp-points" role="list">
              {points.map((p) => <li key={p}><Icon name="check-circle" size={18} className="cp-points__icon" /><span>{p}</span></li>)}
            </ul>
          </CardBody>
        </Card>
        <aside className="cp-side">
          <Card tone="muted">
            <CardHeader title={hi ? 'कोई बाधा मिली?' : 'Hit a barrier?'} icon="help" level={3} />
            <CardBody className="pg-stack">
              <p className="pg-muted">{hi ? 'कोई बाधा मिले तो सहायक को बताएँ। हम उसे ठीक करेंगे।' : 'If anything gets in your way, tell the assistant and we will fix it.'}</p>
              <div className="pg-actions">
                <ButtonLink href="/c/assistant" size="sm" icon="message">{hi ? 'सहायक से बात करें' : 'Talk to the assistant'}</ButtonLink>
                <ButtonLink href="/c/profile" size="sm" variant="secondary">{hi ? 'भाषा बदलें' : 'Change language'}</ButtonLink>
              </div>
              <Link className="pg-small" href="/c/help">{hi ? 'मदद पर लौटें' : 'Back to help'}</Link>
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
