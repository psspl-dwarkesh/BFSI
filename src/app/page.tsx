import type { Metadata } from 'next';
import Link from 'next/link';
import { getLocale } from '@/i18n';
import { LanguageSwitch, Icon } from '@/ui';
import { ROLE_LABELS } from '@/server/core/types';
import { EntryBrand } from './_shell/EntryBrand';
import { ENTRY_PORTALS } from './_shell/entry-portals';
import { SiteFooter } from './_shell/SiteFooter';
import { WelcomeClaimJourney } from './_shell/WelcomeClaimJourney';
import { WelcomeDecisionTrail } from './_shell/WelcomeDecisionTrail';
import { ClaimPipeline } from './_shell/landing/ClaimPipeline';
import { ClaimTour } from './_shell/landing/ClaimTour';
import { CountUp } from './_shell/landing/CountUp';
import { PortalRing } from './_shell/landing/PortalRing';
import { Reveal } from './_shell/landing/Reveal';
import { SCREENS } from './_shell/landing/screens';
import './_shell/entry.css';
import './landing.css';

// Browser tab title in the reader's language (WCAG 2.2 success criterion 2.4.2).
export async function generateMetadata(): Promise<Metadata> {
  return { title: { absolute: (await getLocale()) === 'hi' ? 'Abhaya Insurance · क्लेम और रिन्यूअल' : 'Abhaya Insurance · Claims and renewals' } };
}

type Copy = { en: string; hi: string };

const STEPS: Array<{ title: Copy; body: Copy }> = [
  {
    title: { en: 'The claim is reported', hi: 'क्लेम दर्ज होता है' },
    body: { en: 'The policyholder, hospital desk or garage files it with the documents. Cover and waiting periods are checked straight away.', hi: 'पॉलिसीधारक, अस्पताल डेस्क या गैराज दस्तावेज़ों के साथ क्लेम दर्ज करते हैं। कवर और प्रतीक्षा अवधि तुरंत जाँची जाती है।' },
  },
  {
    title: { en: 'Documents are checked', hi: 'दस्तावेज़ जाँचे जाते हैं' },
    body: { en: 'A processor works through the checklist. Anything missing goes back as one query with a 15-day clock.', hi: 'प्रोसेसर चेकलिस्ट से मिलान करता है। जो कम है, वह 15 दिन की समय-सीमा के साथ एक ही प्रश्न में जाता है।' },
  },
  {
    title: { en: 'Coverage is applied', hi: 'कवरेज लागू होता है' },
    body: { en: 'Sum insured, sub-limits and non-payable items are applied. Every deduction carries a reason code.', hi: 'बीमा राशि, उप-सीमाएँ और गैर-देय मदें लागू होती हैं। हर कटौती के साथ कारण कोड होता है।' },
  },
  {
    title: { en: 'Someone accountable decides', hi: 'ज़िम्मेदार व्यक्ति निर्णय लेता है' },
    body: { en: 'Authority limits send the claim to the right person. A rejection needs a three-member committee.', hi: 'अधिकार सीमा क्लेम को सही व्यक्ति तक भेजती है। अस्वीकृति के लिए तीन सदस्यों की समिति ज़रूरी है।' },
  },
  {
    title: { en: 'The money moves', hi: 'भुगतान होता है' },
    body: { en: 'The bank account is verified before release. The payment reference is saved on the claim.', hi: 'जारी करने से पहले बैंक खाता सत्यापित होता है। भुगतान रेफ़रेंस क्लेम पर दर्ज होता है।' },
  },
  {
    title: { en: 'The renewal remembers', hi: 'रिन्यूअल याद रखता है' },
    body: { en: 'Claim history feeds the renewal score. The customer sees what changed in the premium, and why.', hi: 'क्लेम का इतिहास रिन्यूअल स्कोर में जुड़ता है। ग्राहक देखते हैं कि प्रीमियम में क्या बदला और क्यों।' },
  },
];

const CONTROLS: Copy[] = [
  { en: 'Claim and renewal states enforced in the database', hi: 'क्लेम और रिन्यूअल की स्थितियाँ डेटाबेस में लागू' },
  { en: 'Coverage, deduction, fraud, triage and quote engines', hi: 'कवरेज, कटौती, धोखाधड़ी, ट्राइएज और कोट इंजन' },
  { en: 'Authority limits and maker-checker on every decision', hi: 'हर निर्णय पर अधिकार सीमा और मेकर-चेकर' },
  { en: 'Hash-chained audit trail for every change', hi: 'हर बदलाव का हैश-चेन ऑडिट ट्रेल' },
  { en: 'Versioned rules with testing, approval and scheduling', hi: 'वर्ज़न वाले नियम, टेस्टिंग, मंज़ूरी और शेड्यूलिंग के साथ' },
  { en: 'Promise clocks on every claim, visible to the customer', hi: 'हर क्लेम पर समय-सीमा, ग्राहक को दिखाई देती है' },
  { en: 'Updates by SMS, WhatsApp and email', hi: 'SMS, व्हाट्सऐप और ईमेल से अपडेट' },
  { en: 'Payouts with penny-drop checks and UPI AutoPay for renewals', hi: 'पेनी-ड्रॉप जाँच के साथ भुगतान, रिन्यूअल के लिए UPI ऑटोपे' },
];

