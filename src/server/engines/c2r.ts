// Claims-to-renewal intelligence (requirements §8, C2R-01).
// Every claim and service contact is a renewal signal. Only service signals are used — status, timing, amounts
// and satisfaction. Diagnosis and other medical content are never inputs: a signal's free-text `detail` is
// ignored by this engine and never copied into reasons or actions.

import type { Bilingual, C2RInput, C2ROutput, C2RSignal } from './types.ts';

export const C2R_RULES_REF = 'rule:c2r-playbook@1';

export const SIGNAL_CODES = [
  'claim_open_near_renewal', 'claim_rejected', 'claim_reduced_heavily', 'multiple_queries', 'settlement_late', 'low_csat',
  'complaint_open', 'complaint_12m', 'contacts_3_in_30d', 'assistant_unresolved', 'premium_up_after_claim', 'payment_failures',
  'fast_clean_claim', 'high_csat', 'no_claim_in_term',
] as const;
export type SignalCode = (typeof SIGNAL_CODES)[number];

export type SignalSource = 'claims' | 'survey' | 'grievance' | 'contact_centre' | 'assistant' | 'quotation' | 'payments';

export type SignalDefinition = {
  effect: C2RSignal['effect'];
  /** Signed change to lapse risk (0..1 scale): positive raises risk, negative lowers it. */
  weight: number;
  label: Bilingual;
  source: SignalSource;
};

/** §8.1 signal catalogue. */
export const SIGNAL_CATALOGUE: Record<SignalCode, SignalDefinition> = {
  claim_open_near_renewal: {
    effect: 'strong_increase', weight: 0.25, source: 'claims',
    label: { en: 'Claim still open as renewal approaches', hi: 'रिन्यूअल पास है और क्लेम अभी भी खुला है' },
  },
  claim_rejected: {
    effect: 'strong_increase', weight: 0.25, source: 'claims',
    label: { en: 'Claim rejected', hi: 'क्लेम अस्वीकार हुआ' },
  },
  claim_reduced_heavily: {
    effect: 'strong_increase', weight: 0.2, source: 'claims',
    label: { en: 'Claim settled well below the amount claimed', hi: 'क्लेम माँगी गई रकम से काफ़ी कम पर निपटाया गया' },
  },
  multiple_queries: {
    effect: 'increase', weight: 0.08, source: 'claims',
    label: { en: 'More than one document query on a claim', hi: 'एक क्लेम पर एक से ज़्यादा बार दस्तावेज़ माँगे गए' },
  },
  settlement_late: {
    effect: 'increase', weight: 0.1, source: 'claims',
    label: { en: 'Settlement later than the promised time', hi: 'क्लेम का भुगतान वादे के समय से देर से हुआ' },
  },
  low_csat: {
    effect: 'strong_increase', weight: 0.2, source: 'survey',
    label: { en: 'Low satisfaction score after claim closure', hi: 'क्लेम बंद होने के बाद संतुष्टि स्कोर कम रहा' },
  },
  complaint_open: {
    effect: 'strong_increase', weight: 0.25, source: 'grievance',
    label: { en: 'Complaint still open', hi: 'शिकायत अभी भी खुली है' },
  },
  complaint_12m: {
    effect: 'strong_increase', weight: 0.15, source: 'grievance',
    label: { en: 'Complaint raised in the last 12 months', hi: 'पिछले 12 महीनों में शिकायत दर्ज हुई' },
  },
  contacts_3_in_30d: {
    effect: 'increase', weight: 0.1, source: 'contact_centre',
    label: { en: 'Three or more service contacts in 30 days', hi: '30 दिनों में तीन या ज़्यादा बार सेवा के लिए संपर्क' },
  },
  assistant_unresolved: {
    effect: 'increase', weight: 0.06, source: 'assistant',
    label: { en: 'Assistant conversation ended unresolved or with a hand-off', hi: 'असिस्टेंट से बातचीत बिना हल के या किसी और को सौंपकर खत्म हुई' },
  },
  premium_up_after_claim: {
    effect: 'increase', weight: 0.1, source: 'quotation',
    label: { en: 'Premium rising after a claim (lost bonus or loading)', hi: 'क्लेम के बाद प्रीमियम बढ़ रहा है (बोनस घटा या लोडिंग लगी)' },
  },
  payment_failures: {
    effect: 'increase', weight: 0.08, source: 'payments',
    label: { en: 'Past payment failures or late renewals', hi: 'पहले भुगतान असफल रहे या रिन्यूअल देर से हुआ' },
  },
  fast_clean_claim: {
    effect: 'decrease', weight: -0.1, source: 'claims',
    label: { en: 'Claim paid quickly with no queries', hi: 'क्लेम बिना किसी सवाल के जल्दी चुकाया गया' },
  },
  high_csat: {
    effect: 'decrease', weight: -0.08, source: 'survey',
    label: { en: 'High satisfaction score after the claim', hi: 'क्लेम के बाद संतुष्टि स्कोर ऊँचा रहा' },
  },
  no_claim_in_term: {
    effect: 'neutral', weight: 0, source: 'claims',
    label: { en: 'No claim in the term: show bonus earned and unused benefits', hi: 'इस अवधि में कोई क्लेम नहीं: कमाया गया बोनस और बचे हुए लाभ दिखाएँ' },
  },
};

