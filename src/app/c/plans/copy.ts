// Shared bilingual copy for Plans (client-safe: no server imports).

import { formatINR } from '@/server/core/money';
import type { StatusTone } from '@/ui';

export type ActionState = { ok: boolean; message: string | null; code?: string; key?: string } | null;

type Pair = { en: string; hi: string };

const ERRORS: Record<string, Pair> = {
  input: { en: 'Check the details you entered and try again.', hi: 'अपनी भरी हुई जानकारी जाँचें और फिर कोशिश करें।' },
  confirm_cancel: { en: 'Tick the box to confirm you want to cancel this application.', hi: 'यह आवेदन रद्द करने की पुष्टि के लिए बॉक्स पर टिक करें।' },
  payment_failed: { en: 'Your bank did not approve the payment. No premium was collected. Try again or choose another method.', hi: 'आपके बैंक ने भुगतान मंज़ूर नहीं किया। कोई प्रीमियम नहीं लिया गया। फिर से कोशिश करें या दूसरा तरीका चुनें।' },
};

/** The customer-facing text for an action result: our translation for codes this page sets, else the server's (already localised) message. */
export function stateText(state: ActionState, hi: boolean): string | null {
  if (!state?.message && !state?.code) return null;
  const known = state.code ? ERRORS[state.code] : undefined;
  if (known) return hi ? known.hi : known.en;
  return state.message;
}

export const PROPOSAL_STATUS: Record<string, { en: string; hi: string; tone: StatusTone }> = {
  quoted: { en: 'Price ready', hi: 'कीमत तैयार', tone: 'info' },
  accepted: { en: 'Ready to pay', hi: 'भुगतान के लिए तैयार', tone: 'good' },
  referred: { en: 'With an underwriter', hi: 'अंडरराइटर के पास', tone: 'warning' },
  declined: { en: 'Not offered', hi: 'पेश नहीं किया गया', tone: 'neutral' },
  payment_failed: { en: 'Payment not complete', hi: 'भुगतान अधूरा', tone: 'warning' },
  paid: { en: 'Paid, policy on its way', hi: 'भुगतान हुआ, पॉलिसी बन रही है', tone: 'info' },
  issued: { en: 'Policy issued', hi: 'पॉलिसी जारी', tone: 'good' },
  cancelled: { en: 'Cancelled', hi: 'रद्द', tone: 'neutral' },
};

export function statusLabel(status: string, hi: boolean): string {
  const s = PROPOSAL_STATUS[status];
  return s ? (hi ? s.hi : s.en) : status;
}

export const RELATION_COPY: Record<string, Pair> = {
  self: { en: 'Self', hi: 'स्वयं' },
  spouse: { en: 'Spouse', hi: 'जीवनसाथी' },
  son: { en: 'Son', hi: 'पुत्र' },
  daughter: { en: 'Daughter', hi: 'पुत्री' },
  father: { en: 'Father', hi: 'पिता' },
  mother: { en: 'Mother', hi: 'माता' },
  brother: { en: 'Brother', hi: 'भाई' },
  sister: { en: 'Sister', hi: 'बहन' },
  other: { en: 'Other', hi: 'अन्य' },
};

export function relationText(relation: string, hi: boolean): string {
  const r = RELATION_COPY[relation];
  return r ? (hi ? r.hi : r.en) : relation;
}

export const GENDER_COPY: Record<string, Pair> = {
  female: { en: 'Female', hi: 'महिला' },
  male: { en: 'Male', hi: 'पुरुष' },
  other: { en: 'Other', hi: 'अन्य' },
};

/** The four steps of buying a plan, shared by the buy form and the application pages. */
export function buySteps(hi: boolean) {
  return hi
    ? [{ label: 'प्लान चुनें' }, { label: 'सवाल' }, { label: 'भुगतान' }, { label: 'पॉलिसी' }]
    : [{ label: 'Choose' }, { label: 'Questions' }, { label: 'Pay' }, { label: 'Policy' }];
}

/** Where an application is in those steps. */
export function stepFor(status: string): number {
  if (status === 'accepted' || status === 'payment_failed') return 2;
  if (status === 'paid' || status === 'issued') return 3;
  return 1;
}

export const t = (b: Pair, hi: boolean) => (hi ? b.hi : b.en);

/** Rupees in Indian grouping for labels inside option lists (amounts elsewhere use <Amount>). */
export function rupeesText(paise: number, hi: boolean): string {
  return formatINR(paise, { locale: hi ? 'hi' : 'en' });
}
