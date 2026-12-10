// New-business acceptance (requirements §7.10: underwriting is flagged before payment; rule 1: automation never
// declines). The rules either accept a proposal or refer it to an underwriter with plain reasons. They never decline:
// only a named underwriter can, with a written reason. Pure: the inputs are returned with the outcome so the
// decision row stores exactly what the rule saw (rule 5).

import type { Bilingual } from '../../engines/types.ts';
import type { HealthPlan, MotorPlan, Plan } from './catalogue.ts';
import { type MemberInput, type VehicleInput, idvFor, isChild, memberAge, vehicleAgeYears } from './pricing.ts';
import { calendarDaysBetween } from '../../engines/product-rules.ts';

export const SALES_ACCEPTANCE_RULES_ID = 'rule:new-business-acceptance@2026.12';
/** Hours an underwriter has to decide a referred proposal. */
export const UNDERWRITING_SLA_HOURS = 48;

export type YesNo = 'yes' | 'no';

export type HealthDeclarations = {
  /** Diagnosed with or treated for any illness or condition in the last four years. */
  conditions: YesNo;
  /** Admitted to hospital in the last four years. */
  hospitalised: YesNo;
  /** Taking medicine regularly. */
  medicines: YesNo;
  /** Uses tobacco in any form. */
  tobacco: YesNo;
  /** What each member has, when any answer above is yes (index into the proposal's members). */
  memberConditions: Array<{ member: number; text: string }>;
};

export type MotorDeclarations = {
  /** The car is used privately, not for hire or reward. */
  privateUse: YesNo;
  /** The car has damage that is not repaired. */
  existingDamage: YesNo;
};

export type Declarations = { line: 'health'; health: HealthDeclarations } | { line: 'motor'; motor: MotorDeclarations };

export type ReferralReason = { code: string; text: Bilingual; data: Record<string, unknown> };

export type Acceptance = {
  outcome: 'accepted' | 'referred';
  reasons: ReferralReason[];
  ruleRef: string;
  inputs: Record<string, unknown>;
};

export const HEALTH_QUESTIONS: Array<{ key: Exclude<keyof HealthDeclarations, 'memberConditions'>; text: Bilingual }> = [
  { key: 'conditions', text: { en: 'In the last four years, has anyone to be covered been diagnosed with or treated for any illness or condition? For example diabetes, blood pressure, a heart, thyroid or kidney condition, or cancer.', hi: 'पिछले चार साल में क्या कवर होने वाले किसी व्यक्ति को कोई बीमारी या स्थिति बताई गई है या उसका इलाज हुआ है? जैसे डायबिटीज़, ब्लड प्रेशर, दिल, थायरॉइड या किडनी की समस्या, या कैंसर।' } },
  { key: 'hospitalised', text: { en: 'In the last four years, has anyone to be covered been admitted to a hospital?', hi: 'पिछले चार साल में क्या कवर होने वाला कोई व्यक्ति अस्पताल में भर्ती हुआ है?' } },
  { key: 'medicines', text: { en: 'Does anyone to be covered take medicine regularly?', hi: 'क्या कवर होने वाला कोई व्यक्ति नियमित रूप से दवा लेता है?' } },
  { key: 'tobacco', text: { en: 'Does anyone to be covered use tobacco in any form, including smoking or chewing?', hi: 'क्या कवर होने वाला कोई व्यक्ति किसी भी रूप में तंबाकू लेता है, जैसे धूम्रपान या चबाना?' } },
];

export const MOTOR_QUESTIONS: Array<{ key: keyof MotorDeclarations; text: Bilingual }> = [
  { key: 'privateUse', text: { en: 'Is the car used only privately, and never to carry paying passengers or goods for hire?', hi: 'क्या कार केवल निजी काम में आती है, और कभी किराये पर सवारी या सामान ढोने में नहीं?' } },
  { key: 'existingDamage', text: { en: 'Does the car have any damage today that has not been repaired?', hi: 'क्या कार में आज कोई ऐसा नुकसान है जिसकी मरम्मत नहीं हुई है?' } },
];

function healthReasons(plan: HealthPlan, members: MemberInput[], sumInsuredPaise: number, startDay: string, d: HealthDeclarations): ReferralReason[] {
  const out: ReferralReason[] = [];
  const declared = (['conditions', 'hospitalised', 'medicines'] as const).filter((k) => d[k] === 'yes');
  if (declared.length) {
    out.push({
      code: 'health_declared',
      text: { en: 'You told us about a health condition, a hospital stay or regular medicine.', hi: 'आपने किसी स्वास्थ्य स्थिति, अस्पताल में भर्ती या नियमित दवा के बारे में बताया है।' },
      data: { answers: declared, conditions: d.memberConditions.map((c) => ({ member: c.member, text: c.text })) },
    });
  }
  if (d.tobacco === 'yes') {
    out.push({ code: 'tobacco', text: { en: 'You told us someone uses tobacco.', hi: 'आपने बताया है कि कोई तंबाकू लेता है।' }, data: {} });
  }
  const ages = members.map((m) => ({ child: isChild(plan, m), age: memberAge(m, startDay), days: calendarDaysBetween(m.dob, startDay) }));
  const outside = ages.filter((a) => (a.child
    ? a.days < plan.entryAge.childMinDays || a.age > plan.entryAge.childMax
    : a.age < plan.entryAge.adultMin || a.age > plan.entryAge.adultMax));
  if (outside.length) {
    out.push({
      code: 'entry_age',
      text: {
        en: `Someone is outside this plan's joining ages (adults ${plan.entryAge.adultMin} to ${plan.entryAge.adultMax}${plan.members.maxChildren ? `, children up to ${plan.entryAge.childMax}` : ''}).`,
        hi: `कोई व्यक्ति इस प्लान की जुड़ने की उम्र से बाहर है (वयस्क ${plan.entryAge.adultMin} से ${plan.entryAge.adultMax}${plan.members.maxChildren ? `, बच्चे ${plan.entryAge.childMax} तक` : ''})।`,
      },
      data: { ages: outside.map((a) => a.age), entryAge: plan.entryAge },
    });
  }
  const oldest = Math.max(...ages.map((a) => a.age));
  if (oldest >= plan.review.ageFrom && sumInsuredPaise > plan.review.sumInsuredAbovePaise) {
    out.push({
      code: 'sum_insured_for_age',
      text: { en: 'The sum insured is above what we can accept without a review at this age.', hi: 'इस उम्र में यह बीमा राशि बिना समीक्षा के स्वीकार की जा सकने वाली सीमा से ज़्यादा है।' },
      data: { oldest, ageFrom: plan.review.ageFrom, sumInsuredPaise, limitPaise: plan.review.sumInsuredAbovePaise },
    });
  }
  return out;
}