/** Builds a C2R signal from the catalogue. `detail` is stored for the timeline only; the engine never reads it. */
export function makeSignal(code: SignalCode, at: string, detail?: string): C2RSignal {
  const def = SIGNAL_CATALOGUE[code];
  return detail === undefined
    ? { code, effect: def.effect, weight: def.weight, at }
    : { code, effect: def.effect, weight: def.weight, at, detail };
}

export const PLAYBOOKS = [
  'RED_UNRESOLVED_CLAIM', 'RED_REJECTED_OR_REDUCED', 'AMBER_SLOW_PAID', 'AMBER_PREMIUM_AFTER_CLAIM', 'AMBER_OPEN_COMPLAINT',
  'GREEN_FAST_CLEAN', 'GREEN_NO_CLAIMS', 'GREEN_STANDARD',
] as const;
export type Playbook = (typeof PLAYBOOKS)[number];

type PlaybookDefinition = {
  riskClass: C2ROutput['riskClass'];
  actions: string[];
  suppressGenericReminders: boolean;
  pauseSalesMessages: boolean;
  needsSpecialistSameDay: boolean;
};

/** §8.2 playbook table. */
export const PLAYBOOK_DEFINITIONS: Record<Playbook, PlaybookDefinition> = {
  RED_UNRESOLVED_CLAIM: {
    riskClass: 'red',
    actions: [
      'Suppress generic renewal reminders',
      'Assign a named retention specialist today',
      'Specialist gives the customer a clear claim timeline before any renewal request',
      'Flag the claim for priority handling (expedite only; the claim decision is not influenced)',
    ],
    suppressGenericReminders: true, pauseSalesMessages: true, needsSpecialistSameDay: true,
  },
  RED_REJECTED_OR_REDUCED: {
    riskClass: 'red',
    actions: [
      'Specialist call to explain the decision and the appeal route',
      'Cover review showing what would have paid',
      'Offer renewal only after that conversation',
    ],
    suppressGenericReminders: true, pauseSalesMessages: true, needsSpecialistSameDay: false,
  },
  AMBER_SLOW_PAID: {
    riskClass: 'amber',
    actions: [
      'Send an acknowledgement message that owns the delay',
      'Set a priority handling flag on any new request',
      'Offer the simplified renewal journey',
    ],
    suppressGenericReminders: false, pauseSalesMessages: false, needsSpecialistSameDay: false,
  },
  AMBER_PREMIUM_AFTER_CLAIM: {
    riskClass: 'amber',
    actions: [
      'Send the "why your premium changed" explanation',
      'Show options: higher deductible, bonus-protection add-on, instalments',
    ],
    suppressGenericReminders: false, pauseSalesMessages: false, needsSpecialistSameDay: false,
  },
  AMBER_OPEN_COMPLAINT: {
    riskClass: 'amber',
    actions: [
      'Pause sales messages until the complaint is closed',
      'Limit renewal reminders to the statutory notice',
    ],
    suppressGenericReminders: true, pauseSalesMessages: true, needsSpecialistSameDay: false,
  },
  GREEN_FAST_CLEAN: {
    riskClass: 'green',
    actions: [
      'Lead the reminder with how fast the claim was paid ("we paid your claim in N days")',
      'One-click renewal',
      'Auto-renew invitation',
      'Ask for a referral or review',
    ],
    suppressGenericReminders: false, pauseSalesMessages: false, needsSpecialistSameDay: false,
  },
  GREEN_NO_CLAIMS: {
    riskClass: 'green',
    actions: [
      'Fully digital renewal journey',
      'Highlight bonus earned and unused benefits such as health check-ups',
    ],
    suppressGenericReminders: false, pauseSalesMessages: false, needsSpecialistSameDay: false,
  },
  GREEN_STANDARD: {
    riskClass: 'green',
    actions: ['Standard renewal journey and reminder cadence'],
    suppressGenericReminders: false, pauseSalesMessages: false, needsSpecialistSameDay: false,
  },
};

export const RED_UNRESOLVED_MAX_DAYS = 45;
export const RED_REJECTED_MAX_DAYS = 90;
/** Bounds on the total risk delta so one customer's many small signals cannot swamp the model score. */
export const RISK_DELTA_MIN = -0.25;
export const RISK_DELTA_MAX = 0.6;

const EFFECT_SIGN: Record<C2RSignal['effect'], number> = { strong_increase: 1, increase: 1, neutral: 0, decrease: -1 };

function isKnown(code: string): code is SignalCode {
  return (SIGNAL_CODES as readonly string[]).includes(code);
}

/**
 * The signals that drive the risk delta: the caller's signals plus those implied by the boolean flags, one per code
 * (the strongest wins) so repeated events of the same kind do not stack without limit.
 */
