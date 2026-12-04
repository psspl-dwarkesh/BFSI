// Renewal cross-sell and upsell (§7.5, §12.1 no dark patterns). A pure function: given what the customer holds and
// what the engine priced, it suggests add-ons or riders not held, a higher sum insured, and the other line of
// business when the party holds only one. Nothing is ever pre-selected; every suggestion carries its price and a
// plain reason. The panel is hidden for red-class renewals, while a complaint is open, and after a recent claim
// rejection, because selling to an unhappy customer is the wrong conversation (§7.10, §8.3).

import type { Line } from '../core/types.ts';
import type { Bilingual } from './types.ts';

/** A claim rejected within this many days hides the panel. */
export const CROSS_SELL_REJECTION_DAYS = 180;
/** At most this many suggestions are shown, so the panel stays small. */
export const CROSS_SELL_MAX = 3;

export type CrossSellAddOn = { code: string; label: Bilingual; deltaPaise: number; held: boolean };

export type CrossSellInput = {
  line: Line;
  riskClass: 'red' | 'amber' | 'green' | null;
  openComplaints: number;
  /** Days since the party's most recent rejected claim, or null when none was rejected. */
  daysSinceRejectedClaim: number | null;
  /** The quote's add-on menu: each add-on the policy can take, its price change and whether it is chosen. */
  addOns: CrossSellAddOn[];
  /** Health only: the next sum insured step and what it adds to the total, when it is within the allowed range. */
  higherSumInsured: { sumInsuredPaise: number; deltaPaise: number } | null;
  /** Lines the party holds active policies on. */
  linesHeld: Line[];
  max?: number;
};

export type CrossSellSuggestion = {
  kind: 'add_on' | 'higher_sum_insured' | 'other_line';
  code: string;
  title: Bilingual;
  detail: Bilingual;
  /** What it adds to this renewal's total; null for a separate policy, which is priced on its own. */
  deltaPaise: number | null;
  /** Always false: the customer opts in. */
  preselected: false;
};

export type CrossSellResult =
  | { visible: false; reason: 'red_class' | 'open_complaint' | 'recent_rejection' | 'nothing_to_suggest'; suggestions: [] }
  | { visible: true; reason: null; suggestions: CrossSellSuggestion[] };

const ADD_ON_WHY: Record<string, Bilingual> = {
  zero_depreciation: { en: 'Claims for parts are paid without a cut for wear and tear.', hi: 'पार्ट्स के क्लेम में घिसावट की कटौती नहीं होती।' },
  engine_protect: { en: 'Covers engine damage from water or oil leaks, which the base policy excludes.', hi: 'पानी या तेल रिसाव से इंजन के नुकसान को कवर करता है, जो मूल पॉलिसी में शामिल नहीं है।' },
  consumables: { en: 'Pays for items such as gloves, oils and nuts that claims usually leave out.', hi: 'दस्ताने, तेल, नट जैसी चीज़ों का भुगतान करता है जो क्लेम में आम तौर पर छूट जाती हैं।' },
  ncb_protect: { en: 'One claim in the year does not reset your no-claim bonus.', hi: 'साल में एक क्लेम से आपका नो-क्लेम बोनस शून्य नहीं होता।' },
  rsa: { en: 'Help on the road for a breakdown, flat tyre or towing.', hi: 'ब्रेकडाउन, पंक्चर या टोइंग के लिए सड़क पर मदद।' },
  room_rent_waiver: { en: 'Any hospital room is covered without a daily room rent limit.', hi: 'अस्पताल का कोई भी कमरा बिना दैनिक किराया सीमा के कवर होता है।' },
};

const OTHER_LINE: Record<Line, { code: string; title: Bilingual; detail: Bilingual }> = {
  health: {
    code: 'motor_policy',
    title: { en: 'Motor cover with us', hi: 'हमारे साथ मोटर कवर' },
    detail: { en: 'You hold health cover with us. We can also insure your car, with one app for both.', hi: 'आपका स्वास्थ्य कवर हमारे पास है। हम आपकी कार का बीमा भी कर सकते हैं, दोनों के लिए एक ही ऐप।' },
  },
  motor: {
    code: 'health_policy',
    title: { en: 'Health cover with us', hi: 'हमारे साथ स्वास्थ्य कवर' },
    detail: { en: 'You hold motor cover with us. We can also cover hospital bills for you and your family.', hi: 'आपका मोटर कवर हमारे पास है। हम आपके और आपके परिवार के अस्पताल खर्च भी कवर कर सकते हैं।' },
  },
};

/** Why the panel must stay hidden for this customer, or null when it may show. */
export function crossSellBlocked(input: Pick<CrossSellInput, 'riskClass' | 'openComplaints' | 'daysSinceRejectedClaim'>): 'red_class' | 'open_complaint' | 'recent_rejection' | null {
  if (input.riskClass === 'red') return 'red_class';
  if (input.openComplaints > 0) return 'open_complaint';
  if (input.daysSinceRejectedClaim !== null && input.daysSinceRejectedClaim <= CROSS_SELL_REJECTION_DAYS) return 'recent_rejection';
  return null;
}

/** Suggestions for the renewal checkout. Pure and deterministic; the caller prices options through the quote engine. */
export function crossSell(input: CrossSellInput): CrossSellResult {
  const blocked = crossSellBlocked(input);
  if (blocked) return { visible: false, reason: blocked, suggestions: [] };
  const max = Math.max(0, input.max ?? CROSS_SELL_MAX);
  const out: CrossSellSuggestion[] = [];

  // Add-ons not held, cheapest first: a small, clear step is easier to judge than a large one.
  const notHeld = input.addOns
    .filter((a) => !a.held && a.deltaPaise > 0)
    .sort((a, b) => a.deltaPaise - b.deltaPaise || a.code.localeCompare(b.code));
  for (const a of notHeld.slice(0, 2)) {
    out.push({
      kind: 'add_on', code: a.code, title: a.label,
      detail: ADD_ON_WHY[a.code] ?? { en: 'An optional extra you can add to this renewal.', hi: 'एक वैकल्पिक सुविधा जिसे आप इस रिन्यूअल में जोड़ सकते हैं।' },
      deltaPaise: a.deltaPaise, preselected: false,
    });
  }

  if (input.line === 'health' && input.higherSumInsured && input.higherSumInsured.deltaPaise > 0) {
    out.push({
      kind: 'higher_sum_insured', code: `sum_insured:${input.higherSumInsured.sumInsuredPaise}`,
      title: { en: 'A higher sum insured', hi: 'ज़्यादा बीमा राशि' },
      detail: { en: 'Hospital costs rise every year. More cover means less to pay yourself for a long stay.', hi: 'अस्पताल का खर्च हर साल बढ़ता है। ज़्यादा कवर का मतलब लंबे इलाज में अपनी जेब से कम खर्च।' },
      deltaPaise: input.higherSumInsured.deltaPaise, preselected: false,
    });
  }

  const held = new Set(input.linesHeld);
  if (held.size === 1 && held.has(input.line)) {
    const other = OTHER_LINE[input.line];
    out.push({ kind: 'other_line', code: other.code, title: other.title, detail: other.detail, deltaPaise: null, preselected: false });
  }

  const suggestions = out.slice(0, max);
  return suggestions.length ? { visible: true, reason: null, suggestions } : { visible: false, reason: 'nothing_to_suggest', suggestions: [] };
}
