// What a policy gives, in plain words (customer portal, Plans: benefits view). Every value is read from the policy
// row and its product rules (engines/product-rules.ts via withDefaultRules) or, for the plan name and summary, the
// plan catalogue. Labels below only name a rule's keyword in English and Hindi; they carry no amounts or limits.
// Pure: the read model passes the rows in.

import type { Bilingual, HealthProductRules, MotorProductRules } from '../../engines/types.ts';
import type { Line } from '../../core/types.ts';
import { ADD_ON_LABELS, addCalendarDays, ageOn, withDefaultRules } from '../../engines/product-rules.ts';
import { CUMULATIVE_BONUS_DEFAULTS, addDays, daysFrom } from '../renewals/rules.ts';
import { addOnLabel } from './pricing.ts';
import type { Plan } from './catalogue.ts';

// ------------------------------------------------------------------ labels for rule keywords

const same = (s: string): Bilingual => ({ en: s, hi: s });

export const HEALTH_EXCLUSION_LABELS: Record<string, Bilingual> = {
  cosmetic: { en: 'Cosmetic or plastic surgery that is not needed after an accident or illness', hi: 'कॉस्मेटिक या प्लास्टिक सर्जरी, जब वह दुर्घटना या बीमारी के बाद ज़रूरी न हो' },
  obesity: { en: 'Treatment for weight loss or obesity, unless the policy wording allows it', hi: 'वज़न घटाने या मोटापे का इलाज, जब तक पॉलिसी की शर्तें इसकी अनुमति न दें' },
  infertility: { en: 'Infertility and assisted conception', hi: 'बांझपन और सहायक गर्भधारण का इलाज' },
  'self-inflicted': { en: 'Injury someone causes to themselves on purpose', hi: 'जानबूझकर खुद को पहुँचाई गई चोट' },
  'attempted suicide': { en: 'Treatment after attempted suicide, unless the law requires cover', hi: 'आत्महत्या के प्रयास के बाद का इलाज, जब तक कानून कवर ज़रूरी न करे' },
  'adventure sport': { en: 'Injury from adventure or hazardous sports', hi: 'साहसिक या खतरनाक खेलों से लगी चोट' },
  war: { en: 'War, invasion or similar events', hi: 'युद्ध, आक्रमण या ऐसी घटनाएँ' },
  alcoholism: { en: 'Treatment for alcohol dependence', hi: 'शराब की लत का इलाज' },
  'substance abuse': { en: 'Treatment for drug or substance dependence', hi: 'नशीले पदार्थों की लत का इलाज' },
  nuclear: { en: 'Nuclear, chemical or biological contamination', hi: 'परमाणु, रासायनिक या जैविक प्रदूषण' },
};

export const MOTOR_EXCLUSION_LABELS: Record<string, Bilingual> = {
  drunk_driving: { en: 'Damage while the driver is under the influence of alcohol or drugs', hi: 'शराब या नशे की हालत में गाड़ी चलाते समय हुआ नुकसान' },
  no_licence: { en: 'Damage while someone without a valid licence is driving', hi: 'बिना वैध लाइसेंस वाले व्यक्ति के गाड़ी चलाते समय हुआ नुकसान' },
  commercial_use: { en: 'Use for hire or reward, such as a taxi or goods delivery', hi: 'किराये या कमाई के लिए इस्तेमाल, जैसे टैक्सी या सामान ढोना' },
  wear_and_tear: { en: 'Normal wear and tear and ageing of parts', hi: 'सामान्य घिसाई और पुर्ज़ों का पुराना होना' },
  mechanical_breakdown: { en: 'Mechanical breakdown that is not caused by an accident', hi: 'दुर्घटना के बिना हुई मशीनी खराबी' },
  electrical_breakdown: { en: 'Electrical breakdown that is not caused by an accident', hi: 'दुर्घटना के बिना हुई बिजली की खराबी' },
  consequential_loss: { en: 'Loss that follows from the damage, such as lost income or a hired car', hi: 'नुकसान के बाद होने वाला घाटा, जैसे आमदनी का नुकसान या किराये की गाड़ी' },
  racing: { en: 'Racing, speed testing or rallies', hi: 'रेसिंग, स्पीड टेस्ट या रैली' },
  war: { en: 'War, invasion or similar events', hi: 'युद्ध, आक्रमण या ऐसी घटनाएँ' },
  nuclear: { en: 'Nuclear, chemical or biological contamination', hi: 'परमाणु, रासायनिक या जैविक प्रदूषण' },
};