function effectiveSignals(input: C2RInput): Array<{ code: string; effect: C2RSignal['effect']; magnitude: number }> {
  const byCode = new Map<string, { code: string; effect: C2RSignal['effect']; magnitude: number }>();
  const add = (code: string, effect: C2RSignal['effect'], weight: number) => {
    const magnitude = Math.abs(weight);
    const existing = byCode.get(code);
    if (!existing || magnitude > existing.magnitude) byCode.set(code, { code, effect, magnitude });
  };
  for (const s of input.signals) add(s.code, s.effect, s.weight);
  const implied = (code: SignalCode, unless: SignalCode[] = []) => {
    if (byCode.has(code) || unless.some((c) => byCode.has(c))) return;
    add(code, SIGNAL_CATALOGUE[code].effect, SIGNAL_CATALOGUE[code].weight);
  };
  if (input.claimOpen) implied('claim_open_near_renewal');
  if (input.claimRejectedOrReduced) implied('claim_rejected', ['claim_reduced_heavily']);
  if (input.repeatedContacts) implied('contacts_3_in_30d');
  if (input.slowOrManyQueries) implied('settlement_late', ['multiple_queries']);
  if (input.premiumRisingAfterClaim) implied('premium_up_after_claim');
  if (input.openComplaint) implied('complaint_open');
  if (input.fastCleanClaim) implied('fast_clean_claim');
  if (input.noClaimsOnTime) implied('no_claim_in_term');
  return [...byCode.values()];
}

function choosePlaybook(i: C2RInput): { playbook: Playbook; situation: string } {
  const days = i.daysToExpiry;
  if (i.claimOpen && i.repeatedContacts && days <= RED_UNRESOLVED_MAX_DAYS) {
    return { playbook: 'RED_UNRESOLVED_CLAIM', situation: `Claim still open with repeated contacts and the policy expires in ${days} days` };
  }
  if (i.claimRejectedOrReduced && days <= RED_REJECTED_MAX_DAYS) {
    return { playbook: 'RED_REJECTED_OR_REDUCED', situation: `Claim rejected or heavily reduced and the policy expires in ${days} days` };
  }
  if (i.slowOrManyQueries) return { playbook: 'AMBER_SLOW_PAID', situation: 'Claim paid, but late or after several queries' };
  if (i.premiumRisingAfterClaim) return { playbook: 'AMBER_PREMIUM_AFTER_CLAIM', situation: 'Premium is rising after a claim' };
  if (i.openComplaint) return { playbook: 'AMBER_OPEN_COMPLAINT', situation: 'A complaint is open' };
  // Green playbooks lead with sales-style messages, so they never apply while a claim or complaint is open.
  if (!i.claimOpen && i.fastCleanClaim) return { playbook: 'GREEN_FAST_CLEAN', situation: 'Claim was paid quickly with no queries' };
  if (!i.claimOpen && i.noClaimsOnTime) return { playbook: 'GREEN_NO_CLAIMS', situation: 'No claims in the term and pays on time' };
  return { playbook: 'GREEN_STANDARD', situation: 'No claims-to-renewal situation needs special handling' };
}

export function classifyRetention(input: C2RInput): C2ROutput {
  const { playbook, situation } = choosePlaybook(input);
  const def = PLAYBOOK_DEFINITIONS[playbook];
  const actions = [...def.actions];
  let suppressGenericReminders = def.suppressGenericReminders;
  let pauseSalesMessages = def.pauseSalesMessages;

  // Overlays from §7.9 and §7.10: an open claim or complaint always pauses sales messages, whatever the playbook.
  if (input.claimOpen && !pauseSalesMessages) {
    pauseSalesMessages = true;
    actions.push('Pause sales messages while the claim is open and route to service recovery');
  }
  if (input.openComplaint && playbook !== 'AMBER_OPEN_COMPLAINT') {
    for (const a of PLAYBOOK_DEFINITIONS.AMBER_OPEN_COMPLAINT.actions) if (!actions.includes(a)) actions.push(a);
    pauseSalesMessages = true;
    suppressGenericReminders = true;
  }

  const signals = effectiveSignals(input).sort((a, b) => b.magnitude - a.magnitude || a.code.localeCompare(b.code));
  const rawDelta = signals.reduce((sum, s) => sum + EFFECT_SIGN[s.effect] * s.magnitude, 0);
  const riskDelta = Math.round(Math.min(RISK_DELTA_MAX, Math.max(RISK_DELTA_MIN, rawDelta)) * 100) / 100;

  const reasons = [situation, ...signals.filter((s) => s.magnitude > 0 || s.effect === 'neutral').map((s) => (
    isKnown(s.code) ? SIGNAL_CATALOGUE[s.code].label.en : `Signal ${s.code}`
  ))];

  return {
    riskClass: def.riskClass,
    playbook,
    reasons,
    actions,
    suppressGenericReminders,
    pauseSalesMessages,
    needsSpecialistSameDay: def.needsSpecialistSameDay,
    riskDelta,
  };
}
