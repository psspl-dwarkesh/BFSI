import Link from 'next/link';
import { getDictionary, type Locale } from '@/i18n/shared';
import { Icon } from '../Icon';
import { BrandMark } from './BrandMark';

export interface ComplianceFooterProps {
  locale?: Locale;
  /** Placeholder routes until the grievance pages exist. */
  groHref?: string;
  bimaBharosaHref?: string;
  ombudsmanHref?: string;
  privacyHref?: string;
  termsHref?: string;
  accessibilityHref?: string;
}

/**
 * Customer-page compliance footer (§21.3): brand and anti-phishing note, the grievance ladder GRO → Bima Bharosa → Insurance
 * Ombudsman, and the legal links.
 */
export function ComplianceFooter({
  locale = 'en',
  groHref = '/c/help/grievance',
  bimaBharosaHref = '/c/help/grievance#bima-bharosa',
  ombudsmanHref = '/c/help/grievance#ombudsman',
  privacyHref = '/c/help/privacy',
  termsHref = '/c/help/terms',
  accessibilityHref = '/c/help/accessibility',
}: ComplianceFooterProps) {
  const f = getDictionary(locale).footer;
  const steps = [
    { href: groHref, title: f.stepGro, detail: f.stepGroDetail },
    { href: bimaBharosaHref, title: f.stepBimaBharosa, detail: f.stepBimaBharosaDetail },
    { href: ombudsmanHref, title: f.stepOmbudsman, detail: f.stepOmbudsmanDetail },
  ];
  const hi = locale === 'hi';
  return (
    <footer className="ui-compliance">
      <div className="ui-compliance__inner">
        <div className="ui-compliance__brand">
          <span className="ui-compliance__logo"><BrandMark size={30} />Abhaya Insurance</span>
          <p className="ui-compliance__tag">{hi ? 'स्वास्थ्य और मोटर कवर। हर क्लेम का पूरा रिकॉर्ड।' : 'Health and motor cover. A clear record for every claim.'}</p>
          <p className="ui-compliance__safe">
            <Icon name="shield-check" size={18} />
            <span>{f.neverAsk}</span>
          </p>
        </div>
        <section className="ui-compliance__grievance" aria-labelledby="ui-grievance-title">
          <h2 id="ui-grievance-title" className="ui-compliance__title">{f.grievanceTitle}</h2>
          <p className="ui-compliance__intro">{f.grievanceIntro}</p>
          <ol className="ui-ladder">
            {steps.map((s, i) => (
              <li key={s.title} className="ui-ladder__step">
                <span className="ui-ladder__n" aria-hidden="true">{i + 1}</span>
                <span className="ui-ladder__text">
                  <Link href={s.href}>{s.title}</Link>
                  <span className="ui-ladder__detail">{s.detail}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>
      <div className="ui-compliance__bottom">
        <p className="ui-compliance__reg">© {new Date().getFullYear()} Abhaya Insurance</p>
        <ul className="ui-compliance__links">
          <li><Link href={privacyHref}>{f.privacy}</Link></li>
          <li><Link href={termsHref}>{f.terms}</Link></li>
          <li><Link href={accessibilityHref}>{f.accessibility}</Link></li>
        </ul>
      </div>
    </footer>
  );
}