export const PERIL_LABELS: Record<string, Bilingual> = {
  accident: { en: 'Accident', hi: 'दुर्घटना' }, collision: { en: 'Collision', hi: 'टक्कर' }, fire: { en: 'Fire', hi: 'आग' },
  explosion: { en: 'Explosion', hi: 'विस्फोट' }, 'self ignition': { en: 'Self-ignition', hi: 'अपने-आप आग लगना' }, lightning: { en: 'Lightning', hi: 'बिजली गिरना' },
  theft: { en: 'Theft', hi: 'चोरी' }, burglary: { en: 'Burglary', hi: 'सेंधमारी' }, housebreaking: { en: 'Housebreaking', hi: 'घर में घुसकर चोरी' },
  riot: { en: 'Riot', hi: 'दंगा' }, strike: { en: 'Strike', hi: 'हड़ताल' }, 'malicious act': { en: 'Malicious damage', hi: 'जानबूझकर किया गया नुकसान' },
  terrorism: { en: 'Terrorism', hi: 'आतंकवाद' }, flood: { en: 'Flood', hi: 'बाढ़' }, inundation: { en: 'Waterlogging', hi: 'जलभराव' },
  cyclone: { en: 'Cyclone', hi: 'चक्रवात' }, storm: { en: 'Storm', hi: 'तूफ़ान' }, hailstorm: { en: 'Hailstorm', hi: 'ओलावृष्टि' },
  earthquake: { en: 'Earthquake', hi: 'भूकंप' }, landslide: { en: 'Landslide', hi: 'भूस्खलन' }, rockslide: { en: 'Rockslide', hi: 'चट्टान खिसकना' },
  transit: { en: 'Damage in transit by road, rail or water', hi: 'सड़क, रेल या जलमार्ग से ले जाते समय नुकसान' },
};

export const DISEASE_LABELS: Record<string, Bilingual> = {
  cataract: { en: 'Cataract', hi: 'मोतियाबिंद' }, hernia: { en: 'Hernia', hi: 'हर्निया' }, hydrocele: { en: 'Hydrocele', hi: 'हाइड्रोसील' },
  hysterectomy: { en: 'Hysterectomy', hi: 'गर्भाशय निकालना' }, fibroid: { en: 'Fibroids', hi: 'फाइब्रॉइड' }, 'knee replacement': { en: 'Knee replacement', hi: 'घुटना बदलना' },
  'hip replacement': { en: 'Hip replacement', hi: 'कूल्हा बदलना' }, 'joint replacement': { en: 'Other joint replacement', hi: 'अन्य जोड़ बदलना' },
  'kidney stone': { en: 'Kidney stones', hi: 'गुर्दे की पथरी' }, 'renal calculus': { en: 'Kidney stones', hi: 'गुर्दे की पथरी' },
  gallstone: { en: 'Gallstones', hi: 'पित्त की पथरी' }, cholelithiasis: { en: 'Gallstones', hi: 'पित्त की पथरी' }, sinusitis: { en: 'Sinusitis', hi: 'साइनस' },
  'deviated nasal septum': { en: 'Deviated nasal septum', hi: 'नाक की हड्डी टेढ़ी होना' }, tonsillitis: { en: 'Tonsillitis', hi: 'टॉन्सिल' },
  piles: { en: 'Piles', hi: 'बवासीर' }, haemorrhoids: { en: 'Piles', hi: 'बवासीर' }, fissure: { en: 'Fissure', hi: 'फ़िशर' }, fistula: { en: 'Fistula', hi: 'भगंदर' },
  'varicose veins': { en: 'Varicose veins', hi: 'वैरिकोज़ नसें' }, 'benign prostatic hyperplasia': { en: 'Enlarged prostate', hi: 'प्रोस्टेट बढ़ना' },
};

const SUB_LIMIT_UNITS: Record<string, Bilingual> = { cataract: { en: 'per eye', hi: 'प्रति आँख' }, 'knee replacement': { en: 'per knee', hi: 'प्रति घुटना' } };

/** Effects for add-on codes held on older policies whose codes differ from the add-on catalogue. */
const ADD_ON_ALIASES: Record<string, string> = { zero_dep: 'zero_depreciation', rsa: 'roadside_assistance', roadside: 'roadside_assistance' };

export function termLabel(map: Record<string, Bilingual>, key: string): Bilingual {
  return map[key] ?? same(key.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()));
}

/** One label per distinct meaning (the rules list synonyms such as "kidney stone" and "renal calculus"). */
function distinctLabels(map: Record<string, Bilingual>, keys: string[]): Bilingual[] {
  const seen = new Set<string>();
  const out: Bilingual[] = [];
  for (const k of keys) {
    const l = termLabel(map, k);
    if (seen.has(l.en)) continue;
    seen.add(l.en);
    out.push(l);
  }
  return out;
}

