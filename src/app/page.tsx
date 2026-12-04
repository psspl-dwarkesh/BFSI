import type { Metadata } from 'next';
import Link from 'next/link';
import { getLocale } from '@/i18n';
import { LanguageSwitch, Icon } from '@/ui';
import { EntryBrand } from './_shell/EntryBrand';
import { ENTRY_PORTALS } from './_shell/entry-portals';
import { PublicClaimFlow } from './_shell/PublicClaimFlow';
import { WelcomeClaimJourney } from './_shell/WelcomeClaimJourney';
import { WelcomeDecisionTrail } from './_shell/WelcomeDecisionTrail';
import './_shell/entry.css';
import './_shell/public-claim-flow.css';
import './landing.css';

export const metadata: Metadata = { title: { absolute: 'Abhaya Insurance (demo) · Claims and renewals portal' } };

const JOURNEYS = [
  { title: 'Health reimbursement', steps: 'The customer submits their documents. A processor checks the bill against the policy and records the payment reference.' },
  { title: 'Cashless at the hospital desk', steps: 'The hospital requests pre-authorisation. The rules or a medical officer decide, then the team reviews the discharge bill line by line.' },
  { title: 'Renewal after a claim', steps: 'The agent reviews the renewal risk. The customer sees what changed in their premium before paying by UPI.' },
  { title: 'Claim rejection and appeal', steps: 'A manager reviews the recommendation and a three-member committee decides. The decision letter explains who decided and how to appeal.' },
];

export default async function Home() {
  const locale = await getLocale();
  return (
    <div className="landing">
      <a className="ui-skip-link" href="#main-content">Skip to content</a>
      <header className="entry-bar landing__top">
        <div className="entry-wrap entry-bar__inner">
          <EntryBrand demoLabel={locale === 'hi' ? 'डेमो' : 'Demo'} />
          <nav aria-label="Site" className="landing__nav">
            <a href="#doors-title">Portals</a>
            <a href="#flow-title">Workflow</a>
            <a href="#controls-title">Controls</a>
          </nav>
          <div className="entry-bar__controls">
            <LanguageSwitch current={locale} />
            <Link href="/sign-in" className="ui-btn ui-btn--primary">Sign in</Link>
          </div>
        </div>
      </header>
      <main id="main-content" tabIndex={-1}>
        <section className="landing__hero" aria-labelledby="hero-title">
          <div className="entry-wrap landing__hero-inner">
            <div className="landing__hero-copy">
              <p className="landing__kicker">Claims and renewals</p>
              <h1 id="hero-title">Follow the claim. <em>See the decision.</em></h1>
              <p className="landing__lede">Track health and motor claims through every handoff, see why decisions were made, and understand what changed at renewal.</p>
              <div className="landing__actions">
                <a href="#doors-title" className="ui-btn ui-btn--lg landing__primary">Explore the portals</a>
                <a href="#flow-title" className="ui-btn ui-btn--lg landing__secondary">See the claim workflow</a>
              </div>
              <p className="landing__sample"><Icon name="shield" size={16} /> Fictional insurer. Synthetic data only.</p>
            </div>
            <WelcomeClaimJourney locale={locale} />
          </div>
        </section>

        <div className="entry-wrap landing__sections">
          <section className="landing__section" aria-labelledby="doors-title">
            <h2 id="doors-title">Choose your portal</h2>
            <ul className="landing__doors">
              {ENTRY_PORTALS.map((door) => (
                <li key={door.key}>
                  <Link href={`/sign-in?portal=${door.key}`} className="landing__door" data-portal={door.portal}>
                    <span className="landing__door-icon"><Icon name={door.icon} size={22} /></span>
                    <strong>{door.name[locale]}</strong>
                    <span>{door.description[locale]}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section className="landing__section" aria-labelledby="flow-title">
            <div className="landing__workflow">
              <div className="landing__workflow-copy">
                <h2 id="flow-title">How a claim moves between desks</h2>
                <p>{locale === 'hi'
                  ? 'दस्तावेज़, समीक्षा और फैसले की वजह उसी क्लेम रिकॉर्ड में रहती हैं।'
                  : 'The supporting documents, coverage review and reason for the decision stay with the same claim record.'}</p>
                <PublicClaimFlow locale={locale} />
              </div>
              <div className="landing__workflow-art">
                <WelcomeDecisionTrail locale={locale} />
              </div>
            </div>
          </section>

          <section className="landing__section" aria-labelledby="journeys-title">
            <h2 id="journeys-title">From first report to renewal</h2>
            <ul className="landing__journeys">
              {JOURNEYS.map((journey) => (
                <li key={journey.title}><h3>{journey.title}</h3><p>{journey.steps}</p></li>
              ))}
            </ul>
          </section>

          <section className="landing__section" aria-labelledby="controls-title">
            <h2 id="controls-title">Controls and integrations</h2>
            <div className="landing__cols">
              <div>
                <h3>Implemented controls</h3>
                <ul>
                  <li>Claim and renewal state transitions enforced in the database</li>
                  <li>Coverage, deduction, fraud, triage, propensity and quote engines</li>
                  <li>Authority limits, maker-checker and hash-chained audit</li>
                  <li>Versioned configuration with testing, approval and scheduling</li>
                </ul>
              </div>
              <div>
                <h3>Simulated services and data</h3>
                <ul>
                  <li>SMS, WhatsApp and email appear in the notification centre</li>
                  <li>Bank payouts, penny-drop, UPI AutoPay and the payment gateway</li>
                  <li>Document OCR, damage estimates and regulator registries</li>
                  <li>People, policies, hospitals and garages</li>
                </ul>
              </div>
            </div>
          </section>
        </div>
      </main>
      <footer className="landing__footer">
        <div className="entry-wrap">
          <p>Abhaya Insurance is a fictional insurer created for demonstration. It is not registered with IRDAI and sells nothing. Do not enter real personal, medical or bank details.</p>
        </div>
      </footer>
    </div>
  );
}
