// Health bill adjudication (requirements §6.9, §6.10, §10.1 "payable amount"). Deterministic, line by line, in paise.
// Order: non-payables → consumables → package cap → room / ICU limits → proportionate deduction on room-linked charges,
// then claim-level adjustments: sub-limit → deductible → co-pay → cap at the sum insured left.
// Proportionate deduction follows the room (not ICU) excess and never applies to medicines, consumables, implants,
// investigations or package lines (IRDAI 2024 master circular, research notes).

import { formatINR, formatNumber } from '../core/money.ts';
import type { AdjudicatedLine, Bilingual, CalcOutput, HealthBillLine, HealthCalcInput } from './types.ts';
import { firstKeyword, keywordIn } from './product-rules.ts';
import { getReason } from './reason-codes.ts';

export const HEALTH_CALC_VERSION = 'calc:health-bill@2026.11';

/** Charges that scale with the room category and therefore take the proportionate deduction. */
export const PROPORTIONATE_CATEGORIES: ReadonlyArray<HealthBillLine['category']> = [
  'nursing', 'surgeon', 'anaesthetist', 'ot', 'consultation', 'other',
];

const en = (paise: number) => formatINR(paise);
const hi = (paise: number) => formatINR(paise, { locale: 'hi' });
const hn = (value: number) => formatNumber(value, 'hi', 1);
const pct = (value: number, locale: 'en' | 'hi' = 'en') => `${formatNumber(Math.round(value * 10) / 10, locale, 1)}%`;

type Adjustment = CalcOutput['adjustments'][number];

function matchPackage(line: HealthBillLine, packages: HealthCalcInput['rules']['packages']) {
  const upper = line.description.toUpperCase();
  for (const [code, pkg] of Object.entries(packages)) {
    if (upper.includes(code.toUpperCase()) || keywordIn(line.description, pkg.name)) return { code, ...pkg };
  }
  return null;
}

function lineDays(line: HealthBillLine): number {
  const days = line.days ?? line.quantity;
  return days > 0 ? days : 1;
}

function resolveActualRoomPerDay(input: HealthCalcInput): number {
  if (input.actualRoomRentPerDayPaise > 0) return input.actualRoomRentPerDayPaise;
  const room = input.lines.find((l) => l.category === 'room');
  return room ? Math.round(room.claimedPaise / lineDays(room)) : 0;
}

function adjustment(code: string, amountPaise: number, plain: Bilingual): Adjustment {
  const reason = getReason(code);
  return { code, label: reason.label, amountPaise, clause: reason.clause, plain };
}

