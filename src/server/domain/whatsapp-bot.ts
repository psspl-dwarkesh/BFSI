// Inbound WhatsApp channel (§6.1 digital intimation, §6.11 status on the customer's channel). A customer writes to
// the business number; the sender is matched to a party by registered mobile and the bot acts as that customer's
// own policyholder account, so it can read and file only what the customer could in the portal.
//
// Menu: claim status, report a claim, renewal due, talk to a person. Anything else goes to the grounded,
// read-only claim assistant. State lives in insure.whatsapp_sessions (keyed by a hash of the number), each
// inbound message id is handled once, and each number is rate limited. Replies use the party's language.

import { createHash, randomUUID } from 'node:crypto';
import type { Ctx } from '../db.ts';
import { DomainError, readDb } from '../db.ts';
import { loadActor } from '../actors.ts';
import { RENEWAL_STATUS_LABELS, hasRole, type ClaimStatus, type ClaimType, type RenewalStatus, type UserActor } from '../core/types.ts';
import { formatINR } from '../core/money.ts';
import { now } from '../clock.ts';
import { customerClaim, customerClaims, customerRenewals } from '../read/customer.ts';
import { createDraft, saveDraft, submitClaim } from './claims/intake.ts';
import { askAssistant, customerStatusLabel, requestHuman } from './assistant.ts';
import { applyDeliveryReceipt } from './notify.ts';
import { mapProviderStatus, maskNumber, messagingConfig, mobileMatchKey, scrub, sendWhatsApp, toE164Digits } from '../adapters/messaging.ts';

export type Lang = 'en' | 'hi';
export type RunResult<T> = { ok: true; data: T } | { ok: false; error: string; code: string };
/** Runs a mutation as the customer (the route passes command() so actions follow the normal command path). */
export type RunAs = <T>(name: string, actor: UserActor, fn: (ctx: Ctx) => Promise<T>) => Promise<RunResult<T>>;

export const RATE_LIMIT = { windowMinutes: 10, maxMessages: 15 };
const SESSION_IDLE_MINUTES = 30;

// ------------------------------------------------------------------------------------------------ pure parsing

export type BotIntent = 'menu' | 'status' | 'report' | 'renewal' | 'human' | 'free';

/** The menu choice in a message: a number 1 to 4, a keyword (English or Hindi), a greeting, or free text. */
export function parseMenuIntent(text: string): BotIntent {
  const t = text.trim().toLowerCase().replace(/[.!?।]+$/u, '').replace(/\s+/g, ' ');
  if (!t || /^(0|menu|start|hi+|hello|hey|namaste|namaskar|help|options|मेनू|नमस्ते|नमस्कार|हेलो)$/u.test(t)) return 'menu';
  if (/^1[.)]?$/.test(t)) return 'status';
  if (/^2[.)]?$/.test(t)) return 'report';
  if (/^3[.)]?$/.test(t)) return 'renewal';
  if (/^4[.)]?$/.test(t)) return 'human';
  if (/\b(human|person|agent|executive|talk to|speak to|speak with|call me|call back|callback|customer care)\b|व्यक्ति|किसी से बात|कॉल/u.test(t)) return 'human';
  if (/\b(renew|renewal|renewals|premium due|policy expir\w*|due date)\b|रिन्यू|नवीनीकरण/u.test(t)) return 'renewal';
  if (/\b(status|track|tracking)\b|where is my claim|claim update|स्थिति|स्टेटस/u.test(t)) return 'status';
  if (/\b(report|file|register|raise|lodge|intimate|new claim|make a claim|accident|stolen|theft|hospitali[sz]ed)\b|क्लेम दर्ज|नया क्लेम|दुर्घटना|चोरी/u.test(t)) return 'report';
  return 'free';
}

export function isCancel(text: string): boolean {
  return /^(cancel|stop|exit|quit|back|रद्द|बंद|वापस)$/iu.test(text.trim().replace(/[.!]+$/, ''));
}

/** A numbered choice between 1 and max, or null. */
export function parseChoice(text: string, max: number): number | null {
  const m = /^\s*(\d{1,2})\s*[.)]?\s*$/.exec(text);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 && n <= max ? n : null;
}

/** A rupee amount (₹, Rs, INR, commas and up to two decimals allowed) as paise, or null. Capped at ₹10 crore. */
export function parseRupees(text: string): number | null {
  const t = text.trim().toLowerCase().replace(/^(₹|rs\.?|inr)\s*/u, '').replace(/\s*(rs\.?|rupees|inr|रुपये|रु\.?)$/u, '').replace(/,/g, '').trim();
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(t)) return null;
  const paise = Math.round(Number(t) * 100);
  return paise > 0 && paise <= 1_000_000_000 ? paise : null;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const IST_MS = 330 * 60_000;

