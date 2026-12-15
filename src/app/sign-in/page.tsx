import type { Metadata } from 'next';
import { QUICK_ROLES } from '@/server/auth/quick-roles';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getLocale } from '@/i18n';
import { Alert, BrandMark, ButtonLink, LanguageSwitch, Icon } from '@/ui';
import { getSessionState } from '@/server/session';
import { quickSignInState, PORTAL_KEY, PORTAL_PATH, portalOf } from '@/server/portal';
import { ENTRY_PORTALS } from '../_shell/entry-portals';
import { ROLE_PASSWORD } from '@/server/auth/sign-in-password';
import { ROLE_LABELS } from '@/server/core/types';
import { SignInPanel } from './SignInPanel';
import './sign-in.css';

// Browser tab title in the reader's language (WCAG 2.2 success criterion 2.4.2); the root layout adds the brand.
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLocale()) === 'hi' ? 'साइन इन' : 'Sign in' };
}
export const dynamic = 'force-dynamic';

const COPY = {
  en: {
    title: 'Sign in to Abhaya Insurance', lede: 'Use your work email or mobile number and your password.',
    neverAsk: 'We will never ask for your password, OTP, PIN or card number by phone, email or WhatsApp.',
    idLabel: 'Email or mobile number', passwordLabel: 'Password', show: 'Show password', hide: 'Hide password',
    submit: 'Sign in', submitting: 'Signing in…', busy: 'Signing in…',
    peopleTitle: 'Sign in as a role', peopleSub: 'Click a person to sign in at once. Each role sees only what it is allowed to.',
    unavailable: 'Sign-in is unavailable right now. Try again in a minute.', demoOff: 'Quick sign-in is switched off here.',
    persona: 'That account is not available.', back: 'Welcome page', story: 'A clear record at every handoff.',
    storyText: 'Customers, hospitals, garages, claim teams and admins work from one record, from first report to renewal.',
    facts: { portals: 'portals', roles: 'roles' }, foot: 'On a shared device? Sign out when you finish.',
    signedInAs: 'You are signed in as', continueTo: 'Continue to', orSwitch: 'Or pick another role below to switch.', portal: 'portal',
  },
  hi: {
    title: 'अभय इंश्योरेंस में साइन इन करें', lede: 'अपना कार्य ईमेल या मोबाइल नंबर और पासवर्ड डालें।',
    neverAsk: 'हम फ़ोन, ईमेल या व्हाट्सऐप पर कभी भी आपका पासवर्ड, OTP, PIN या कार्ड नंबर नहीं माँगेंगे।',
    idLabel: 'ईमेल या मोबाइल नंबर', passwordLabel: 'पासवर्ड', show: 'पासवर्ड दिखाएँ', hide: 'पासवर्ड छिपाएँ',
    submit: 'साइन इन', submitting: 'साइन इन हो रहा है…', busy: 'साइन इन हो रहा है…',
    peopleTitle: 'भूमिका के रूप में साइन इन करें', peopleSub: 'किसी व्यक्ति पर क्लिक करें और तुरंत साइन इन करें। हर भूमिका केवल अपनी अनुमति वाला काम देखती है।',
    unavailable: 'साइन-इन अभी उपलब्ध नहीं है। एक मिनट बाद फिर कोशिश करें।', demoOff: 'यहाँ तुरंत साइन इन बंद है।',
    persona: 'यह खाता उपलब्ध नहीं है।', back: 'स्वागत पेज', story: 'हर चरण का पूरा रिकॉर्ड।',
    storyText: 'ग्राहक, अस्पताल, गैराज, क्लेम टीम और एडमिन पहली सूचना से रिन्यूअल तक एक ही रिकॉर्ड पर काम करते हैं।',
    facts: { portals: 'पोर्टल', roles: 'भूमिकाएँ' }, foot: 'साझा डिवाइस पर हैं? काम पूरा होने पर साइन आउट करें।',
    signedInAs: 'आप इस नाम से साइन इन हैं:', continueTo: 'यहाँ जारी रखें:', orSwitch: 'या भूमिका बदलने के लिए नीचे कोई और भूमिका चुनें।', portal: 'पोर्टल',
  },
} as const;