export function adjudicateHealthBill(input: HealthCalcInput): CalcOutput {
  const { rules } = input;
  const waiver = input.addOns.includes('room_rent_waiver');
  const consumablesCovered = input.addOns.includes('consumables');
  const roomEligiblePerDay = Math.round((input.sumInsuredPaise * rules.roomRentPercentPerDay) / 100);
  const icuEligiblePerDay = Math.round((input.sumInsuredPaise * rules.icuPercentPerDay) / 100);
  const actualRoomPerDay = resolveActualRoomPerDay(input);
  const proportionate = !waiver && input.roomCategory !== 'icu' && roomEligiblePerDay > 0 && actualRoomPerDay > roomEligiblePerDay;
  const ratio = proportionate ? roomEligiblePerDay / actualRoomPerDay : 1;
  const ratioPercent = ratio * 100;
  const notes: string[] = [];

  const lines: AdjudicatedLine[] = input.lines.map((line) => {
    const claimed = line.claimedPaise;
    let payable = claimed;
    let reasonCode: string | null = null;
    let explanation: Bilingual | null = null;
    const desc = line.description;

    const nonPayable = line.category === 'non_medical' ? 'non-medical' : firstKeyword(desc, rules.nonPayableKeywords);
    const pkg = line.category === 'package' ? matchPackage(line, rules.packages) : null;

    if (nonPayable) {
      payable = 0;
      reasonCode = 'NON_PAYABLE_ITEM';
      explanation = {
        en: `We paid ${en(0)} of ${en(claimed)} for "${desc}": it is on the list of items that health insurance does not pay for.`,
        hi: `"${desc}" के ${hi(claimed)} में से ${hi(0)} का भुगतान हुआ: यह उन चीज़ों की सूची में है जिनका भुगतान स्वास्थ्य बीमा में नहीं होता।`,
      };
    } else if (line.category === 'consumables' && !consumablesCovered) {
      payable = 0;
      reasonCode = 'CONSUMABLES_NOT_COVERED';
      explanation = {
        en: `We paid ${en(0)} of ${en(claimed)} for "${desc}": consumables are paid only with the Consumables add-on, which this policy does not have.`,
        hi: `"${desc}" के ${hi(claimed)} में से ${hi(0)} का भुगतान हुआ: कंज़्यूमेबल्स का भुगतान केवल कंज़्यूमेबल्स ऐड-ऑन के साथ होता है, जो इस पॉलिसी में नहीं है।`,
      };
    } else if (pkg) {
      const cap = pkg.ratePaise * Math.max(1, line.quantity);
      if (claimed > cap) {
        payable = cap;
        reasonCode = 'PACKAGE_RATE_CAP';
        explanation = {
          en: `We paid ${en(payable)} of ${en(claimed)} for "${desc}": the agreed package rate for ${pkg.name} is ${en(pkg.ratePaise)}${line.quantity > 1 ? ` each (× ${line.quantity})` : ''}.`,
          hi: `"${desc}" के ${hi(claimed)} में से ${hi(payable)} का भुगतान हुआ: ${pkg.name} की तय पैकेज दर ${hi(pkg.ratePaise)}${line.quantity > 1 ? ` प्रति इलाज (× ${hn(line.quantity)})` : ''} है।`,
        };
      }
    } else if ((line.category === 'room' || line.category === 'icu') && !waiver) {
      const icu = line.category === 'icu';
      const days = lineDays(line);
      const perDay = icu ? icuEligiblePerDay : roomEligiblePerDay;
      const eligible = perDay * days;
      if (claimed > eligible) {
        const billedPerDay = Math.round(claimed / days);
        payable = eligible;
        reasonCode = icu ? 'ICU_EXCESS' : 'ROOM_RENT_EXCESS';
        explanation = icu
          ? {
            en: `We paid ${en(payable)} of ${en(claimed)} for the ICU: your plan covers ICU up to ${en(perDay)} a day and the ICU cost ${en(billedPerDay)} a day for ${days} day(s).`,
            hi: `आईसीयू के ${hi(claimed)} में से ${hi(payable)} का भुगतान हुआ: आपकी पॉलिसी में आईसीयू ${hi(perDay)} प्रतिदिन तक कवर है, जबकि ${hn(days)} दिन तक आईसीयू का खर्च ${hi(billedPerDay)} प्रतिदिन था।`,
          }
          : {
            en: `We paid ${en(payable)} of ${en(claimed)} for the room: your plan covers a room up to ${en(perDay)} a day and the room cost ${en(billedPerDay)} a day for ${days} day(s).`,
            hi: `कमरे के ${hi(claimed)} में से ${hi(payable)} का भुगतान हुआ: आपकी पॉलिसी में ${hi(perDay)} प्रतिदिन तक का कमरा कवर है, जबकि ${hn(days)} दिन तक कमरे का किराया ${hi(billedPerDay)} प्रतिदिन था।`,
          };
      }
    } else if (proportionate && PROPORTIONATE_CATEGORIES.includes(line.category)) {
      payable = Math.round((claimed * roomEligiblePerDay) / actualRoomPerDay);
      if (payable < claimed) {
        reasonCode = 'ROOM_RENT_PROPORTIONATE';
        explanation = {
          en: `We paid ${en(payable)} of ${en(claimed)} for "${desc}": the room cost ${en(actualRoomPerDay)} a day against your limit of ${en(roomEligiblePerDay)}, so charges linked to the room are paid in the same ratio (${pct(ratioPercent)}).`,
          hi: `"${desc}" के ${hi(claimed)} में से ${hi(payable)} का भुगतान हुआ: कमरे का किराया ${hi(actualRoomPerDay)} प्रतिदिन था, जबकि आपकी सीमा ${hi(roomEligiblePerDay)} प्रतिदिन है, इसलिए कमरे से जुड़े खर्च उसी अनुपात (${pct(ratioPercent, 'hi')}) में दिए गए हैं।`,
        };
      }
    }

    const flagged = line.confidence !== undefined && line.confidence < input.confidenceThreshold;
    const reason = reasonCode ? getReason(reasonCode) : null;
    const out: AdjudicatedLine = {
      lineNo: line.lineNo,
      category: line.category,
      description: desc,
      quantity: line.quantity,
      claimedPaise: claimed,
      payablePaise: payable,
      reasonCode,
      clause: reason ? reason.clause : null,
      explanation,
      reviewState: flagged ? 'flagged' : 'auto',
    };
    if (line.confidence !== undefined) out.confidence = line.confidence;
    return out;
  });

  const claimedPaise = lines.reduce((sum, l) => sum + l.claimedPaise, 0);
  const linesPayable = lines.reduce((sum, l) => sum + l.payablePaise, 0);
  const adjustments: Adjustment[] = [];
  let running = linesPayable;

  // Sub-limit by diagnosis keyword.
  const subLimitKey = firstKeyword(input.diagnosis, Object.keys(rules.subLimits));
  if (subLimitKey) {
    const cap = rules.subLimits[subLimitKey];
    if (running > cap) {
      const amount = running - cap;
      adjustments.push(adjustment('SUB_LIMIT', amount, {
        en: `Treatment for ${subLimitKey} is paid up to ${en(cap)}. The admissible bill was ${en(running)}, so ${en(amount)} is above the limit.`,
        hi: `${subLimitKey} का इलाज ${hi(cap)} तक दिया जाता है। स्वीकार्य बिल ${hi(running)} था, इसलिए ${hi(amount)} सीमा से ऊपर है।`,
      }));
      running = cap;
    }
    notes.push(`Sub-limit '${subLimitKey}' ${en(cap)} checked against admissible ${en(linesPayable)}.`);
  }

  if (input.deductiblePaise > 0 && running > 0) {
    const amount = Math.min(input.deductiblePaise, running);
    adjustments.push(adjustment('DEDUCTIBLE', amount, {
      en: `The first ${en(input.deductiblePaise)} of each claim is yours under your policy deductible: ${en(amount)} on this claim.`,
      hi: `आपकी पॉलिसी के डिडक्टिबल के अनुसार हर क्लेम के पहले ${hi(input.deductiblePaise)} आप देते हैं: इस क्लेम पर ${hi(amount)}।`,
    }));
    running -= amount;
  }

  if (input.copayPercent > 0 && running > 0) {
    const amount = Math.round((running * input.copayPercent) / 100);
    adjustments.push(adjustment('CO_PAY', amount, {
      en: `You pay ${input.copayPercent}% of the approved ${en(running)} as co-payment: ${en(amount)}.`,
      hi: `स्वीकृत ${hi(running)} का ${hn(input.copayPercent)}% को-पेमेंट के रूप में आप देंगे: ${hi(amount)}।`,
    }));
    running -= amount;
  }

  if (running > input.availableSumInsuredPaise) {
    const available = Math.max(0, input.availableSumInsuredPaise);
    const amount = running - available;
    adjustments.push(adjustment('SUM_INSURED_EXHAUSTED', amount, {
      en: `Your cover left this year is ${en(available)}. We paid ${en(available)} of the approved ${en(running)}. The remaining ${en(amount)} is above your cover.`,
      hi: `इस साल आपका बचा हुआ कवर ${hi(available)} है। स्वीकृत ${hi(running)} में से ${hi(available)} का भुगतान हुआ। बाक़ी ${hi(amount)} आपके कवर से ऊपर है।`,
    }));
    running = available;
  }

  const netPayablePaise = running;
  const flaggedCount = lines.filter((l) => l.reviewState === 'flagged').length;

  if (waiver) notes.push('Room Rent Waiver add-on: room and ICU limits and proportionate deduction not applied.');
  else {
    notes.push(`Eligible room ${en(roomEligiblePerDay)}/day (${rules.roomRentPercentPerDay}% of SI ${en(input.sumInsuredPaise)}), ICU ${en(icuEligiblePerDay)}/day (${rules.icuPercentPerDay}% of SI).`);
    if (proportionate) {
      notes.push(`Room billed ${en(actualRoomPerDay)}/day above eligible ${en(roomEligiblePerDay)}/day: proportionate ratio ${pct(ratioPercent)} applied to ${PROPORTIONATE_CATEGORIES.join(', ')} charges; not applied to medicines, consumables, implants, investigations, ICU or packages.`);
    } else if (input.roomCategory === 'icu') {
      notes.push('Patient in ICU: proportionate deduction does not apply to ICU stays.');
    }
  }
  notes.push(consumablesCovered ? 'Consumables add-on present: consumables payable.' : 'No Consumables add-on: consumables not payable.');
  if (flaggedCount > 0) notes.push(`${flaggedCount} line(s) below extraction confidence ${input.confidenceThreshold} flagged for the processor to confirm.`);

  return {
    lines,
    totals: {
      claimedPaise,
      payablePaise: linesPayable,
      deductionPaise: claimedPaise - linesPayable,
      customerSharePaise: claimedPaise - netPayablePaise,
    },
    adjustments,
    netPayablePaise,
    flaggedCount,
    notes,
  };
}
