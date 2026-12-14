import Link from 'next/link';
import type { Locale } from '@/i18n';
import { BrandMark, Icon } from '@/ui';

type Copy = { en: string; hi: string };
type FooterLink = { href: string; label: Copy };

const COLUMNS: Array<{ title: Copy; links: FooterLink[] }> = [
  {
    title: { en: 'Product', hi: 'प्रोडक्ट' },
    links: [
      { href: '/#how', label: { en: 'How a claim moves', hi: 'क्लेम कैसे आगे बढ़ता है' } },
      { href: '/#journey', label: { en: 'Follow one claim', hi: 'एक क्लेम देखें' } },
      { href: '/#screens', label: { en: 'Portal screens', hi: 'पोर्टल स्क्रीन' } },
      { href: '/#controls', label: { en: 'Controls', hi: 'नियंत्रण' } },
    ],
  },
  {
    title: { en: 'Portals', hi: 'पोर्टल' },
    links: [
      { href: '/sign-in?portal=c', label: { en: 'Customer sign-in', hi: 'ग्राहक साइन इन' } },
      { href: '/sign-in?portal=p', label: { en: 'Partner sign-in', hi: 'पार्टनर साइन इन' } },
      { href: '/sign-in?portal=ops', label: { en: 'Operations sign-in', hi: 'ऑपरेशंस साइन इन' } },
      { href: '/sign-in?portal=admin', label: { en: 'Admin sign-in', hi: 'एडमिन साइन इन' } },
    ],
  },
  {
    title: { en: 'Help', hi: 'मदद' },
    links: [
      { href: '/sign-in?portal=c&next=%2Fc%2Fclaims%2Fnew', label: { en: 'Start a claim (policyholders)', hi: 'नया क्लेम दर्ज करें (पॉलिसीधारक)' } },
      { href: '/report', label: { en: 'Report an accident with our customer', hi: 'हमारे ग्राहक से दुर्घटना की सूचना दें' } },
      { href: '/transparency', label: { en: 'Service record', hi: 'सेवा रिकॉर्ड' } },
    ],
  },
];

export function SiteFooter({ locale }: { locale: Locale }) {
  const hi = locale === 'hi';
  return (
    <footer className="site-footer">
      <div className="site-footer__inner">
        <div className="site-footer__brand">
          <Link href="/" className="entry-brand">
            <BrandMark />
            <span>Abhaya Insurance</span>
          </Link>
          <p>
            {hi
              ? 'हेल्थ और मोटर क्लेम तथा रिन्यूअल। हर निर्णय का कारण रिकॉर्ड पर।'
              : 'Health and motor claims and renewals, with the reason for every decision on record.'}
          </p>
        </div>
        {COLUMNS.map((col) => (
          <nav key={col.title.en} className="site-footer__col" aria-label={col.title[locale]}>
            <h2>{col.title[locale]}</h2>
            <ul>
              {col.links.map((link) => (
                <li key={link.href}><Link href={link.href}>{link.label[locale]}</Link></li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="site-footer__base">
        <p className="site-footer__trust">
          <Icon name="shield" size={16} />
          {hi
            ? 'हम फ़ोन, ईमेल या व्हाट्सऐप पर कभी भी आपका OTP, PIN या कार्ड नंबर नहीं माँगते।'
            : 'We never ask for your OTP, PIN or card number by phone, email or WhatsApp.'}
        </p>
        <p>© {new Date().getFullYear()} Abhaya Insurance. {hi ? 'सर्वाधिकार सुरक्षित।' : 'All rights reserved.'}</p>
      </div>
    </footer>
  );
}