// ------------------------------------------------------------------ the view

export type PolicyFacts = {
  policyNo: string;
  line: Line;
  planName: string;
  status: string;
  productCode: string;
  productName: string;
  productRules: unknown;
  wordingVersion: string;
  periodStart: string;
  periodEnd: string;
  firstInception: string;
  sumInsuredPaise: number;
  bonusPaise: number;
  ncbPercent: number;
  deductiblePaise: number;
  copayPercent: number;
  addOns: string[];
  risk: Record<string, unknown>;
  isGroup: boolean;
  members: Array<{ name: string; relation: string; dob: string; coveredSince: string; preExisting: string[] }>;
};

export type WaitingPeriod = {
  code: 'initial' | 'specific' | 'ped' | 'moratorium';
  days: number | null;
  months: number | null;
  members: Array<{ name: string; endsOn: string; served: boolean }>;
};

export type PolicyBenefits = {
  policyNo: string;
  line: Line;
  planName: string;
  plan: { code: string; name: Bilingual; summary: Bilingual } | null;
  productName: string;
  wordingVersion: string;
  status: string;
  isGroup: boolean;
  period: { start: string; end: string; renewalDue: string; firstInception: string; daysToEnd: number };
  cover: { sumInsuredPaise: number; bonusPaise: number; totalPaise: number };
  health: null | {
    roomRent: { waived: boolean; percentPerDay: number; paisePerDay: number };
    icu: { percentPerDay: number; paisePerDay: number };
    copay: { policyPercent: number; seniorPercent: number; seniorAge: number; members: Array<{ name: string; age: number; percent: number }> };
    deductiblePaise: number;
    preHospitalisationDays: number;
    postHospitalisationDays: number;
    bonus: { stepPercent: number; capPercent: number; paise: number; capPaise: number };
    waiting: WaitingPeriod[];
    specificDiseases: Bilingual[];
    subLimits: Array<{ label: Bilingual; capPaise: number; per: Bilingual | null }>;
    grace: { days: number; coverInGrace: boolean };
    members: Array<{ name: string; relation: string; age: number; coveredSince: string; preExisting: string[] }>;
  };
  motor: null | {
    thirdPartyOnly: boolean;
    idvPaise: number | null;
    ncbPercent: number;
    ncbRetentionDays: number;
    compulsoryDeductible: { cc: number | null; paise: number | null; upTo1500ccPaise: number; above1500ccPaise: number };
    voluntaryDeductiblePaise: number;
    totalLossPercent: number;
    perils: Bilingual[];
    vehicle: { regNo: string | null; makeModel: string | null; year: number | null; cc: number | null };
    thirdPartyPropertyLimitPaise: number | null;
  };
  addOns: Array<{ code: string; label: Bilingual; effect: Bilingual | null }>;
  notCovered: Bilingual[];
};

function addMonths(day: string, months: number): string {
  const [y, m, d] = day.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + months, d)).toISOString().slice(0, 10);
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : null);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