function istToday(at: Date): { y: number; m: number; d: number } {
  const local = new Date(at.getTime() + IST_MS);
  return { y: local.getUTCFullYear(), m: local.getUTCMonth() + 1, d: local.getUTCDate() };
}
function iso(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
function validDate(y: number, m: number, d: number): boolean {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

export type ParsedDate = { ok: true; date: string } | { ok: false; reason: 'invalid' | 'future' | 'too_old' };

/**
 * The date of the loss or admission as YYYY-MM-DD (India time). Accepts today / yesterday (also aaj, kal, आज, कल),
 * day-month-year with - / . or spaces, ISO dates and "3 Dec" style dates. Not in the future, not over three years old.
 */
export function parseClaimDate(text: string, at: Date): ParsedDate {
  const t = text.trim().toLowerCase().replace(/,/g, ' ').replace(/\s+/g, ' ');
  const today = istToday(at);
  const todayMs = Date.UTC(today.y, today.m - 1, today.d);
  let y: number; let m: number; let d: number;
  const back = (days: number) => {
    const x = new Date(todayMs - days * 86400_000);
    return { y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, d: x.getUTCDate() };
  };
  let match: RegExpExecArray | null;
  if (/^(today|aaj|आज)$/u.test(t)) ({ y, m, d } = today);
  else if (/^(yesterday|kal|कल)$/u.test(t)) ({ y, m, d } = back(1));
  else if (/^(day before yesterday|parso|परसों)$/u.test(t)) ({ y, m, d } = back(2));
  else if ((match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t))) { y = Number(match[1]); m = Number(match[2]); d = Number(match[3]); }
  else if ((match = /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{2}|\d{4})$/.exec(t))) {
    d = Number(match[1]); m = Number(match[2]); y = Number(match[3]);
    if (y < 100) y += 2000;
  } else if ((match = /^(\d{1,2})(?:st|nd|rd|th)? ([a-z]{3,9})\.?(?: (\d{4}))?$/.exec(t)) || (match = /^([a-z]{3,9})\.? (\d{1,2})(?:st|nd|rd|th)?(?: (\d{4}))?$/.exec(t))) {
    const dayFirst = /^\d/.test(match[1]);
    const monthWord = dayFirst ? match[2] : match[1];
    const idx = MONTHS.indexOf(monthWord.slice(0, 3));
    if (idx < 0) return { ok: false, reason: 'invalid' };
    d = Number(dayFirst ? match[1] : match[2]);
    m = idx + 1;
    if (match[3]) y = Number(match[3]);
    else {
      y = today.y;
      if (Date.UTC(y, m - 1, d) > todayMs) y -= 1; // "20 Dec" said in early December of next year means last year
    }
  } else return { ok: false, reason: 'invalid' };
  if (!validDate(y, m, d)) return { ok: false, reason: 'invalid' };
  const ms = Date.UTC(y, m - 1, d);
  if (ms > todayMs) return { ok: false, reason: 'future' };
  if (ms < todayMs - 3 * 366 * 86400_000) return { ok: false, reason: 'too_old' };
  return { ok: true, date: iso(y, m, d) };
}

/** Stable key for a sender: the number itself is never stored. */
export function numberKey(waId: string): string {
  return createHash('sha256').update(`wa:${waId.replace(/\D/g, '')}`).digest('hex');
}

// ------------------------------------------------------------------------------------------------ copy

const TYPE_LABEL: Record<ClaimType, Record<Lang, string>> = {
  reimbursement: { en: 'Health reimbursement', hi: 'स्वास्थ्य प्रतिपूर्ति' },
  cashless: { en: 'Cashless hospital claim', hi: 'कैशलेस अस्पताल क्लेम' },
  own_damage: { en: 'Damage to your vehicle', hi: 'आपके वाहन को नुकसान' },
  theft: { en: 'Vehicle stolen', hi: 'वाहन चोरी' },
  third_party: { en: 'Third party claim', hi: 'थर्ड पार्टी क्लेम' },
  death: { en: 'Death claim', hi: 'मृत्यु क्लेम' },
};

const HI_RENEWAL: Partial<Record<RenewalStatus, string>> = {
  upcoming: 'आने वाला', notified: 'सूचना भेजी गई', quote_viewed: 'कोटेशन देखा गया', in_progress: 'प्रक्रिया में', referred: 'अंडरराइटर के पास',
  payment_pending: 'भुगतान बाकी', payment_failed: 'भुगतान विफल', paid: 'भुगतान हो गया', grace: 'ग्रेस अवधि', lapsed: 'समाप्त',
  reinstatement_in_progress: 'बहाली प्रक्रिया में',
};