export default async function SignInPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const next = typeof sp.next === 'string' ? sp.next : '';
  const as = typeof sp.as === 'string' ? sp.as : '';
  const error = typeof sp.error === 'string' ? sp.error : null;
  const portalKey = typeof sp.portal === 'string' ? sp.portal : '';
  const [locale, session] = await Promise.all([getLocale(), getSessionState()]);
  let current: { name: string; role: string | null; home: string; portal: string } | null = null;
  if (session.status === 'ready') {
    // Already signed in: a link into this user's own portal (a screen there, their own portal's sign-in, or their own
    // profile) goes straight through. Anything else, plain /sign-in included, shows this page with a way back in, so a
    // signed-in visitor can always reach the role cards and switch.
    const own = portalOf(session.actor);
    const home = PORTAL_PATH[own];
    const wantsOther = as !== '' && as !== session.actor.persona;
    const deepLink = /^\/[\w\-/]*$/.test(next) && next.startsWith(`${home}/`);
    const ownDoor = portalKey === PORTAL_KEY[own] || (as !== '' && as === session.actor.persona);
    if (!wantsOther && (deepLink || ownDoor)) redirect(deepLink ? next : home);
    current = { name: session.actor.name, role: null, home, portal: own };
  }
  const t = COPY[locale];
  const quick = await quickSignInState().catch(() => ({ enabled: false, personas: [] }));
  if (current && session.status === 'ready') current.role = quick.personas.find((p) => p.id === session.actor.id)?.roleLabel ?? null;
  // A link can ask for a profile (?as=ops-medical): it takes the first card so the screen it opens is one that profile can use.
  const wanted = as && !(QUICK_ROLES as readonly string[]).includes(as) ? [as, ...QUICK_ROLES.slice(0, 4)] : [...QUICK_ROLES];
  const portalLabel = (portal: string) => ENTRY_PORTALS.find((e) => e.portal === portal)?.name[locale] ?? portal;
  const people = quick.enabled
    ? wanted.flatMap((persona) => {
        const p = quick.personas.find((x) => x.persona === persona);
        return p ? [{ id: p.id, name: p.name, persona: p.persona, roleLabel: p.roleLabel, loginId: p.loginId, portalLabel: portalLabel(p.portal) }] : [];
      })
    : [];

  return (
    <div className="signin" data-portal="customer">
      <aside className="signin__brand" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element -- decorative SVG art, no optimisation needed */}
        <img src="/claim-record.svg" alt="" className="signin__art" />
        <span className="signin__logo"><BrandMark size={34} />Abhaya Insurance</span>
        <div className="signin__brand-copy">
          <p className="signin__brand-title">{t.story}</p>
          <p className="signin__brand-text">{t.storyText}</p>
        </div>
        <ul className="signin__facts">
          <li><b>{ENTRY_PORTALS.length}</b>{t.facts.portals}</li>
          <li><b>{Object.keys(ROLE_LABELS).length}</b>{t.facts.roles}</li>
        </ul>
      </aside>

      <main id="main-content" className="signin__main">
        <div className="signin__top">
          <Link className="signin__back" href="/"><Icon name="arrow-left" size={16} />{t.back}</Link>
          <LanguageSwitch current={locale} />
        </div>
        <div className="signin__card">
          <header className="signin__head">
            <span className="signin__icon"><Icon name="lock" size={20} /></span>
            <h1>{t.title}</h1>
            <p>{t.lede}</p>
          </header>
          {error === 'unavailable' ? <Alert tone="critical" role="alert">{t.unavailable}</Alert> : null}
          {error === 'demo-off' ? <Alert tone="warning" role="alert">{t.demoOff}</Alert> : null}
          {error === 'persona' ? <Alert tone="warning" role="alert">{t.persona}</Alert> : null}
          {current ? (
            <Alert
              tone="info"
              role="status"
              className="signin__current"
              title={`${t.signedInAs} ${current.name}${current.role ? ` (${current.role})` : ''}`}
              actions={<ButtonLink href={current.home} variant="primary" size="sm" iconEnd="arrow-right">{t.continueTo} {portalLabel(current.portal)} {t.portal}</ButtonLink>}
            >
              {t.orSwitch}
            </Alert>
          ) : null}
          <SignInPanel
            next={next}
            preselect={as}
            people={people}
            rolePassword={quick.enabled ? ROLE_PASSWORD : null}
            copy={{
              idLabel: t.idLabel, idPlaceholder: 'name@company.com', passwordLabel: t.passwordLabel, show: t.show, hide: t.hide,
              submit: t.submit, submitting: t.submitting, peopleTitle: t.peopleTitle, peopleSub: t.peopleSub, busy: t.busy,
            }}
          />
          <p className="signin__trust"><Icon name="shield" size={16} />{t.neverAsk}</p>
        </div>
        <p className="signin__foot">{t.foot}</p>
      </main>
    </div>
  );
}
