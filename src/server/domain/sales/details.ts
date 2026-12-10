// Checks on who or what a proposal covers, before it is priced. These are about the form and the plan's structure
// (how many adults, which relations, a real date): they stop an application that cannot be priced, with a plain
// message. Ages and values outside a plan's limits are not checked here: they go to an underwriter (underwriting.ts).
// Pure.

import type { Bilingual } from '../../engines/types.ts';
import { NCB_SLABS } from '../../engines/quote.ts';
import type { HealthPlan, MotorPlan } from './catalogue.ts';
import type { MemberInput, VehicleInput } from './pricing.ts';

export const RELATIONS: Record<string, Bilingual> = {
  self: { en: 'Self', hi: 'स्वयं' },
  spouse: { en: 'Spouse', hi: 'जीवनसाथी' },
  son: { en: 'Son', hi: 'पुत्र' },
  daughter: { en: 'Daughter', hi: 'पुत्री' },
  father: { en: 'Father', hi: 'पिता' },
  mother: { en: 'Mother', hi: 'माता' },
};

export const NOMINEE_RELATIONS = ['spouse', 'son', 'daughter', 'father', 'mother', 'brother', 'sister', 'other'] as const;

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

export function isRealDay(value: string): boolean {
  if (!ISO_DAY.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** Indian registration number, e.g. MH 12 AB 1234 or a BH-series number. Spaces and hyphens are ignored. */
export function normaliseRegistration(value: string): string {
  return value.toUpperCase().replace(/[\s-]/g, '');
}

export function isRegistration(value: string): boolean {
  const v = normaliseRegistration(value);
  return /^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{1,4}$/.test(v) || /^\d{2}BH\d{4}[A-Z]{1,2}$/.test(v);
}

export function memberProblems(plan: HealthPlan, members: MemberInput[], today: string): Bilingual[] {
  const out: Bilingual[] = [];
  if (!members.length) return [{ en: 'Add the person to be covered.', hi: 'कवर होने वाले व्यक्ति को जोड़ें।' }];
  const adults = members.filter((m) => plan.members.adultRelations.includes(m.relation));
  const children = members.filter((m) => plan.members.childRelations.includes(m.relation));
  if (adults.length + children.length !== members.length) {
    const allowed = [...plan.members.adultRelations, ...plan.members.childRelations].map((r) => RELATIONS[r] ?? { en: r, hi: r });
    out.push({ en: `This plan covers: ${allowed.map((r) => r.en.toLowerCase()).join(', ')}.`, hi: `यह प्लान इन्हें कवर करता है: ${allowed.map((r) => r.hi).join(', ')}।` });
  }
  if (adults.length < 1) out.push({ en: 'Add at least one adult.', hi: 'कम से कम एक वयस्क जोड़ें।' });
  if (adults.length > plan.members.maxAdults) {
    out.push({ en: `This plan covers up to ${plan.members.maxAdults} ${plan.members.maxAdults === 1 ? 'adult' : 'adults'}.`, hi: `यह प्लान अधिकतम ${plan.members.maxAdults} वयस्क को कवर करता है।` });
  }
  if (children.length > plan.members.maxChildren) {
    out.push({ en: `This plan covers up to ${plan.members.maxChildren} children.`, hi: `यह प्लान अधिकतम ${plan.members.maxChildren} बच्चों को कवर करता है।` });
  }
  const selfCount = members.filter((m) => m.relation === 'self').length;
  if (plan.members.selfRequired && selfCount !== 1) out.push({ en: 'Include yourself once on a family plan.', hi: 'फ़ैमिली प्लान में खुद को एक बार शामिल करें।' });
  if (!plan.members.selfRequired && selfCount > 1) out.push({ en: 'You can be on the plan only once.', hi: 'आप प्लान में केवल एक बार हो सकते हैं।' });
  if (members.filter((m) => m.relation === 'spouse').length > 1) out.push({ en: 'Add only one spouse.', hi: 'केवल एक जीवनसाथी जोड़ें।' });
  for (const m of members) {
    if (m.name.trim().length < 2) { out.push({ en: 'Enter each person\'s full name.', hi: 'हर व्यक्ति का पूरा नाम लिखें।' }); break; }
  }
  for (const m of members) {
    if (!isRealDay(m.dob) || m.dob > today || m.dob < '1900-01-01') { out.push({ en: 'Enter a real date of birth for each person.', hi: 'हर व्यक्ति की सही जन्म तिथि लिखें।' }); break; }
  }
  return out;
}

export function vehicleProblems(plan: MotorPlan, v: VehicleInput, today: string): Bilingual[] {
  const out: Bilingual[] = [];
  const year = Number(today.slice(0, 4));
  if (!isRegistration(v.regNo)) out.push({ en: 'Enter the registration number as it is on the RC, for example MH 12 AB 1234.', hi: 'रजिस्ट्रेशन नंबर RC के अनुसार लिखें, जैसे MH 12 AB 1234।' });
  if (v.make.trim().length < 2 || v.model.trim().length < 1) out.push({ en: 'Enter the car\'s make and model.', hi: 'कार की कंपनी और मॉडल लिखें।' });
  if (!Number.isInteger(v.manufactureYear) || v.manufactureYear < 1980 || v.manufactureYear > year) {
    out.push({ en: `Enter the year of manufacture, between 1980 and ${year}.`, hi: `निर्माण का साल 1980 से ${year} के बीच लिखें।` });
  }
  if (!Number.isInteger(v.cc) || v.cc < 600 || v.cc > 7000) out.push({ en: 'Enter the engine size in cc, as on the RC.', hi: 'इंजन का आकार cc में RC के अनुसार लिखें।' });
  if (plan.cover === 'comprehensive' && (v.exShowroomPaise < 1_00_000_00 || v.exShowroomPaise > 5_00_00_000_00)) {
    out.push({ en: 'Enter the ex-showroom price of the car, between ₹1 lakh and ₹5 crore.', hi: 'कार की एक्स-शोरूम कीमत ₹1 लाख से ₹5 करोड़ के बीच लिखें।' });
  }
  if (!(NCB_SLABS as readonly number[]).includes(v.previousNcbPercent)) out.push({ en: 'Choose the no-claim bonus on your current policy.', hi: 'अपनी मौजूदा पॉलिसी का नो-क्लेम बोनस चुनें।' });
  if (v.previousPolicyEnd !== null && (!isRealDay(v.previousPolicyEnd) || v.previousPolicyEnd < '2000-01-01')) {
    out.push({ en: 'Enter a real end date for your current policy, or leave it empty.', hi: 'अपनी मौजूदा पॉलिसी की सही समाप्ति तिथि लिखें, या खाली छोड़ें।' });
  } else if (v.previousPolicyEnd !== null && Date.parse(`${v.previousPolicyEnd}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`) > MAX_DAYS_AHEAD * 86_400_000) {
    out.push({ en: `You can buy this cover up to ${MAX_DAYS_AHEAD} days before your current policy ends.`, hi: `आप यह कवर अपनी मौजूदा पॉलिसी खत्म होने से अधिकतम ${MAX_DAYS_AHEAD} दिन पहले खरीद सकते हैं।` });
  }
  return out;
}

/** Cover starts today, or for a car insured elsewhere until a later date, the day after that policy ends. */
export function plannedStart(today: string, previousPolicyEnd: string | null): string {
  if (!previousPolicyEnd || previousPolicyEnd < today) return today;
  return new Date(Date.parse(`${previousPolicyEnd}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

/** How far ahead of the current policy's end a car can be insured with us. */
export const MAX_DAYS_AHEAD = 60;