const T = {
  en: {
    menu: (name: string) => `Hello ${name}. How can we help?\n1. Claim status\n2. Report a claim\n3. Renewal due\n4. Talk to a person\nReply with a number, or type your question.`,
    menuHint: 'Reply MENU to see the options.',
    unknown: (url: string) => `Hello. This number is not registered with Abhaya Insurance. Please write to us from the mobile number on your policy, or visit ${url}`,
    notLinked: (url: string) => `We found your number, but it is not linked to a policyholder account yet. Please sign in at ${url} or call our claims desk.`,
    media: (url: string) => `We can read text messages here. To send documents, upload them on your claim page: ${url}/c/claims`,
    rateLimited: 'You have sent many messages in a short time. Please wait a few minutes and try again.',
    noClaims: 'You have no open claims. Reply 2 to report a claim.',
    claimsHeader: 'Your open claims:',
    status: 'Status',
    next: 'Next',
    claimed: 'Claimed',
    paid: 'Paid',
    weNeed: (items: string, by: string | null) => `We need from you: ${items}.${by ? ` Please send by ${by}.` : ''}`,
    noRenewals: 'You have no renewals due right now.',
    renewalLine: (policy: string, plan: string, date: string) => `Policy ${policy} (${plan}) renews on ${date}.`,
    amount: 'Amount',
    quotePending: 'Your renewal quote is being prepared.',
    underwriter: 'Our underwriter is reviewing it before we can share the amount.',
    renewHere: (url: string) => `Renew here: ${url}/c/renew`,
    handoff: 'We have passed your request to our customer care team. Someone will contact you within an hour. You can keep writing here meanwhile.',
    noPolicy: (url: string) => `We could not find an active policy on your account. Please visit ${url} or call our claims desk.`,
    pickPolicy: 'Which policy is this claim for?',
    pickType: 'What happened?',
    replyNumber: 'Reply with a number from the list, or CANCEL to stop.',
    askDate: (health: boolean) => `${health ? 'When were you admitted or treated?' : 'When did it happen?'} Reply with the date, for example 03-12-2026, or TODAY or YESTERDAY.`,
    badDate: 'We could not read that date. Please write it like 03-12-2026, or TODAY or YESTERDAY.',
    futureDate: 'That date is in the future. Please send the date it happened.',
    oldDate: 'That date is more than three years ago. Please check it, or reply 4 from the menu to talk to a person.',
    askPlace: (health: boolean) => (health ? 'Which hospital or clinic? Add the city.' : 'Where did it happen? Give the place and city.'),
    badPlace: 'Please write the place in a few words.',
    askDescription: (health: boolean) => (health ? 'Tell us briefly about the illness or treatment.' : 'Describe what happened in a sentence or two.'),
    badDescription: 'Please write a little more, at least a few words.',
    askAmount: 'What is the final hospital bill total in rupees? For example 45000.',
    badAmount: 'Please send the bill total as a number in rupees, for example 45000.',
    confirm: (s: { policy: string; type: string; date: string; place: string; details: string; amount: string | null }) =>
      `Please check:\nPolicy: ${s.policy}\nType: ${s.type}\nDate: ${s.date}\nPlace: ${s.place}\nDetails: ${s.details}${s.amount ? `\nBill total: ${s.amount}` : ''}\nReply 1 to submit, or 2 to cancel.`,
    askLate: 'This was some time ago. Tell us briefly why it is being reported now. It will not be held against the claim.',
    cancelled: 'Claim report cancelled. Nothing was submitted.',
    registered: (no: string) => `Your claim ${no} is registered.`,
    checklist: 'Documents we need from you:',
    noDocs: 'We do not need any documents from you for now.',
    upload: (url: string) => `Upload them here: ${url}`,
    track: (url: string) => `Track your claim: ${url}`,
    failed: (reason: string) => `We could not register the claim: ${reason} Reply MENU to start again.`,
    error: 'Something went wrong on our side. Please try again in a moment.',
  },
  hi: {
    menu: (name: string) => `नमस्ते ${name}। हम कैसे मदद करें?\n1. क्लेम की स्थिति\n2. नया क्लेम दर्ज करें\n3. रिन्यूअल की तारीख\n4. किसी व्यक्ति से बात करें\nकोई नंबर भेजें, या अपना सवाल लिखें।`,
    menuHint: 'विकल्प देखने के लिए MENU लिखें।',
    unknown: (url: string) => `नमस्ते। यह नंबर अभय इंश्योरेंस में दर्ज नहीं है। कृपया अपनी पॉलिसी वाले मोबाइल नंबर से लिखें, या ${url} पर जाएँ।`,
    notLinked: (url: string) => `आपका नंबर हमारे रिकॉर्ड में है, पर अभी किसी पॉलिसीधारक खाते से जुड़ा नहीं है। कृपया ${url} पर साइन इन करें या क्लेम डेस्क को कॉल करें।`,
    media: (url: string) => `यहाँ हम केवल लिखे हुए संदेश पढ़ सकते हैं। दस्तावेज़ अपने क्लेम पेज पर अपलोड करें: ${url}/c/claims`,
    rateLimited: 'आपने कम समय में बहुत संदेश भेजे हैं। कृपया कुछ मिनट बाद फिर कोशिश करें।',
    noClaims: 'आपका कोई खुला क्लेम नहीं है। नया क्लेम दर्ज करने के लिए 2 भेजें।',
    claimsHeader: 'आपके खुले क्लेम:',
    status: 'स्थिति',
    next: 'आगे',
    claimed: 'दावा राशि',
    paid: 'भुगतान',
    weNeed: (items: string, by: string | null) => `हमें आपसे चाहिए: ${items}।${by ? ` कृपया ${by} तक भेजें।` : ''}`,
    noRenewals: 'अभी आपका कोई रिन्यूअल बाकी नहीं है।',
    renewalLine: (policy: string, plan: string, date: string) => `पॉलिसी ${policy} (${plan}) का रिन्यूअल ${date} को है।`,
    amount: 'राशि',
    quotePending: 'आपका रिन्यूअल कोटेशन तैयार किया जा रहा है।',
    underwriter: 'राशि बताने से पहले हमारे अंडरराइटर इसे देख रहे हैं।',
    renewHere: (url: string) => `यहाँ रिन्यू करें: ${url}/c/renew`,
    handoff: 'हमने आपका अनुरोध ग्राहक सेवा टीम को भेज दिया है। एक घंटे के भीतर कोई आपसे संपर्क करेगा। तब तक आप यहाँ लिखते रह सकते हैं।',
    noPolicy: (url: string) => `आपके खाते में कोई सक्रिय पॉलिसी नहीं मिली। कृपया ${url} पर जाएँ या क्लेम डेस्क को कॉल करें।`,
    pickPolicy: 'यह क्लेम किस पॉलिसी पर है?',
    pickType: 'क्या हुआ?',
    replyNumber: 'सूची में से कोई नंबर भेजें, या रोकने के लिए CANCEL लिखें।',
    askDate: (health: boolean) => `${health ? 'आप कब भर्ती हुए या इलाज कब हुआ?' : 'यह कब हुआ?'} तारीख लिखें, जैसे 03-12-2026, या TODAY या YESTERDAY।`,
    badDate: 'हम यह तारीख नहीं पढ़ पाए। कृपया 03-12-2026 की तरह लिखें, या TODAY या YESTERDAY।',
    futureDate: 'यह तारीख आगे की है। कृपया घटना की तारीख भेजें।',
    oldDate: 'यह तारीख तीन साल से पुरानी है। कृपया जाँच लें, या किसी व्यक्ति से बात करने के लिए मेनू से 4 चुनें।',
    askPlace: (health: boolean) => (health ? 'कौन सा अस्पताल या क्लिनिक? शहर भी लिखें।' : 'यह कहाँ हुआ? जगह और शहर लिखें।'),
    badPlace: 'कृपया जगह कुछ शब्दों में लिखें।',
    askDescription: (health: boolean) => (health ? 'बीमारी या इलाज के बारे में थोड़ा बताएँ।' : 'एक-दो वाक्य में बताएँ कि क्या हुआ।'),
    badDescription: 'कृपया थोड़ा और लिखें, कम से कम कुछ शब्द।',
    askAmount: 'अस्पताल के अंतिम बिल की कुल राशि रुपये में कितनी है? जैसे 45000।',
    badAmount: 'कृपया बिल की कुल राशि रुपये में अंकों में भेजें, जैसे 45000।',
    confirm: (s: { policy: string; type: string; date: string; place: string; details: string; amount: string | null }) =>
      `कृपया जाँच लें:\nपॉलिसी: ${s.policy}\nप्रकार: ${s.type}\nतारीख: ${s.date}\nजगह: ${s.place}\nविवरण: ${s.details}${s.amount ? `\nबिल की राशि: ${s.amount}` : ''}\nजमा करने के लिए 1, रद्द करने के लिए 2 भेजें।`,
    askLate: 'यह कुछ समय पहले हुआ था। कृपया बताएँ कि इसकी सूचना अभी क्यों दी जा रही है। इसे क्लेम के विरुद्ध नहीं माना जाएगा।',
    cancelled: 'क्लेम रिपोर्ट रद्द कर दी गई। कुछ भी जमा नहीं हुआ।',
    registered: (no: string) => `आपका क्लेम ${no} दर्ज हो गया है।`,
    checklist: 'हमें आपसे ये दस्तावेज़ चाहिए:',
    noDocs: 'अभी आपसे किसी दस्तावेज़ की ज़रूरत नहीं है।',
    upload: (url: string) => `यहाँ अपलोड करें: ${url}`,
    track: (url: string) => `अपना क्लेम देखें: ${url}`,
    failed: (reason: string) => `क्लेम दर्ज नहीं हो सका: ${reason} फिर से शुरू करने के लिए MENU लिखें।`,
    error: 'हमारी ओर से कुछ गड़बड़ हुई। कृपया थोड़ी देर बाद फिर कोशिश करें।',
  },
} as const;