function motorReasons(plan: MotorPlan, v: VehicleInput, startDay: string, d: MotorDeclarations): ReferralReason[] {
  const out: ReferralReason[] = [];
  if (d.privateUse === 'no') {
    out.push({ code: 'commercial_use', text: { en: 'You told us the car is used for hire or reward. This plan is for private cars.', hi: 'आपने बताया है कि कार किराये या कमाई के लिए चलती है। यह प्लान निजी कारों के लिए है।' }, data: {} });
  }
  if (d.existingDamage === 'yes') {
    out.push({ code: 'existing_damage', text: { en: 'You told us the car has damage that is not repaired. We need to inspect it first.', hi: 'आपने बताया है कि कार में बिना मरम्मत का नुकसान है। हमें पहले उसकी जाँच करनी होगी।' }, data: {} });
  }
  const age = vehicleAgeYears(v.manufactureYear, startDay);
  if (plan.review.vehicleAgeAboveYears !== null && age > plan.review.vehicleAgeAboveYears) {
    out.push({
      code: 'vehicle_age',
      text: { en: `The car is more than ${plan.review.vehicleAgeAboveYears} years old, so we inspect it before we cover it.`, hi: `कार ${plan.review.vehicleAgeAboveYears} साल से ज़्यादा पुरानी है, इसलिए कवर से पहले हम उसकी जाँच करते हैं।` },
      data: { vehicleAgeYears: Math.round(age * 10) / 10, limitYears: plan.review.vehicleAgeAboveYears },
    });
  }
  if (plan.cover === 'comprehensive' && plan.review.idvAbovePaise !== null) {
    const { idvPaise } = idvFor(v.exShowroomPaise, age);
    if (idvPaise > plan.review.idvAbovePaise) {
      out.push({ code: 'high_value', text: { en: 'The car\'s insured value is above what we can accept without a review.', hi: 'कार का बीमित मूल्य बिना समीक्षा के स्वीकार की जा सकने वाली सीमा से ज़्यादा है।' }, data: { idvPaise, limitPaise: plan.review.idvAbovePaise } });
    }
  }
  return out;
}

/**
 * Accepts or refers. KYC that is not verified always refers (we cannot issue to an unverified customer, and the
 * rules may not say no). Members, vehicle and options have already been checked for form and plan structure.
 */
export function assessProposal(input: {
  plan: Plan; startDay: string; kycVerified: boolean; sumInsuredPaise: number;
  members?: MemberInput[]; vehicle?: VehicleInput | null; declarations: Declarations;
}): Acceptance {
  const reasons: ReferralReason[] = [];
  if (!input.kycVerified) {
    reasons.push({ code: 'kyc', text: { en: 'We need to finish checking your identity documents (KYC).', hi: 'हमें आपके पहचान दस्तावेज़ों (KYC) की जाँच पूरी करनी है।' }, data: {} });
  }
  if (input.plan.line === 'health' && input.declarations.line === 'health') {
    reasons.push(...healthReasons(input.plan, input.members ?? [], input.sumInsuredPaise, input.startDay, input.declarations.health));
  } else if (input.plan.line === 'motor' && input.declarations.line === 'motor' && input.vehicle) {
    reasons.push(...motorReasons(input.plan, input.vehicle, input.startDay, input.declarations.motor));
  } else {
    throw new Error('Declarations do not match the plan');
  }
  return {
    outcome: reasons.length ? 'referred' : 'accepted',
    reasons,
    ruleRef: SALES_ACCEPTANCE_RULES_ID,
    inputs: {
      planCode: input.plan.code, startDay: input.startDay, kycVerified: input.kycVerified, sumInsuredPaise: input.sumInsuredPaise,
      declarations: input.declarations.line === 'health'
        ? { ...input.declarations.health, memberConditions: input.declarations.health.memberConditions.length }
        : input.declarations.motor,
      memberAges: (input.members ?? []).map((m) => memberAge(m, input.startDay)),
      vehicle: input.vehicle ? { manufactureYear: input.vehicle.manufactureYear, cc: input.vehicle.cc, exShowroomPaise: input.vehicle.exShowroomPaise } : null,
    },
  };
}
