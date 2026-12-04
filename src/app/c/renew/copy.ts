// Shared bilingual copy for the renewal checkout (client-safe: no server imports).

export type ActionState = { ok: boolean; message: string | null; code?: string; key?: string } | null;

const ERRORS: Record<string, { en: string; hi: string }> = {
  referred: { en: 'An underwriter is reviewing this renewal. You can pay once they have decided.', hi: 'एक अंडरराइटर इस रिन्यूअल की समीक्षा कर रहे हैं। उनके निर्णय के बाद आप भुगतान कर सकेंगे।' },
  lapsed: { en: 'This policy has lapsed, so it cannot be renewed by payment. You can ask us to reinstate it.', hi: 'यह पॉलिसी लैप्स हो गई है, इसलिए भुगतान से रिन्यू नहीं हो सकती। आप इसे फिर से चालू करने का अनुरोध कर सकते हैं।' },
  reinstatement: { en: 'Your reinstatement request is with our team. They will tell you the next step.', hi: 'आपका पुनः चालू करने का अनुरोध हमारी टीम के पास है। वे आपको अगला कदम बताएँगे।' },
  paid: { en: 'This renewal is already paid.', hi: 'इस रिन्यूअल का भुगतान हो चुका है।' },
  issued: { en: 'This renewal is already complete.', hi: 'यह रिन्यूअल पूरा हो चुका है।' },
  declined: { en: 'This renewal cannot go ahead. Your message from us explains why and what you can do.', hi: 'यह रिन्यूअल आगे नहीं बढ़ सकता। हमारे संदेश में कारण और आपके विकल्प दिए गए हैं।' },
  closed: { en: 'This renewal is closed.', hi: 'यह रिन्यूअल बंद है।' },
  conflict: { en: 'The price was updated since you opened this page. Reload to see the current quote.', hi: 'पेज खोलने के बाद कीमत बदल गई है। मौजूदा कोटेशन देखने के लिए पेज फिर से लोड करें।' },
  review: { en: 'Check and confirm your details before you pay.', hi: 'भुगतान से पहले अपनी जानकारी जाँचें और पुष्टि करें।' },
  not_eligible: { en: 'This renewal needs a full review. Open it to see the details.', hi: 'इस रिन्यूअल की पूरी समीक्षा ज़रूरी है। विवरण देखने के लिए इसे खोलें।' },
  forbidden: { en: 'You cannot make this change on this renewal.', hi: 'आप इस रिन्यूअल पर यह बदलाव नहीं कर सकते।' },
  unauthenticated: { en: 'Your session has ended. Sign in again.', hi: 'आपका सत्र समाप्त हो गया है। फिर से साइन इन करें।' },
  internal: { en: 'Something went wrong on our side. Nothing was saved. Try again in a moment.', hi: 'हमारी ओर से कुछ गड़बड़ हुई। कुछ भी सेव नहीं हुआ। थोड़ी देर में फिर कोशिश करें।' },
  form: { en: 'Check your choices and try again.', hi: 'अपने विकल्प जाँचें और फिर कोशिश करें।' },
  confirm: { en: 'Tick the box to confirm your details are correct.', hi: 'अपनी जानकारी सही होने की पुष्टि के लिए बॉक्स पर टिक करें।' },
  payment_failed: { en: 'Your bank did not approve the payment. No premium was collected. Try again or choose another method.', hi: 'आपके बैंक ने भुगतान मंज़ूर नहीं किया। कोई प्रीमियम नहीं लिया गया। फिर से कोशिश करें या दूसरा तरीका चुनें।' },
};

/** The customer-facing text for an action result: our translation for known codes, else the server's message. */
export function stateText(state: ActionState, hi: boolean): string | null {
  if (!state?.message && !state?.code) return null;
  const known = state.code ? ERRORS[state.code] : undefined;
  if (known) return hi ? known.hi : known.en;
  return state.message;
}

export const METHOD_COPY: Record<string, { en: string; hi: string; hintEn: string; hintHi: string }> = {
  upi: { en: 'UPI', hi: 'UPI', hintEn: 'Approve the request in your UPI app.', hintHi: 'अपने UPI ऐप में अनुरोध मंज़ूर करें।' },
  card: { en: 'Debit or credit card', hi: 'डेबिट या क्रेडिट कार्ड', hintEn: 'Your bank confirms the payment.', hintHi: 'आपका बैंक भुगतान की पुष्टि करता है।' },
  netbanking: { en: 'Net banking', hi: 'नेट बैंकिंग', hintEn: 'Pay from your bank account.', hintHi: 'अपने बैंक खाते से भुगतान करें।' },
  mandate: { en: 'Auto-debit', hi: 'ऑटो-डेबिट', hintEn: '', hintHi: '' },
};

export function methodLabel(method: string, hi: boolean): string {
  const m = METHOD_COPY[method];
  return m ? (hi ? m.hi : m.en) : method;
}

export function relationLabel(relation: string, hi: boolean): string {
  const map: Record<string, [string, string]> = {
    self: ['Self', 'स्वयं'], spouse: ['Spouse', 'जीवनसाथी'], son: ['Son', 'पुत्र'], daughter: ['Daughter', 'पुत्री'], father: ['Father', 'पिता'], mother: ['Mother', 'माता'],
  };
  const v = map[relation];
  return v ? (hi ? v[1] : v[0]) : relation;
}

export function checkoutSteps(hi: boolean) {
  return hi
    ? [{ label: 'कोटेशन' }, { label: 'जानकारी जाँचें' }, { label: 'भुगतान' }, { label: 'पूरा' }]
    : [{ label: 'Quote' }, { label: 'Check details' }, { label: 'Pay' }, { label: 'Done' }];
}
