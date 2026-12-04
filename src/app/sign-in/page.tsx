import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getLocale } from '@/i18n';
import { Alert, LanguageSwitch, Icon, SubmitButton } from '@/ui';
import { getSessionState } from '@/server/session';
import { demoState, PORTAL_PATH, portalOf, type DemoState } from '@/server/portal';
import { switchPersona, type PortalKey } from '@/server/actions/auth';
import { EntryBrand } from '../_shell/EntryBrand';
import { ENTRY_PORTALS } from '../_shell/entry-portals';
import { SignInForm } from './SignInForm';
import '../_shell/entry.css';
import './sign-in.css';

export const metadata: Metadata = { title: 'Sign in' };
export const dynamic = 'force-dynamic';

const COPY = {
  en: {
    title: 'Sign in', portals: 'Choose a portal', lede: 'We send a one-time code to the mobile number on your account.',
    neverAsk: 'We will never ask for your OTP, PIN or card number by phone, email or WhatsApp.',
    idLabel: { c: 'Mobile number', other: 'Mobile number or work email' },
    idHint: { c: '10-digit mobile number registered on your policy', other: 'The code goes to the mobile number on your account' },
    send: 'Send code', sending: 'Sending…', codeLabel: 'One-time code', codeHint: 'Sent to {to}. It expires in 10 minutes.',
    verify: 'Verify and sign in', verifying: 'Checking…', demoCode: 'Demo code', demoNote: 'No SMS is sent in this demo; the code is shown here instead.',
    change: 'Use a different number', genericSent: 'If an account exists for this email, a code was sent to its mobile number.',
    demoTitle: 'Try with a demo profile', demoAction: 'Enter demo', demoPending: 'Opening…', moreProfiles: 'Other demo profiles',
    unavailable: 'Sign-in is unavailable right now. Try again in a minute.', demoOff: 'Demo personas are switched off in this environment.',
    persona: 'That persona is not available.', back: 'Welcome page', demo: 'Demo', story: 'A clear record at every handoff.', sample: 'Fictional insurer. Use sample data only.',
  },
  hi: {
    title: 'साइन इन', portals: 'पोर्टल चुनें', lede: 'हम आपके खाते के मोबाइल नंबर पर एक बार का कोड भेजते हैं।',
    neverAsk: 'हम फ़ोन, ईमेल या व्हाट्सऐप पर कभी भी आपका OTP, PIN या कार्ड नंबर नहीं माँगेंगे।',
    idLabel: { c: 'मोबाइल नंबर', other: 'मोबाइल नंबर या कार्य ईमेल' },
    idHint: { c: 'पॉलिसी पर दर्ज 10 अंकों का मोबाइल नंबर', other: 'कोड आपके खाते के मोबाइल नंबर पर जाता है' },
    send: 'कोड भेजें', sending: 'भेजा जा रहा है…', codeLabel: 'एक बार का कोड', codeHint: '{to} पर भेजा गया। यह 10 मिनट में समाप्त होगा।',
    verify: 'पुष्टि करें और साइन इन करें', verifying: 'जाँच हो रही है…', demoCode: 'डेमो कोड', demoNote: 'इस डेमो में SMS नहीं भेजा जाता; कोड यहीं दिखाया गया है।',
    change: 'दूसरा नंबर इस्तेमाल करें', genericSent: 'यदि इस ईमेल का खाता है, तो उसके मोबाइल पर कोड भेजा गया है।',
    demoTitle: 'डेमो प्रोफ़ाइल आज़माएँ', demoAction: 'डेमो खोलें', demoPending: 'खोल रहे हैं…', moreProfiles: 'अन्य डेमो प्रोफ़ाइल',
    unavailable: 'साइन-इन अभी उपलब्ध नहीं है। एक मिनट बाद फिर कोशिश करें।', demoOff: 'इस वातावरण में डेमो पर्सोना बंद हैं।',
    persona: 'यह पर्सोना उपलब्ध नहीं है।', back: 'स्वागत पेज', demo: 'डेमो', story: 'हर चरण का पूरा रिकॉर्ड।', sample: 'काल्पनिक बीमाकर्ता। केवल नमूना डेटा इस्तेमाल करें।',
  },
} as const;

function DemoProfile({ profile, portal, actionLabel, pending }: {
  profile: DemoState['personas'][number];
  portal: PortalKey;
  actionLabel: string;
  pending: string;
}) {
  return (
    <form action={switchPersona} className="signin__profile">
      <input type="hidden" name="userId" value={profile.id} />
      <input type="hidden" name="portal" value={portal} />
      <span className="signin__profile-icon"><Icon name="user" size={20} /></span>
      <div className="signin__profile-text" id={`demo-${profile.persona}`}>
        <strong>{profile.name}</strong>
        <span>{profile.roleLabel}</span>
      </div>
      <SubmitButton variant="secondary" pendingLabel={pending} aria-describedby={`demo-${profile.persona}`}>{actionLabel}</SubmitButton>
    </form>
  );
}