export default async function Home() {
  const locale = await getLocale();
  const hi = locale === 'hi';
  const roles = Object.keys(ROLE_LABELS).length;
  return (
    <div className="landing">
      <a className="ui-skip-link" href="#main-content">{hi ? 'सामग्री पर जाएँ' : 'Skip to content'}</a>
      <header className="landing__bar">
        <EntryBrand />
        <div className="landing__bar-end">
          <LanguageSwitch current={locale} />
          <Link href="/sign-in" className="ui-btn ui-btn--primary landing__signin">
            {hi ? 'साइन इन' : 'Sign in'} <Icon name="chevron-right" size={16} />
          </Link>
        </div>
      </header>

      <main id="main-content" tabIndex={-1}>
        {/* ---------------- hero ---------------- */}
        <section className="landing__hero" aria-labelledby="hero-title">
          <div className="landing__wrap landing__hero-inner">
            <div className="landing__hero-copy">
              <p className="landing__kicker">{hi ? 'क्लेम और रिन्यूअल' : 'Claims and renewals'}</p>
              <h1 id="hero-title">
                {hi ? 'क्लेम को फ़ॉलो करें।' : 'Follow the claim.'} <em>{hi ? 'फ़ैसला देखें।' : 'See the decision.'}</em>
              </h1>
              <p className="landing__lede">
                {hi
                  ? 'हेल्थ और मोटर क्लेम को हर चरण में ट्रैक करें, देखें कि फ़ैसले क्यों लिए गए, और समझें कि रिन्यूअल पर क्या बदला।'
                  : 'Track health and motor claims through every handoff. See why each decision was made, and what changed at renewal.'}
              </p>
              <div className="landing__actions">
                <Link href="/sign-in" className="ui-btn ui-btn--lg landing__primary">
                  {hi ? 'पोर्टल खोलें' : 'Open the portal'} <Icon name="chevron-right" size={18} />
                </Link>
                <a href="#how" className="ui-btn ui-btn--lg landing__secondary">{hi ? 'क्लेम कैसे आगे बढ़ता है' : 'See how a claim moves'}</a>
              </div>
            </div>
            <div className="landing__hero-art">
              <WelcomeClaimJourney locale={locale} />
              <div className="landing__metrics">
                <div className="landing__metric"><CountUp to={ENTRY_PORTALS.length} /><span>{hi ? 'पोर्टल: ग्राहक, पार्टनर, ऑपरेशंस, एडमिन' : 'Portals: customer, partner, operations, admin'}</span></div>
                <div className="landing__metric"><CountUp to={roles} /><span>{hi ? 'भूमिकाएँ, हर एक की अपनी सीमा' : 'Roles, each with its own limits'}</span></div>
                <div className="landing__metric"><CountUp to={SCREENS.length} /><span>{hi ? 'मुख्य स्क्रीन, एक क्लेम रिकॉर्ड' : 'Core screens, one claim record'}</span></div>
                <div className="landing__metric-note"><span>{hi ? 'रिपोर्ट से रिन्यूअल' : 'Report to renewal'}</span></div>
              </div>
            </div>
          </div>
        </section>

        <div className="landing__wrap landing__sections">
          {/* ---------------- how it works ---------------- */}
          <section className="landing__section" aria-labelledby="how-title" id="how">
            <Reveal>
              <div className="landing__head">
                <div>
                  <p className="landing__eyebrow">{hi ? 'यह कैसे काम करता है' : 'How it works'}</p>
                  <h2 id="how-title">{hi ? <>रिपोर्ट से रिन्यूअल तक, <em>एक रिकॉर्ड।</em></> : <>From report to renewal, <em>one record.</em></>}</h2>
                </div>
                <p className="landing__head-lede">
                  {hi
                    ? 'हर डेस्क एक ही क्लेम रिकॉर्ड पर काम करती है। दस्तावेज़, कवरेज की समीक्षा और निर्णय का कारण क्लेम के साथ रहते हैं।'
                    : 'Every desk works on the same claim record. The documents, the coverage review and the reason for the decision stay with the claim.'}
                </p>
              </div>
            </Reveal>
            <Reveal>
              <div className="landing__how">
                <div className="landing__card landing__card--pad">
                  <ClaimPipeline locale={locale} />
                </div>
                <ol className="landing__steps">
                  {STEPS.map((step, i) => (
                    <li key={step.title.en}>
                      <span className="landing__step-n">{String(i + 1).padStart(2, '0')}</span>
                      <div>
                        <strong>{step.title[locale]}</strong>
                        <p>{step.body[locale]}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </Reveal>
          </section>

          {/* ---------------- one claim, end to end ---------------- */}
          <section className="landing__section" aria-labelledby="journey-title" id="journey">
            <Reveal>
              <div className="landing__head">
                <div>
                  <p className="landing__eyebrow">{hi ? 'एक क्लेम, शुरू से अंत तक' : 'One claim, end to end'}</p>
                  <h2 id="journey-title">{hi ? <>हर हैंडऑफ़, <em>एक ही क्लेम।</em></> : <>Every handoff, <em>one claim.</em></>}</h2>
                </div>
                <p className="landing__head-lede">
                  {hi
                    ? 'CLM-104210, एक डे-केयर प्रतिपूर्ति क्लेम, को हर डेस्क से गुज़रते देखें। किसी भी पड़ाव को पोर्टल में खोलकर पूरा रिकॉर्ड देखें।'
                    : 'Follow CLM-104210, a day-care reimbursement, past every desk it reaches. Open any stop in the portal to see the full record.'}
                </p>
              </div>
            </Reveal>
            <Reveal>
              <ClaimTour locale={locale} />
            </Reveal>
          </section>

          {/* ---------------- portal screens ---------------- */}
          <section className="landing__section" aria-labelledby="screens-title" id="screens">
            <Reveal>
              <div className="landing__head">
                <div>
                  <p className="landing__eyebrow">{hi ? 'पोर्टल' : 'The portal'}</p>
                  <h2 id="screens-title">{hi ? <>{SCREENS.length} स्क्रीन, <em>एक क्लेम।</em></> : <>{SCREENS.length} screens, <em>one claim.</em></>}</h2>
                </div>
                <p className="landing__head-lede">
                  {hi
                    ? 'ग्राहक, पार्टनर, ऑपरेशंस और एडमिन अपने-अपने पोर्टल में काम करते हैं। हर स्क्रीन एक ही क्लेम रिकॉर्ड पढ़ती और लिखती है।'
                    : 'Customers, partners, operations and admins each work in their own portal. Every screen reads and writes the same claim record.'}
                </p>
              </div>
            </Reveal>
            <Reveal>
              <div className="landing__screens">
                <PortalRing locale={locale} />
                <ul className="landing__screen-grid">
                  {SCREENS.map((screen) => (
                    <li key={screen.n}>
                      <Link href={screen.href} className="landing__screen">
                        <span className="landing__screen-n">{screen.n}</span>
                        <span className="landing__screen-text">
                          <strong>{screen.title[locale]}</strong>
                          <span>{screen.desc[locale]}</span>
                          <small>{screen.portal[locale]}</small>
                        </span>
                        <Icon name="chevron-right" size={16} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>
          </section>

          {/* ---------------- controls ---------------- */}
          <section className="landing__section" aria-labelledby="controls-title" id="controls">
            <Reveal>
              <div className="landing__head">
                <div>
                  <p className="landing__eyebrow">{hi ? 'नियंत्रण' : 'Controls'}</p>
                  <h2 id="controls-title">{hi ? <>हर निर्णय <em>रिकॉर्ड पर।</em></> : <>Every decision <em>on record.</em></>}</h2>
                </div>
                <p className="landing__head-lede">
                  {hi
                    ? 'हर डेस्क क्लेम पर एक हस्ताक्षरित प्रविष्टि जोड़ती है। निर्णय रिकॉर्ड में लिखा जाता है और ऑडिट चेन सत्यापित होती है।'
                    : 'Each desk adds a signed entry to the claim. The outcome is written back to the record and the audit chain is verified.'}
                </p>
              </div>
            </Reveal>
            <Reveal>
              <div className="landing__controls">
                <div className="landing__card landing__card--pad">
                  <ul className="landing__checks">
                    {CONTROLS.map((item) => (
                      <li key={item.en}>
                        <span className="landing__tick"><Icon name="check" size={12} strokeWidth={2.5} /></span>
                        {item[locale]}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="landing__card landing__card--pad landing__trail">
                  <WelcomeDecisionTrail locale={locale} />
                </div>
              </div>
            </Reveal>
          </section>

          {/* ---------------- closing band ---------------- */}
          <Reveal>
            <div className="landing__band">
              <div>
                <h2>{hi ? <>एक क्लेम से <em>शुरू करें।</em></> : <>Start with <em>one claim.</em></>}</h2>
                <p>
                  {hi
                    ? 'साइन इन करें और अस्पताल डेस्क से भुगतान तक क्लेम को फ़ॉलो करें। पॉलिसीधारक साइन इन करके नया क्लेम दर्ज करते हैं।'
                    : 'Sign in to follow a claim from the hospital desk to the payout. Policyholders sign in to start a new claim.'}
                </p>
              </div>
              <div className="landing__band-cta">
                <Link href="/sign-in" className="ui-btn ui-btn--lg landing__band-primary">
                  {hi ? 'पोर्टल खोलें' : 'Open the portal'} <Icon name="chevron-right" size={18} />
                </Link>
                <Link href="/report" className="ui-btn ui-btn--lg landing__band-secondary">{hi ? 'हमारे ग्राहक से दुर्घटना की सूचना दें' : 'Report an accident with our customer'}</Link>
              </div>
            </div>
          </Reveal>
        </div>
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}
