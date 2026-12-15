import type { Metadata } from 'next';
import Link from 'next/link';
import { getLocale } from '@/i18n';
import { isoDate, now } from '@/server/clock';
import { LanguageSwitch } from '@/ui';
import { EntryBrand } from '../_shell/EntryBrand';
import { ReportForm } from './ReportForm';
import '../_shell/entry.css';
import '../_shell/page.css';

// Browser tab title in the reader's language (WCAG 2.2 success criterion 2.4.2); the root layout adds the brand.
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLocale()) === 'hi' ? 'हमारे ग्राहक से जुड़ी दुर्घटना की सूचना दें' : 'Report an accident involving our customer' };
}

export default async function ReportPage() {
  const locale = await getLocale();
  const hi = locale === 'hi';
  return (
    <div className="landing">
      <a className="ui-skip-link" href="#main-content">{hi ? 'सामग्री पर जाएँ' : 'Skip to content'}</a>
      <header className="entry-bar">
        <div className="entry-wrap entry-bar__inner">
          <EntryBrand />
          <LanguageSwitch current={locale} />
        </div>
      </header>
      <main id="main-content" className="entry-wrap" style={{ maxWidth: '44rem', margin: '0 auto', padding: '2rem 1rem 4rem' }}>
        <div className="pg">
          <header className="pg-stack pg-stack--tight">
            <h1 className="pg-section-title" style={{ fontSize: 'var(--text-2xl)' }}>{hi ? 'हमारे ग्राहक से जुड़ी दुर्घटना की सूचना दें' : 'Report an accident involving our customer'}</h1>
            <p className="pg-muted">{hi
              ? 'यदि हमारे किसी बीमित वाहन से आपकी दुर्घटना हुई है, तो यहाँ सूचना दें। खाता बनाने की ज़रूरत नहीं। हमारी टीम आपसे संपर्क करेगी।'
              : 'If you were in an accident with one of our insured vehicles, tell us here. No account needed. Our team will get in touch.'}</p>
            <p className="pg-small">{hi ? 'क्या आपकी पॉलिसी हमारे पास है?' : 'Do you hold a policy with us?'} <Link href="/sign-in?portal=c&next=%2Fc%2Fclaims%2Fnew">{hi ? 'साइन इन करके अपना क्लेम दर्ज करें।' : 'Sign in to start your own claim.'}</Link></p>
          </header>
          <ReportForm locale={locale} today={isoDate(await now())} />
          <p className="pg-sample">{hi ? 'OTP, PIN या कार्ड नंबर कभी किसी को न दें।' : 'Never share an OTP, PIN or card number.'}</p>
        </div>
      </main>
    </div>
  );
}
