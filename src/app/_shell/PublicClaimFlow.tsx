import type { Locale } from '@/i18n';
import { Icon, type IconName } from '@/ui';

const STEPS: Array<{ icon: IconName; en: string; hi: string }> = [
  { icon: 'file-text', en: 'Report the claim', hi: 'क्लेम दर्ज करें' },
  { icon: 'clipboard', en: 'Check documents', hi: 'दस्तावेज़ जाँचें' },
  { icon: 'scale', en: 'Review coverage', hi: 'कवर की समीक्षा' },
  { icon: 'check-circle', en: 'Record the outcome', hi: 'निर्णय दर्ज करें' },
];

export function PublicClaimFlow({ locale }: { locale: Locale }) {
  return (
    <ol className="public-claim-flow" aria-label={locale === 'hi' ? 'क्लेम के चरण' : 'Claim stages'}>
      {STEPS.map(({ icon, en, hi }) => (
        <li key={en}><Icon name={icon} size={20} /><span>{locale === 'hi' ? hi : en}</span></li>
      ))}
    </ol>
  );
}