export function policyBenefits(p: PolicyFacts, plan: Plan | null, today: string): PolicyBenefits {
  const raw = (p.productRules && typeof p.productRules === 'object' ? p.productRules : {}) as Record<string, unknown>;
  const addOns = p.addOns.map((code) => {
    const effect = ADD_ON_LABELS[code]?.effect ?? ADD_ON_LABELS[ADD_ON_ALIASES[code] ?? '']?.effect ?? null;
    return { code, label: ADD_ON_LABELS[code]?.label ?? addOnLabel(code), effect };
  });
  const base = {
    policyNo: p.policyNo, line: p.line, planName: p.planName, status: p.status, isGroup: p.isGroup,
    plan: plan ? { code: plan.code, name: plan.name, summary: plan.summary } : null,
    productName: p.productName, wordingVersion: p.wordingVersion,
    period: { start: p.periodStart, end: p.periodEnd, renewalDue: addDays(p.periodEnd, 1), firstInception: p.firstInception, daysToEnd: daysFrom(today, p.periodEnd) },
    cover: { sumInsuredPaise: p.sumInsuredPaise, bonusPaise: p.line === 'health' ? p.bonusPaise : 0, totalPaise: p.sumInsuredPaise + (p.line === 'health' ? p.bonusPaise : 0) },
    addOns,
  };

  if (p.line === 'health') {
    const rules = withDefaultRules('health', raw) as HealthProductRules;
    const waived = p.addOns.includes('room_rent_waiver');
    const step = num(raw.cumulativeBonusPercent) ?? CUMULATIVE_BONUS_DEFAULTS.stepPercent;
    const cap = num(raw.cumulativeBonusCapPercent) ?? CUMULATIVE_BONUS_DEFAULTS.capPercent;
    const members = p.members.map((m) => ({ name: m.name, relation: m.relation, age: ageOn(m.dob, today), coveredSince: m.coveredSince, preExisting: m.preExisting }));
    const waitingFor = (code: WaitingPeriod['code'], days: number | null, months: number | null): WaitingPeriod => ({
      code, days, months,
      members: p.members.map((m) => {
        const endsOn = days !== null ? addCalendarDays(m.coveredSince, days) : addMonths(m.coveredSince, months ?? 0);
        return { name: m.name, endsOn, served: endsOn <= today };
      }),
    });
    return {
      ...base,
      health: {
        roomRent: { waived, percentPerDay: rules.roomRentPercentPerDay, paisePerDay: Math.round((p.sumInsuredPaise * rules.roomRentPercentPerDay) / 100) },
        icu: { percentPerDay: rules.icuPercentPerDay, paisePerDay: Math.round((p.sumInsuredPaise * rules.icuPercentPerDay) / 100) },
        copay: {
          policyPercent: p.copayPercent, seniorPercent: rules.seniorCopayPercent, seniorAge: rules.seniorCopayAge,
          members: members.map((m) => ({ name: m.name, age: m.age, percent: Math.max(p.copayPercent, m.age >= rules.seniorCopayAge ? rules.seniorCopayPercent : 0) })),
        },
        deductiblePaise: p.deductiblePaise,
        preHospitalisationDays: rules.preHospitalisationDays,
        postHospitalisationDays: rules.postHospitalisationDays,
        bonus: { stepPercent: step, capPercent: cap, paise: p.bonusPaise, capPaise: Math.round((p.sumInsuredPaise * cap) / 100) },
        waiting: [
          waitingFor('initial', rules.initialWaitingDays, null),
          waitingFor('specific', null, rules.specificDiseaseWaitingMonths),
          waitingFor('ped', null, rules.pedWaitingMonths),
          waitingFor('moratorium', null, rules.moratoriumMonths),
        ],
        specificDiseases: distinctLabels(DISEASE_LABELS, rules.specificDiseases),
        subLimits: Object.entries(rules.subLimits).map(([k, capPaise]) => ({ label: termLabel(DISEASE_LABELS, k), capPaise, per: SUB_LIMIT_UNITS[k] ?? null })),
        grace: { days: p.risk.premiumMode === 'monthly' ? rules.graceDaysMonthly : rules.graceDaysAnnual, coverInGrace: raw.graceCover === true },
        members,
      },
      motor: null,
      notCovered: distinctLabels(HEALTH_EXCLUSION_LABELS, rules.exclusions),
    };
  }

  const rules = withDefaultRules('motor', raw) as MotorProductRules;
  const risk = p.risk ?? {};
  const thirdPartyOnly = risk.cover === 'third_party' || plan?.code === 'MS-THIRD-PARTY';
  const cc = num(risk.cc);
  const premium = (risk.premium ?? {}) as Record<string, unknown>;
  return {
    ...base,
    health: null,
    motor: {
      thirdPartyOnly,
      idvPaise: thirdPartyOnly ? null : num(risk.idvPaise) ?? num(premium.idvPaise) ?? p.sumInsuredPaise,
      ncbPercent: p.ncbPercent,
      ncbRetentionDays: rules.ncbRetentionDays,
      compulsoryDeductible: {
        cc, paise: cc === null ? null : cc > 1500 ? rules.compulsoryDeductiblePaise.above1500cc : rules.compulsoryDeductiblePaise.upTo1500cc,
        upTo1500ccPaise: rules.compulsoryDeductiblePaise.upTo1500cc, above1500ccPaise: rules.compulsoryDeductiblePaise.above1500cc,
      },
      voluntaryDeductiblePaise: p.deductiblePaise,
      totalLossPercent: rules.totalLossPercentOfIdv,
      perils: distinctLabels(PERIL_LABELS, rules.coveredPerils),
      vehicle: {
        regNo: str(risk.regNo), makeModel: [str(risk.make), str(risk.model)].filter(Boolean).join(' ') || null,
        year: num(risk.manufactureYear), cc,
      },
      thirdPartyPropertyLimitPaise: thirdPartyOnly ? p.sumInsuredPaise : null,
    },
    notCovered: [
      ...(thirdPartyOnly ? [{ en: 'Any damage to your own car, or its theft', hi: 'आपकी अपनी कार का कोई भी नुकसान, या उसकी चोरी' }] : []),
      ...distinctLabels(MOTOR_EXCLUSION_LABELS, rules.exclusions),
    ],
  };
}