export default async function SignInPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const door = ENTRY_PORTALS.find((entry) => entry.key === sp.portal) ?? ENTRY_PORTALS[0];
  const next = typeof sp.next === 'string' ? sp.next : '';
  const error = typeof sp.error === 'string' ? sp.error : null;
  const [locale, session] = await Promise.all([getLocale(), getSessionState()]);
  if (session.status === 'ready') redirect(PORTAL_PATH[portalOf(session.actor)]);
  const t = COPY[locale];
  const demo = await demoState().catch(() => ({ enabled: false, clockOffsetMs: 0, personas: [] }));
  const eligible = demo.personas.filter((profile) => profile.portal === door.portal);
  const featured = door.demoProfiles
    .map((persona) => eligible.find((profile) => profile.persona === persona))
    .filter((profile) => profile !== undefined);
  const [primaryProfile = eligible[0], ...otherProfiles] = featured;

  return (
    <div className="signin" data-portal={door.portal}>
      <header className="entry-bar">
        <div className="entry-wrap entry-bar__inner">
          <EntryBrand demoLabel={t.demo} />
          <div className="entry-bar__controls">
            <Link className="signin__back" href="/">{t.back}</Link>
            <LanguageSwitch current={locale} />
          </div>
        </div>
      </header>
      <main id="main-content" className="entry-wrap signin__layout">
        <section className="signin__main" aria-labelledby="signin-title">
          <header className="signin__heading">
            <h1 id="signin-title">{t.title}</h1>
            <p>{t.lede}</p>
          </header>
          <nav aria-label={t.portals} className="signin__doors">
            {ENTRY_PORTALS.map((entry) => (
              <Link key={entry.key} href={entry.key === door.key && next ? { pathname: '/sign-in', query: { portal: entry.key, next } } : `/sign-in?portal=${entry.key}`}
                aria-current={entry.key === door.key ? 'page' : undefined} className="signin__door">
                <Icon name={entry.icon} size={18} />
                {entry.name[locale]}
              </Link>
            ))}
          </nav>
          <div className="signin__body">
            {error === 'unavailable' ? <Alert tone="critical" role="alert">{t.unavailable}</Alert> : null}
            {error === 'demo-off' ? <Alert tone="warning" role="alert">{t.demoOff}</Alert> : null}
            {error === 'persona' ? <Alert tone="warning" role="alert">{t.persona}</Alert> : null}
            <SignInForm
              key={door.key}
              portal={door.key}
              next={next}
              copy={{
                idLabel: door.key === 'c' ? t.idLabel.c : t.idLabel.other,
                idHint: door.key === 'c' ? t.idHint.c : t.idHint.other,
                idPlaceholder: door.key === 'c' ? '98765 43210' : 'name@abhaya-demo.example',
                send: t.send, sending: t.sending, codeLabel: t.codeLabel, codeHint: t.codeHint, verify: t.verify, verifying: t.verifying,
                demoCode: t.demoCode, demoNote: t.demoNote, change: t.change, genericSent: t.genericSent,
              }}
            />
          </div>
          {demo.enabled && primaryProfile ? (
            <section key={door.key} className="signin__demo" aria-labelledby="demo-profile-title">
              <h2 id="demo-profile-title">{t.demoTitle}</h2>
              <DemoProfile profile={primaryProfile} portal={door.key} actionLabel={t.demoAction} pending={t.demoPending} />
              {otherProfiles.length > 0 && (
                <details className="signin__more">
                  <summary>{t.moreProfiles}</summary>
                  <div className="signin__options">
                    {otherProfiles.map((profile) => (
                      <DemoProfile key={profile.id} profile={profile} portal={door.key} actionLabel={t.demoAction} pending={t.demoPending} />
                    ))}
                  </div>
                </details>
              )}
            </section>
          ) : null}
          <p className="signin__trust"><Icon name="shield" size={16} />{t.neverAsk}</p>
          <p className="signin__sample">{t.sample}</p>
        </section>
        <aside className="signin__story" aria-label={door.name[locale]}>
          <div className="signin__story-copy">
            <span className="signin__story-icon"><Icon name={door.icon} size={24} /></span>
            <p className="signin__story-label">{door.name[locale]}</p>
            <h2>{t.story}</h2>
            <p>{door.description[locale]}</p>
          </div>
          <Image src="/claim-record.svg" width={720} height={520} alt="" unoptimized className="entry-art" />
        </aside>
      </main>
    </div>
  );
}
