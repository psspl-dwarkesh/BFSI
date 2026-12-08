// The PDFs issued for a policy (§7.11): schedule, premium receipt and, for health cover, the 80D certificate.
// Plain links to the route handler, so the browser opens or saves the PDF itself.
import type { Locale } from '@/i18n';
import { DOCUMENT_TITLES, type PolicyDocumentKind } from '@/server/documents/policy-documents';
import { Icon } from '@/ui';

const HINTS: Record<PolicyDocumentKind, { en: string; hi: string }> = {
  schedule: { en: 'Cover, members, add-ons and premium', hi: 'कवर, सदस्य, ऐड-ऑन और प्रीमियम' },
  receipt: { en: 'Proof of the premium you paid', hi: 'चुकाए गए प्रीमियम का प्रमाण' },
  'tax-certificate': { en: 'For your income tax return', hi: 'आयकर रिटर्न के लिए' },
};

export function PolicyDocuments({ policyNo, kinds, locale }: { policyNo: string; kinds: PolicyDocumentKind[]; locale: Locale }) {
  const hi = locale === 'hi';
  return (
    <ul className="cp-docs" role="list">
      {kinds.map((kind) => {
        const href = `/c/policies/${encodeURIComponent(policyNo)}/documents/${kind}`;
        const title = DOCUMENT_TITLES[kind][hi ? 'hi' : 'en'];
        return (
          <li key={kind} className="cp-docs__item">
            <span className="cp-docs__icon" aria-hidden="true"><Icon name="file-text" size={18} /></span>
            <span className="cp-docs__body">
              <span className="cp-docs__title">{title}</span>
              <span className="pg-small pg-muted">{HINTS[kind][hi ? 'hi' : 'en']} · PDF</span>
            </span>
            <span className="cp-docs__actions">
              <a className="ui-btn ui-btn--ghost ui-btn--sm" href={href} target="_blank" rel="noopener" aria-label={`${hi ? 'खोलें' : 'Open'}: ${title}`}>{hi ? 'खोलें' : 'Open'}</a>
              <a className="ui-btn ui-btn--secondary ui-btn--sm" href={`${href}?download=1`} download aria-label={`${hi ? 'डाउनलोड करें' : 'Download'}: ${title}`}>{hi ? 'डाउनलोड' : 'Download'}</a>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