const NEXT_STEP: Partial<Record<ClaimStatus, Record<Lang, string>>> = {
  registered: { en: 'We are checking the details. Upload your documents if you have not yet.', hi: 'हम विवरण जाँच रहे हैं। अगर दस्तावेज़ अपलोड नहीं किए हैं तो कर दें।' },
  documents_pending: { en: 'We need documents from you. See the claim page.', hi: 'हमें आपसे दस्तावेज़ चाहिए। क्लेम पेज देखें।' },
  under_validation: { en: 'We are checking your documents. Nothing is needed from you now.', hi: 'हम आपके दस्तावेज़ जाँच रहे हैं। अभी आपसे कुछ नहीं चाहिए।' },
  under_assessment: { en: 'Our team is assessing the claim. Nothing is needed from you now.', hi: 'हमारी टीम क्लेम का मूल्यांकन कर रही है। अभी आपसे कुछ नहीं चाहिए।' },
  approved: { en: 'The claim is approved. Payment is being arranged.', hi: 'क्लेम स्वीकृत है। भुगतान की व्यवस्था हो रही है।' },
  partly_approved: { en: 'Part of the claim is approved. The settlement is on the claim page.', hi: 'क्लेम का कुछ हिस्सा स्वीकृत है। सेटलमेंट क्लेम पेज पर है।' },
  payment_in_progress: { en: 'Payment is on its way to your bank account.', hi: 'भुगतान आपके बैंक खाते में भेजा जा रहा है।' },
  payment_failed: { en: 'The payment did not go through. Please check your bank details on the claim page.', hi: 'भुगतान नहीं हो सका। कृपया क्लेम पेज पर बैंक विवरण जाँचें।' },
  under_appeal: { en: 'Your appeal is being reviewed.', hi: 'आपकी अपील की समीक्षा हो रही है।' },
  reopened: { en: 'The claim was reopened and is being reviewed.', hi: 'क्लेम फिर से खोला गया है और उसकी समीक्षा हो रही है।' },
  closed_awaiting_documents: { en: 'The claim is on hold until we get the pending documents. Upload them to continue.', hi: 'बाकी दस्तावेज़ मिलने तक क्लेम रुका है। आगे बढ़ाने के लिए उन्हें अपलोड करें।' },
};

