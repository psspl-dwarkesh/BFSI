import type { Metadata } from 'next';
import { getLocale } from '@/i18n';
import { LanguageSwitch } from '@/ui';
import { EntryBrand } from '../_shell/EntryBrand';
import { ReportForm } from './ReportForm';
import '../_shell/entry.css';
import '../_shell/page.css';

export const metadata: Metadata = { title: 'Report an accident involving our customer' };

export default async function ReportPage() {
  const locale = await getLocale();
  const hi = locale === 'hi';
  return (
    <div className="landing">
      <a className="ui-skip-link" href="#main-content">Skip to content</a>
      <header className="entry-bar">
        <div className="entry-wrap entry-bar__inner">
          <EntryBrand demoLabel={hi ? 'डेमो' : 'Demo'} />
          <LanguageSwitch current={locale} />
        </div>
      </header>
      <main id="main-content" className="entry-wrap" style={{ maxWidth: '44rem', margin: '0 auto', padding: '2rem 1rem 4rem' }}>
        <div className="pg">
          <header className="pg-stack pg-stack--tight">
            <h1 className="pg-section-title" style={{ fontSize: 'var(--text-2xl)' }}>{hi ? 'हमारे ग्राहक से जुड़ी दुर्घटना की सूचना दें' : 'Report an accident involving our customer'}</h1>
            <p className="pg-muted">{hi
              ? 'यदि हमारे किसी बीमित वाहन से आपकी दुर्घटना हुई है, तो यहाँ सूचना दें। खाता बनाने की ज़रूरत नहीं। हमारी टीम आपसे संपर्क करेगी।'
              : 'If you were in an accident with one of our insured vehicles, tell us here. No account needed — our team will get in touch.'}</p>
          </header>
          <ReportForm />
          <p className="pg-sample">{hi ? 'नमूना · काल्पनिक बीमाकर्ता का डेमो। OTP, PIN या कार्ड नंबर कभी न दें।' : 'Sample · a demo of a fictional insurer. Never share an OTP, PIN or card number.'}</p>
        </div>
      </main>
    </div>
  );
}
