// Human labels for promise-clock codes (sla/regulatory config keys), so no screen shows a raw code like
// "cashless_initial". Shared by every portal; customers and staff see the same plain words.
import type { Locale } from '@/i18n';

const LABELS: Record<string, { en: string; hi: string }> = {
  registration: { en: 'Acknowledging your claim', hi: 'आपके क्लेम की पावती' },
  cashless_initial: { en: 'Cashless approval', hi: 'कैशलेस स्वीकृति' },
  cashless_enhancement: { en: 'Enhancement decision', hi: 'बढ़ी राशि का निर्णय' },
  preauth_review: { en: 'Pre-authorisation review', hi: 'पूर्व-अनुमोदन समीक्षा' },
  discharge: { en: 'Final discharge approval', hi: 'अंतिम डिस्चार्ज स्वीकृति' },
  cashless_settlement: { en: 'Settling your cashless claim', hi: 'आपके कैशलेस क्लेम का निपटान' },
  reimbursement_settlement: { en: 'Settling your claim', hi: 'आपके क्लेम का निपटान' },
  motor_settlement: { en: 'Settling your motor claim', hi: 'आपके मोटर क्लेम का निपटान' },
  theft_settlement: { en: 'Settling your theft claim', hi: 'आपके चोरी क्लेम का निपटान' },
  survey_report: { en: 'Surveyor report', hi: 'सर्वेयर रिपोर्ट' },
  query_response: { en: 'Time to send the documents', hi: 'दस्तावेज़ भेजने का समय' },
  grievance_resolution: { en: 'Resolving your complaint', hi: 'आपकी शिकायत का समाधान' },
};

export function slaLabel(code: string | null | undefined, locale: Locale): string {
  if (code && LABELS[code]) return LABELS[code][locale];
  return locale === 'hi' ? 'हमारा वादा' : 'Our promise';
}