function dayLabel(isoDate: string | null, lang: Lang): string {
  if (!isoDate) return '';
  const d = isoDate.length === 10 ? new Date(`${isoDate}T00:00:00+05:30`) : new Date(isoDate);
  return new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(d);
}

// ------------------------------------------------------------------------------------------------ webhook payload

type WaMessage = {
  from?: string; id?: string; type?: string;
  text?: { body?: string };
  button?: { text?: string };
  interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } };
};
type WaStatus = { id?: string; status?: string; errors?: Array<{ code?: number; title?: string; message?: string }> };
export type WaWebhook = {
  object?: string;
  entry?: Array<{ changes?: Array<{ field?: string; value?: { metadata?: { phone_number_id?: string }; contacts?: Array<{ wa_id?: string; profile?: { name?: string } }>; messages?: WaMessage[]; statuses?: WaStatus[] } }> }>;
};

/** Handles one verified webhook delivery: status receipts first, then each inbound message. */
export async function processWhatsAppWebhook(payload: WaWebhook, deps: { run: RunAs; baseUrl: string }): Promise<{ messages: number; statuses: number }> {
  const cfg = messagingConfig();
  let messages = 0;
  let statuses = 0;
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value;
      if (!value) continue;
      // Another number on the same Meta app is not ours to answer.
      if (cfg.whatsapp && value.metadata?.phone_number_id && value.metadata.phone_number_id !== cfg.whatsapp.phoneNumberId) continue;
      for (const s of value.statuses ?? []) {
        if (!s.id) continue;
        const err = s.errors?.[0];
        await applyDeliveryReceipt({ provider: 'whatsapp', providerMessageId: s.id, status: mapProviderStatus('whatsapp', s.status), error: err ? `${err.title ?? err.message ?? 'Not delivered'}${err.code ? ` (${err.code})` : ''}` : null })
          .catch((error) => console.error('WhatsApp receipt not applied', error instanceof Error ? error.message : error));
        statuses += 1;
      }
      for (const m of value.messages ?? []) {
        if (!m.id || !m.from) continue;
        await handleMessage(m, deps).catch((error) => console.error(`WhatsApp message from ${maskNumber(m.from)} not handled`, error instanceof Error ? error.message : error));
        messages += 1;
      }
    }
  }
  return { messages, statuses };
}

function messageText(m: WaMessage): string | null {
  if (m.type === 'text') return m.text?.body ?? null;
  if (m.type === 'button') return m.button?.text ?? null;
  if (m.type === 'interactive') return m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? null;
  return null;
}

type SessionData = {
  conversationId?: string;
  policies?: Array<{ id: string; no: string; plan: string; line: 'health' | 'motor' }>;
  policyId?: string; policyNo?: string; line?: 'health' | 'motor'; claimType?: ClaimType;
  date?: string; place?: string; description?: string; claimedPaise?: number; lateReason?: string;
};
type State = 'menu' | 'report.policy' | 'report.type' | 'report.date' | 'report.place' | 'report.description' | 'report.amount' | 'report.confirm' | 'report.late';
type Step = { reply: string; state: State; data: SessionData };

async function handleMessage(m: WaMessage, deps: { run: RunAs; baseUrl: string }) {
  const db = readDb();
  const from = m.from!.replace(/\D/g, '');
  const key = numberKey(from);
  const match = mobileMatchKey(from);
  // The last ten digits narrow the search; the full international number must then match, so a number abroad that
  // shares an Indian mobile's last ten digits is never taken for that customer. Only a customer login with the
  // policyholder role can be acted as, and a number on more than one such account is not acted on at all.
  const countryCode = messagingConfig().countryCode;
  const candidates = match ? (await db.query<{ party_id: string; name: string; language: string; mobile: string | null; user_id: string | null }>(
    `select p.id as party_id, p.name, p.language, p.mobile, u.id as user_id
       from insure.parties p
       left join lateral (
         select u.id from insure.users u join insure.role_assignments r on r.user_id = u.id and r.role = 'policyholder' and r.status = 'active'
          where u.party_id = p.id and u.active and u.kind = 'customer' order by u.created_at limit 1) u on true
      where right(regexp_replace(coalesce(p.mobile, ''), '\\D', '', 'g'), 10) = $1
      order by (u.id is null), p.created_at limit 10`, [match])).filter((p) => toE164Digits(p.mobile, countryCode) === from) : [];
  const linked = candidates.filter((p) => p.user_id);
  const party = linked.length > 1 ? { ...linked[0], user_id: null } : (linked[0] ?? candidates[0] ?? null);
  // Recorded against the session (and so the 24-hour reply window) only when the number belongs to one party.
  const partyRef = linked.length === 1 ? linked[0].party_id : !linked.length && candidates.length === 1 ? candidates[0].party_id : null;

  const fresh = await db.maybe<{ message_id: string }>(
    `insert into insure.whatsapp_inbound(message_id, number_key, party_id, kind) values ($1, $2, $3, $4)
     on conflict (message_id) do nothing returning message_id`, [m.id, key, partyRef, m.type ?? 'unknown']);
  if (!fresh) return; // a retry of a message already handled

  const session = await db.one<{ state: State; data: SessionData; window_count: number; prev_at: string | null }>(
    `with prev as (select updated_at from insure.whatsapp_sessions where number_key = $1)
     insert into insure.whatsapp_sessions as s(number_key, party_id, user_id, last_inbound_at, window_started_at, window_count, updated_at)
     values ($1, $2, $3, now(), now(), 1, now())
     on conflict (number_key) do update set
       party_id = excluded.party_id,
       user_id = excluded.user_id,
       state = case when s.user_id is distinct from excluded.user_id then 'menu' else s.state end,
       data = case when s.user_id is distinct from excluded.user_id then '{}'::jsonb else s.data end,
       last_inbound_at = now(),
       updated_at = now(),
       window_started_at = case when s.window_started_at is null or s.window_started_at < now() - make_interval(mins => $4::int) then now() else s.window_started_at end,
       window_count = case when s.window_started_at is null or s.window_started_at < now() - make_interval(mins => $4::int) then 1 else s.window_count + 1 end
     returning s.state, s.data, s.window_count, (select updated_at::text from prev) as prev_at`,
    [key, partyRef, party?.user_id ?? null, RATE_LIMIT.windowMinutes]);

  const lang: Lang = party?.language === 'hi' ? 'hi' : 'en';
  if (session.window_count > RATE_LIMIT.maxMessages) {
    if (session.window_count === RATE_LIMIT.maxMessages + 1) await reply(from, T[lang].rateLimited);
    return;
  }
  const site = deps.baseUrl;
  if (!party) { await reply(from, T.en.unknown(site) + '\n\n' + T.hi.unknown(site)); return; }
  const login = party.user_id ? await loadActor(party.user_id) : null;
  if (!login || login.userKind !== 'customer' || !hasRole(login, 'policyholder') || login.partyId !== party.party_id) { await reply(from, T[lang].notLinked(site)); return; }
  // Act with the policyholder role only, whatever else this login holds.
  const actor: UserActor = { ...login, roles: ['policyholder'], breakGlassUntil: null, authorityLimitPaise: 0 };

  const text = messageText(m)?.trim() ?? '';
  if (!text) { await reply(from, T[lang].media(site)); return; }

  const idle = session.prev_at && Date.parse(session.prev_at) < Date.now() - SESSION_IDLE_MINUTES * 60_000;
  const current: { state: State; data: SessionData } = idle && session.state !== 'menu'
    ? { state: 'menu', data: { conversationId: session.data.conversationId } }
    : { state: session.state, data: session.data ?? {} };

  let step: Step;
  try {
    step = await respond(actor, current.state, current.data, text, lang, firstName(party.name), deps);
  } catch (error) {
    console.error('WhatsApp bot step failed', error instanceof Error ? error.message : error);
    step = { reply: T[lang].error, state: 'menu', data: { conversationId: current.data.conversationId } };
  }
  await db.query('update insure.whatsapp_sessions set state = $2, data = $3, updated_at = now() where number_key = $1', [key, step.state, JSON.stringify(step.data)]);
  await reply(from, step.reply);
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

/** Bot replies go straight out inside the customer's 24-hour window; they belong to the chat, not the outbox. */
async function reply(to: string, text: string): Promise<void> {
  const cfg = messagingConfig();
  if (!cfg.whatsapp) return;
  const outcome = await sendWhatsApp(cfg.whatsapp, { to, text });
  if (!outcome.ok) console.warn(`WhatsApp reply to ${maskNumber(to)} failed: ${scrub(outcome.error)}`);
}

// ------------------------------------------------------------------------------------------------ conversation

async function respond(actor: UserActor, state: State, data: SessionData, text: string, lang: Lang, name: string, deps: { run: RunAs; baseUrl: string }): Promise<Step> {
  const t = T[lang];
  const keep = { conversationId: data.conversationId };
  const menu = (): Step => ({ reply: t.menu(name), state: 'menu', data: keep });

  if (state !== 'menu') {
    if (isCancel(text) || (parseMenuIntent(text) === 'menu' && !/^[1-9]/.test(text.trim()))) {
      return { reply: `${t.cancelled}\n\n${t.menu(name)}`, state: 'menu', data: keep };
    }
    return reportStep(actor, state, data, text, lang, deps);
  }

  switch (parseMenuIntent(text)) {
    case 'menu': return menu();
    case 'status': return { reply: `${await claimStatusText(actor, lang, deps.baseUrl)}\n\n${t.menuHint}`, state: 'menu', data: keep };
    case 'renewal': return { reply: `${await renewalText(actor, lang, deps.baseUrl)}\n\n${t.menuHint}`, state: 'menu', data: keep };
    case 'report': return startReport(actor, lang, keep, deps.baseUrl);
    case 'human': {
      const conversationId = data.conversationId ?? randomUUID();
      const res = await deps.run('whatsapp.request_human', actor, (ctx) => requestHuman(ctx, { conversationId }));
      return { reply: res.ok ? t.handoff : `${res.error}\n\n${t.menuHint}`, state: 'menu', data: { conversationId } };
    }
    default: {
      const res = await deps.run('whatsapp.ask_assistant', actor, (ctx) => askAssistant(ctx, { message: text.slice(0, 1000), conversationId: data.conversationId ?? null }));
      if (!res.ok) return { reply: `${res.error}\n\n${t.menu(name)}`, state: 'menu', data: keep };
      return { reply: `${res.data.answer}\n\n${t.menuHint}`, state: 'menu', data: { conversationId: res.data.conversationId } };
    }
  }
}

async function claimStatusText(actor: UserActor, lang: Lang, base: string): Promise<string> {
  const db = readDb();
  const at = await now();
  const all = await customerClaims(db, actor, at.toISOString());
  const open = all.filter((c) => !['paid', 'closed', 'rejected', 'withdrawn'].includes(c.status)).slice(0, 5);
  const t = T[lang];
  if (!open.length) return t.noClaims;
  const paid = await db.query<{ claim_no: string; paid: string }>(
    `select c.claim_no, coalesce(sum(pm.amount_paise) filter (where pm.status = 'confirmed'), 0)::text as paid
       from insure.claims c join insure.policies p on p.id = c.policy_id left join insure.payments pm on pm.claim_id = c.id
      where p.party_id = $1 and c.claim_no = any($2::text[]) group by c.claim_no`, [actor.partyId, open.map((c) => c.claimNo)]);
  const paidBy = new Map(paid.map((r) => [r.claim_no, Number(r.paid)]));
  const blocks: string[] = [t.claimsHeader];
  for (const c of open) {
    const detail = await customerClaim(db, actor, c.claimNo, at.toISOString());
    const items = detail?.openQuery?.items?.map((i) => (lang === 'hi' && i.labelHi ? i.labelHi : i.label)).filter(Boolean) ?? [];
    const next = items.length
      ? t.weNeed(items.join(', '), detail?.openQuery?.deadlineAt ? dayLabel(detail.openQuery.deadlineAt, lang) : null)
      : NEXT_STEP[c.status]?.[lang] ?? (lang === 'hi' ? 'स्थिति बदलने पर हम आपको संदेश भेजेंगे।' : 'We will message you when it moves.');
    const money: string[] = [];
    if (c.claimedPaise) money.push(`${t.claimed}: ${formatINR(c.claimedPaise, { locale: lang })}`);
    const p = paidBy.get(c.claimNo) ?? 0;
    if (p > 0) money.push(`${t.paid}: ${formatINR(p, { locale: lang })}`);
    blocks.push([
      `*${c.claimNo}* (${TYPE_LABEL[c.type as ClaimType]?.[lang] ?? c.type})`,
      `${t.status}: ${customerStatusLabel(c.status, lang)}`,
      `${t.next}: ${next}`,
      money.length ? `${money.join('. ')}.` : null,
      `${base}/c/claims/${encodeURIComponent(c.claimNo)}`,
    ].filter(Boolean).join('\n'));
  }
  return blocks.join('\n\n');
}

async function renewalText(actor: UserActor, lang: Lang, base: string): Promise<string> {
  const renewals = (await customerRenewals(readDb(), actor)).slice(0, 3);
  const t = T[lang];
  if (!renewals.length) return t.noRenewals;
  const lines = renewals.map((r) => {
    const status = lang === 'hi' ? (HI_RENEWAL[r.status] ?? RENEWAL_STATUS_LABELS[r.status]) : RENEWAL_STATUS_LABELS[r.status];
    const amount = r.referralRequired ? t.underwriter : r.premiumPaise ? `${t.amount}: ${formatINR(r.premiumPaise, { locale: lang })}.` : t.quotePending;
    return `${t.renewalLine(r.policyNo, r.plan, dayLabel(r.dueDate, lang))} ${amount} (${status})`;
  });
  return `${lines.join('\n\n')}\n\n${t.renewHere(base)}`;
}

async function startReport(actor: UserActor, lang: Lang, keep: SessionData, base: string): Promise<Step> {
  const t = T[lang];
  const policies = await readDb().query<{ id: string; no: string; plan: string; line: 'health' | 'motor' }>(
    `select id, policy_no as no, plan_name as plan, line from insure.policies
      where party_id = $1 and status in ('active', 'grace') order by period_end desc, policy_no limit 9`, [actor.partyId]);
  if (!policies.length) return { reply: t.noPolicy(base), state: 'menu', data: keep };
  if (policies.length === 1) return afterPolicy({ ...keep, policies }, policies[0], lang);
  const list = policies.map((p, i) => `${i + 1}. ${p.no} (${p.plan})`).join('\n');
  return { reply: `${t.pickPolicy}\n${list}\n${t.replyNumber}`, state: 'report.policy', data: { ...keep, policies } };
}

function afterPolicy(data: SessionData, policy: { id: string; no: string; line: 'health' | 'motor' }, lang: Lang): Step {
  const t = T[lang];
  const next: SessionData = { ...data, policyId: policy.id, policyNo: policy.no, line: policy.line };
  if (policy.line === 'health') {
    return { reply: t.askDate(true), state: 'report.date', data: { ...next, claimType: 'reimbursement' } };
  }
  return { reply: `${t.pickType}\n1. ${TYPE_LABEL.own_damage[lang]}\n2. ${TYPE_LABEL.theft[lang]}\n${t.replyNumber}`, state: 'report.type', data: next };
}

async function reportStep(actor: UserActor, state: State, data: SessionData, text: string, lang: Lang, deps: { run: RunAs; baseUrl: string }): Promise<Step> {
  const t = T[lang];
  const health = data.line === 'health';
  switch (state) {
    case 'report.policy': {
      const n = parseChoice(text, data.policies?.length ?? 0);
      if (!n || !data.policies) return { reply: t.replyNumber, state, data };
      return afterPolicy(data, data.policies[n - 1], lang);
    }
    case 'report.type': {
      const n = parseChoice(text, 2);
      if (!n) return { reply: t.replyNumber, state, data };
      return { reply: t.askDate(false), state: 'report.date', data: { ...data, claimType: n === 1 ? 'own_damage' : 'theft' } };
    }
    case 'report.date': {
      const parsed = parseClaimDate(text, await now());
      if (!parsed.ok) return { reply: parsed.reason === 'future' ? t.futureDate : parsed.reason === 'too_old' ? t.oldDate : t.badDate, state, data };
      return { reply: t.askPlace(health), state: 'report.place', data: { ...data, date: parsed.date } };
    }
    case 'report.place': {
      const place = text.replace(/\s+/g, ' ').trim();
      if (place.length < 2 || place.length > 160) return { reply: t.badPlace, state, data };
      return { reply: t.askDescription(health), state: 'report.description', data: { ...data, place } };
    }
    case 'report.description': {
      const description = text.trim();
      if (description.length < 5 || description.length > 2000) return { reply: t.badDescription, state, data };
      const next = { ...data, description };
      if (health) return { reply: t.askAmount, state: 'report.amount', data: next };
      return { reply: confirmText(next, lang), state: 'report.confirm', data: next };
    }
    case 'report.amount': {
      const claimedPaise = parseRupees(text);
      if (!claimedPaise) return { reply: t.badAmount, state, data };
      const next = { ...data, claimedPaise };
      return { reply: confirmText(next, lang), state: 'report.confirm', data: next };
    }
    case 'report.confirm': {
      const n = parseChoice(text, 2);
      if (n === 2) return { reply: `${t.cancelled}\n\n${t.menuHint}`, state: 'menu', data: { conversationId: data.conversationId } };
      if (n !== 1) return { reply: confirmText(data, lang), state, data };
      return submit(actor, data, lang, deps);
    }
    case 'report.late': {
      const reason = text.trim();
      if (reason.length < 5 || reason.length > 500) return { reply: t.askLate, state, data };
      return submit(actor, { ...data, lateReason: reason }, lang, deps);
    }
    default:
      return { reply: t.menuHint, state: 'menu', data: { conversationId: data.conversationId } };
  }
}

function confirmText(data: SessionData, lang: Lang): string {
  return T[lang].confirm({
    policy: data.policyNo ?? '',
    type: data.claimType ? TYPE_LABEL[data.claimType][lang] : '',
    date: dayLabel(data.date ?? null, lang),
    place: data.place ?? '',
    details: (data.description ?? '').slice(0, 300),
    amount: data.claimedPaise ? formatINR(data.claimedPaise, { locale: lang }) : null,
  });
}

async function submit(actor: UserActor, data: SessionData, lang: Lang, deps: { run: RunAs; baseUrl: string }): Promise<Step> {
  const t = T[lang];
  const keep = { conversationId: data.conversationId };
  const { policyId, claimType, date, place, description } = data;
  if (!policyId || !claimType || !date || !place || !description) return { reply: `${t.error}\n\n${t.menuHint}`, state: 'menu', data: keep };
  const res = await deps.run('whatsapp.report_claim', actor, async (ctx) => {
    // Same checks as the portal form: the policy is the customer's own and the claim type matches its line.
    const policy = await ctx.db.maybe<{ line: string }>("select line from insure.policies where id = $1 and party_id = $2 and status in ('active', 'grace')", [policyId, actor.partyId]);
    if (!policy || (policy.line === 'health') !== (claimType === 'reimbursement')) throw new DomainError('policy', 'Choose a policy listed on your account.');
    const incidentAt = new Date(`${date}T00:00:00+05:30`).toISOString();
    const { claimId } = await createDraft(ctx, { policyId, claimType, channel: 'whatsapp' });
    await saveDraft(ctx, claimId, { incidentAt, place, description, lateReason: data.lateReason ?? null, claimedPaise: data.claimedPaise ?? null });
    const out = await submitClaim(ctx, claimId);
    return { claimNo: out.claimNo, checklist: out.checklist.filter((i) => i.mandatory && i.source === 'customer' && !i.heldOnFile) };
  });
  if (!res.ok) {
    if (res.code === 'late_reason') return { reply: t.askLate, state: 'report.late', data };
    return { reply: t.failed(res.error.endsWith('.') ? res.error : `${res.error}.`), state: 'menu', data: keep };
  }
  const { claimNo, checklist } = res.data;
  const claimUrl = `${deps.baseUrl}/c/claims/${encodeURIComponent(claimNo)}`;
  const docs = checklist.length
    ? `${t.checklist}\n${checklist.map((i) => `- ${i.label[lang] ?? i.label.en}`).join('\n')}\n${t.upload(`${claimUrl}/documents`)}`
    : t.noDocs;
  return { reply: `${t.registered(claimNo)}\n\n${docs}\n\n${t.track(claimUrl)}`, state: 'menu', data: keep };
}
