// Coverage sheet engine (requirements §6.4, §6.9, §10.1). Every rule returns pass, fail or refer with its clause,
// the data used, and a plain bilingual line for the customer. A fail is only a recommendation for a person; missing
// documents and late intimation are never a fail (IRDAI: no claim is denied only for late intimation or paperwork).

import { formatINR, formatNumber } from '../core/money.ts';
import type {
  Bilingual, CoverageInput, CoverageOutput, HealthProductRules, MotorProductRules, RuleOutcome, RuleResult,
} from './types.ts';
import {
  ADD_ON_LABELS, addOnEffect, ageOn, addCalendarDays, calendarDaysBetween, compulsoryDeductibleFor, firstKeyword, fullMonthsBetween,
  isoDay, keywordIn, normaliseRegNo, resolveCopayPercent,
} from './product-rules.ts';

export const COVERAGE_RULES_VERSION = { health: 'COV-H@2026.11', motor: 'COV-M@2026.11' } as const;

const LATE_INTIMATION_DAYS = 7;

type Bucket = 'covered' | 'notCovered' | 'note' | null;
type Evaluated = { rule: RuleResult; bucket: Bucket; extra?: Bilingual };

const en = (paise: number) => formatINR(paise);
const hi = (paise: number) => formatINR(paise, { locale: 'hi' });
/** Counts in Hindi text use the same Devanagari digits as the Hindi rupee amounts. */
const hn = (value: number) => formatNumber(value, 'hi');
const bi = (enText: string, hiText: string): Bilingual => ({ en: enText, hi: hiText });

function makeRule(
  version: string, ruleId: string, name: string, result: RuleOutcome, clause: string, explanation: string,
  plain: Bilingual, data: Record<string, unknown>,
): RuleResult {
  return { ruleId, version, name, result, clause, explanation, plain, data };
}

// ------------------------------------------------------------------ shared: policy in force on the loss date

function policyInForce(input: CoverageInput, version: string, ruleId: string, clause: string, graceDays: number): Evaluated {
  const { policy } = input;
  const lossDay = isoDay(input.claim.incidentAt);
  const instalment = policy.premiumMode !== 'annual';
  const data = {
    policyNo: policy.policyNo, status: policy.status, periodStart: policy.periodStart, periodEnd: policy.periodEnd,
    lossDate: lossDay, premiumMode: policy.premiumMode, premiumReceived: policy.premiumReceived, graceDays,
  };
  const name = 'Policy in force on the loss date';
  const rule = (result: RuleOutcome, explanation: string, plain: Bilingual) =>
    makeRule(version, ruleId, name, result, clause, explanation, plain, data);

  if (lossDay < policy.periodStart) {
    return {
      bucket: null,
      rule: rule('fail', `Loss date ${lossDay} is before the policy start ${policy.periodStart}.`,
        bi(`The loss on ${lossDay} happened before your cover started on ${policy.periodStart}.`,
          `नुकसान ${lossDay} को हुआ, जबकि आपका कवर ${policy.periodStart} से शुरू हुआ।`)),
    };
  }

  if (lossDay > policy.periodEnd) {
    const graceEnd = addCalendarDays(policy.periodEnd, graceDays);
    if (policy.status === 'grace' && graceDays > 0 && lossDay <= graceEnd) {
      return {
        bucket: null,
        rule: rule('refer',
          `Loss date ${lossDay} falls in the renewal grace period (${graceDays} days, ends ${graceEnd}). Cover for grace days depends on renewal. Processor to confirm.`,
          bi('Your policy was in its renewal grace period on the loss date. A processor will confirm your cover once the renewal is paid.',
            'नुकसान के दिन आपकी पॉलिसी नवीनीकरण की छूट अवधि (ग्रेस पीरियड) में थी। नवीनीकरण का भुगतान होने पर प्रोसेसर आपके कवर की पुष्टि करेंगे।')),
      };
    }
    if (policy.status === 'renewed') {
      return {
        bucket: null,
        rule: rule('refer', `Loss date ${lossDay} is after this policy period (ended ${policy.periodEnd}). The policy was renewed, so the claim belongs on the renewed policy.`,
          bi('The loss happened after this policy year ended. We will move your claim to your renewed policy.',
            'नुकसान इस पॉलिसी वर्ष के खत्म होने के बाद हुआ। हम आपका क्लेम आपकी नवीनीकृत पॉलिसी पर ले जाएँगे।')),
      };
    }
    return {
      bucket: null,
      rule: rule('fail', `Loss date ${lossDay} is after the policy end ${policy.periodEnd}${graceDays > 0 ? ` and outside the ${graceDays}-day grace period` : ''}; status ${policy.status}.`,
        bi(`Your policy ended on ${policy.periodEnd}, before the loss on ${lossDay}.`,
          `आपकी पॉलिसी ${policy.periodEnd} को खत्म हो गई थी, जबकि नुकसान ${lossDay} को हुआ।`)),
    };
  }

  if (policy.status === 'cancelled') {
    return {
      bucket: null,
      rule: rule('refer', 'Policy is cancelled. Confirm the cancellation effective date against the loss date.',
        bi('Your policy shows as cancelled. A processor will check whether it was still in force on the loss date.',
          'आपकी पॉलिसी रद्द दिख रही है। प्रोसेसर जाँचेंगे कि नुकसान के दिन पॉलिसी लागू थी या नहीं।')),
    };
  }

  if (policy.status === 'grace') {
    const explanation = instalment
      ? `Instalment (${policy.premiumMode}) premium is due. Cover continues during the ${graceDays}-day grace period. Confirm the instalment before settlement.`
      : `Policy is in grace (${graceDays} days). Confirm premium receipt before settlement.`;
    return {
      bucket: null,
      rule: rule('refer', explanation,
        bi('A premium instalment is due. Your cover continues during the grace period. Please pay it so we can settle the claim.',
          'प्रीमियम की एक किस्त बाकी है। छूट अवधि में आपका कवर जारी रहता है। कृपया किस्त जमा करें ताकि हम क्लेम का भुगतान कर सकें।')),
    };
  }

  if (!policy.premiumReceived) {
    if (policy.status === 'lapsed') {
      return {
        bucket: null,
        rule: rule('fail', `Premium not received and the policy lapsed after the grace period (status ${policy.status}).`,
          bi('Your premium was not paid within the grace period, so the policy had lapsed on the loss date.',
            'आपका प्रीमियम छूट अवधि में जमा नहीं हुआ, इसलिए नुकसान के दिन पॉलिसी बंद (लैप्स) हो चुकी थी।')),
      };
    }
    return {
      bucket: null,
      rule: rule('refer', `Premium receipt for the loss date is not confirmed (status ${policy.status}).`,
        bi('We are confirming that your premium was received. A processor will check this.',
          'हम पुष्टि कर रहे हैं कि आपका प्रीमियम मिल गया था। प्रोसेसर इसकी जाँच करेंगे।')),
    };
  }

  const since = policy.status === 'active' ? '' : ` Current status is ${policy.status}, but the policy was in force on the loss date.`;
  return {
    bucket: 'covered',
    rule: rule('pass', `Loss date ${lossDay} is within ${policy.periodStart} to ${policy.periodEnd} and premium was received.${since}`,
      bi(`Your policy was in force on the loss date (${lossDay}).`, `नुकसान की तारीख (${lossDay}) को आपकी पॉलिसी लागू थी।`)),
  };
}

function otherPolicies(input: CoverageInput, version: string, ruleId: string, clause: string): Evaluated {
  const count = input.claim.otherPoliciesCovering ?? 0;
  const data = { otherPoliciesCovering: count };
  if (count > 0) {
    return {
      bucket: null,
      rule: makeRule(version, ruleId, 'Other policies covering the loss', 'refer', clause,
        `${count} other ${count === 1 ? 'policy covers' : 'policies cover'} this loss. Split the claim for contribution and tell the customer what each policy pays.`,
        bi('You have another policy that covers this loss. We will tell you what each policy pays.',
          'इस नुकसान के लिए आपकी एक और पॉलिसी है। हम बताएँगे कि कौन-सी पॉलिसी कितना देगी।'), data),
    };
  }
  return {
    bucket: null,
    rule: makeRule(version, ruleId, 'Other policies covering the loss', 'pass', clause, 'No other policy declared for this loss.',
      bi('No other policy covers this loss.', 'इस नुकसान के लिए कोई दूसरी पॉलिसी नहीं है।'), data),
  };
}

// ------------------------------------------------------------------ health

function healthRules(input: CoverageInput, rules: HealthProductRules, version: string) {
  const { policy, member, claim } = input;
  const lossDay = isoDay(claim.incidentAt);
  const diagnosis = claim.diagnosis?.trim() ?? '';
  const accident = keywordIn(claim.cause, 'accident') || keywordIn(claim.cause, 'injury');
  const coverFrom = member && member.coveredSince > policy.firstInception ? member.coveredSince : policy.firstInception;
  const daysCovered = calendarDaysBetween(coverFrom, lossDay);
  const monthsCovered = fullMonthsBetween(coverFrom, lossDay);
  const age = member ? ageOn(member.dob, lossDay) : null;
  const copayPercent = resolveCopayPercent(policy.copayPercent, rules, age);
  const availableSumInsuredPaise = Math.max(0, policy.sumInsuredPaise + policy.cumulativeBonusPaise - input.usedSumInsuredPaise);
  const out: Evaluated[] = [];
  const graceDays = policy.premiumMode === 'monthly' ? rules.graceDaysMonthly : rules.graceDaysAnnual;

  // H-01
  out.push(policyInForce(input, version, 'H-01', 'Policy wording §1.2 (Policy period) and §6.3 (Grace period)', graceDays));

  // H-02
  {
    const clause = 'Policy schedule (Insured persons)';
    const name = 'Patient is an insured member';
    if (!member) {
      out.push({ bucket: null, rule: makeRule(version, 'H-02', name, 'refer', clause, 'Patient not matched to a member on the schedule.',
        bi('We need to confirm that the patient is named on your policy.', 'हमें पुष्टि करनी है कि मरीज़ का नाम आपकी पॉलिसी में दर्ज है।'), {}) });
    } else if (member.coveredSince > lossDay) {
      out.push({ bucket: null, rule: makeRule(version, 'H-02', name, 'fail', clause,
        `${member.name} (${member.relation}) was added on ${member.coveredSince}, after the loss date ${lossDay}.`,
        bi(`${member.name} was added to the policy on ${member.coveredSince}, after the treatment date.`,
          `${member.name} को पॉलिसी में ${member.coveredSince} को जोड़ा गया, जो इलाज की तारीख के बाद है।`),
        { member: member.name, relation: member.relation, coveredSince: member.coveredSince, lossDate: lossDay }) });
    } else {
      out.push({ bucket: 'covered', rule: makeRule(version, 'H-02', name, 'pass', clause,
        `${member.name} (${member.relation}) insured since ${member.coveredSince}.`,
        bi(`${member.name} is insured under this policy.`, `${member.name} इस पॉलिसी में बीमित हैं।`),
        { member: member.name, relation: member.relation, coveredSince: member.coveredSince }) });
    }
  }

  // H-03 initial waiting
  {
    const clause = 'Policy wording §6.1 (Initial waiting period, Excl03)';
    const name = `Initial ${rules.initialWaitingDays}-day waiting period`;
    const data = { coverFrom, lossDate: lossDay, daysCovered, initialWaitingDays: rules.initialWaitingDays, cause: claim.cause };
    if (accident) {
      out.push({ bucket: null, rule: makeRule(version, 'H-03', name, 'pass', clause,
        `Cause '${claim.cause}' is an accident, so the initial waiting period does not apply.`,
        bi('Accidents are covered from the first day.', 'दुर्घटना पहले दिन से कवर होती है।'), data) });
    } else if (daysCovered < rules.initialWaitingDays) {
      out.push({ bucket: null, rule: makeRule(version, 'H-03', name, 'fail', clause,
        `Cover started ${coverFrom}; loss on day ${daysCovered}, inside the ${rules.initialWaitingDays}-day initial waiting period.`,
        bi(`Illness treatment is covered after the first ${rules.initialWaitingDays} days of cover. This treatment was on day ${daysCovered}.`,
          `बीमारी का इलाज कवर शुरू होने के पहले ${hn(rules.initialWaitingDays)} दिनों के बाद कवर होता है। यह इलाज ${hn(daysCovered)}वें दिन हुआ।`), data) });
    } else {
      out.push({ bucket: null, rule: makeRule(version, 'H-03', name, 'pass', clause,
        `Continuous cover since ${coverFrom}: ${daysCovered} days, past the ${rules.initialWaitingDays}-day initial waiting period.`,
        bi(`The first ${rules.initialWaitingDays}-day waiting period is over.`, `शुरुआती ${hn(rules.initialWaitingDays)} दिन की प्रतीक्षा अवधि पूरी हो चुकी है।`), data) });
    }
  }

  // H-04 specific-disease waiting
  {
    const clause = 'Policy wording §6.1 (Specified disease waiting period, Excl02)';
    const name = `Specified disease ${rules.specificDiseaseWaitingMonths}-month waiting period`;
    const matched = firstKeyword(diagnosis, rules.specificDiseases);
    const data = { diagnosis, matched, coverFrom, monthsCovered, waitingMonths: rules.specificDiseaseWaitingMonths };
    if (!diagnosis && !accident) {
      out.push({ bucket: null, rule: makeRule(version, 'H-04', name, 'refer', clause, 'Diagnosis not available yet. Re-run when the discharge summary or pre-authorisation arrives.',
        bi('We will check waiting periods once we have the diagnosis from the hospital.', 'अस्पताल से निदान (डायग्नोसिस) मिलने पर हम प्रतीक्षा अवधि की जाँच करेंगे।'), data) });
    } else if (!matched) {
      out.push({ bucket: null, rule: makeRule(version, 'H-04', name, 'pass', clause, `Diagnosis '${diagnosis}' is not on the specified disease list.`,
        bi('This illness has no special waiting period.', 'इस बीमारी के लिए कोई विशेष प्रतीक्षा अवधि नहीं है।'), data) });
    } else if (accident) {
      out.push({ bucket: null, rule: makeRule(version, 'H-04', name, 'pass', clause, `'${matched}' is on the list, but the cause is an accident, so the waiting period does not apply.`,
        bi('The waiting period for this condition does not apply because it was caused by an accident.', 'यह स्थिति दुर्घटना से हुई है, इसलिए इसकी प्रतीक्षा अवधि लागू नहीं होती।'), data) });
    } else if (monthsCovered < rules.specificDiseaseWaitingMonths) {
      out.push({ bucket: null, rule: makeRule(version, 'H-04', name, 'fail', clause,
        `'${matched}' needs ${rules.specificDiseaseWaitingMonths} months of continuous cover; ${monthsCovered} months since ${coverFrom}.`,
        bi(`Treatment for ${matched} is covered after ${rules.specificDiseaseWaitingMonths} months of continuous cover. You have ${monthsCovered} months.`,
          `${matched} का इलाज लगातार ${hn(rules.specificDiseaseWaitingMonths)} महीने के कवर के बाद कवर होता है। आपका कवर ${hn(monthsCovered)} महीने का है।`), data) });
    } else {
      out.push({ bucket: 'covered', rule: makeRule(version, 'H-04', name, 'pass', clause,
        `'${matched}' waiting of ${rules.specificDiseaseWaitingMonths} months completed (${monthsCovered} months).`,
        bi(`The ${rules.specificDiseaseWaitingMonths}-month waiting period for ${matched} is complete.`, `${matched} की ${hn(rules.specificDiseaseWaitingMonths)} महीने की प्रतीक्षा अवधि पूरी हो चुकी है।`), data) });
    }
  }

  // H-05 pre-existing disease and moratorium
  {
    const clause = 'Policy wording §6.1 (Pre-existing diseases, Excl01) and §6.4 (Moratorium)';
    const name = `Pre-existing disease ${rules.pedWaitingMonths}-month waiting and ${rules.moratoriumMonths}-month moratorium`;
    const known = Array.from(new Set([...(member?.preExisting ?? []), ...(member?.disclosedConditions ?? [])]));
    const relevant = diagnosis ? known.filter((c) => keywordIn(diagnosis, c) || keywordIn(c, diagnosis)) : [];
    const isDisclosed = (c: string) => (member?.disclosedConditions ?? []).some((d) => keywordIn(d, c) || keywordIn(c, d));
    const undisclosed = relevant.filter((c) => !isDisclosed(c));
    const data = { diagnosis, relevant, undisclosed, coverFrom, monthsCovered, pedWaitingMonths: rules.pedWaitingMonths, moratoriumMonths: rules.moratoriumMonths };
    if (!diagnosis && !accident) {
      out.push({ bucket: null, rule: makeRule(version, 'H-05', name, 'refer', clause, 'Diagnosis not available yet. Pre-existing disease check pending.',
        bi('We will check your health history once we have the diagnosis.', 'निदान मिलने पर हम आपकी स्वास्थ्य जानकारी की जाँच करेंगे।'), data) });
    } else if (relevant.length === 0) {
      out.push({ bucket: null, rule: makeRule(version, 'H-05', name, 'pass', clause, 'No pre-existing condition on record matches the diagnosis.',
        bi('This treatment is not linked to a pre-existing condition on record.', 'यह इलाज रिकॉर्ड में दर्ज किसी पुरानी बीमारी से जुड़ा नहीं है।'), data) });
    } else if (monthsCovered >= rules.moratoriumMonths) {
      out.push({ bucket: 'note', rule: makeRule(version, 'H-05', name, 'pass', clause,
        `Diagnosis matches pre-existing '${relevant.join(', ')}'${undisclosed.length ? ' (not declared at proposal)' : ''}, but continuous cover of ${monthsCovered} months is past the ${rules.moratoriumMonths}-month moratorium: non-disclosure cannot be contested except for proven fraud.`,
        bi(`You have been covered for more than ${Math.floor(rules.moratoriumMonths / 12)} years without a break, so we will not question this claim over past health conditions.`,
          `आप ${hn(Math.floor(rules.moratoriumMonths / 12))} साल से ज़्यादा समय से लगातार बीमित हैं, इसलिए पुरानी बीमारियों के आधार पर इस क्लेम पर सवाल नहीं उठाया जाएगा।`), data) });
    } else if (undisclosed.length > 0) {
      out.push({ bucket: null, rule: makeRule(version, 'H-05', name, 'refer', clause,
        `Diagnosis matches '${undisclosed.join(', ')}' recorded as pre-existing but not declared at proposal; ${monthsCovered} months of cover (moratorium at ${rules.moratoriumMonths}). Medical-officer referral, then committee review if needed. Never an automated rejection.`,
        bi('Our doctor will review your medical history for this claim. This does not mean the claim is rejected.',
          'हमारे डॉक्टर इस क्लेम के लिए आपकी मेडिकल हिस्ट्री देखेंगे। इसका मतलब यह नहीं है कि क्लेम अस्वीकार हुआ है।'), data) });
    } else if (monthsCovered < rules.pedWaitingMonths) {
      out.push({ bucket: null, rule: makeRule(version, 'H-05', name, 'fail', clause,
        `Declared pre-existing '${relevant.join(', ')}': ${monthsCovered} months of continuous cover, inside the ${rules.pedWaitingMonths}-month waiting period.`,
        bi(`Treatment for ${relevant.join(', ')}, which you declared when buying the policy, is covered after ${rules.pedWaitingMonths} months of continuous cover. You have ${monthsCovered} months.`,
          `${relevant.join(', ')}, जिसकी जानकारी आपने पॉलिसी लेते समय दी थी, का इलाज लगातार ${hn(rules.pedWaitingMonths)} महीने के कवर के बाद कवर होता है। आपका कवर ${hn(monthsCovered)} महीने का है।`), data) });
    } else {
      out.push({ bucket: 'covered', rule: makeRule(version, 'H-05', name, 'pass', clause,
        `Declared pre-existing '${relevant.join(', ')}': waiting of ${rules.pedWaitingMonths} months completed (${monthsCovered} months).`,
        bi(`The waiting period for your declared condition (${relevant.join(', ')}) is complete.`,
          `आपकी बताई गई बीमारी (${relevant.join(', ')}) की प्रतीक्षा अवधि पूरी हो चुकी है।`), data) });
    }
  }

  // H-06 permanent exclusions
  {
    const clause = 'Policy wording §6.2 (Permanent exclusions)';
    const name = 'Treatment is not excluded';
    const hit = firstKeyword(`${diagnosis} ${claim.cause}`, rules.exclusions);
    const data = { diagnosis, cause: claim.cause, matched: hit };
    if (hit) {
      out.push({ bucket: null, rule: makeRule(version, 'H-06', name, 'fail', clause,
        `Diagnosis or cause matches the permanent exclusion '${hit}'. Recommendation only. A person decides.`,
        bi(`Treatment related to "${hit}" is not covered by your policy. A claims officer will review this before any decision.`,
          `"${hit}" से जुड़ा इलाज आपकी पॉलिसी में कवर नहीं है। कोई भी फ़ैसला लेने से पहले क्लेम अधिकारी इसकी समीक्षा करेंगे।`), data) });
    } else {
      out.push({ bucket: 'covered', rule: makeRule(version, 'H-06', name, 'pass', clause, `No exclusion matches '${diagnosis || claim.cause}'.`,
        diagnosis
          ? bi(`Hospital treatment for ${diagnosis} is covered.`, `${diagnosis} के लिए अस्पताल में इलाज कवर है।`)
          : bi('This treatment is not on the list of exclusions.', 'यह इलाज बाहर रखे गए इलाजों (एक्सक्लूज़न) की सूची में नहीं है।'), data) });
    }
  }

  // H-07 room-rent limits (information)
  {
    const clause = 'Policy wording §4.2 (Room rent and ICU limits)';
    const name = 'Room rent and ICU limits';
    const roomPaise = Math.round((policy.sumInsuredPaise * rules.roomRentPercentPerDay) / 100);
    const icuPaise = Math.round((policy.sumInsuredPaise * rules.icuPercentPerDay) / 100);
    const waiver = policy.addOns.includes('room_rent_waiver');
    const data = { sumInsuredPaise: policy.sumInsuredPaise, roomPerDayPaise: roomPaise, icuPerDayPaise: icuPaise, roomRentWaiver: waiver };
    out.push(waiver
      ? { bucket: 'covered', rule: makeRule(version, 'H-07', name, 'pass', clause, 'Room Rent Waiver add-on: no daily room or ICU limit.',
        bi('Your Room Rent Waiver add-on means any room category is covered without a daily limit.',
          'आपके रूम रेंट वेवर ऐड-ऑन की वजह से किसी भी श्रेणी का कमरा बिना दैनिक सीमा के कवर है।'), data) }
      : { bucket: 'note', rule: makeRule(version, 'H-07', name, 'pass', clause,
        `Eligible room ${en(roomPaise)}/day (${rules.roomRentPercentPerDay}% of SI), ICU ${en(icuPaise)}/day (${rules.icuPercentPerDay}% of SI).`,
        bi(`Your room is covered up to ${en(roomPaise)} a day and ICU up to ${en(icuPaise)} a day. A costlier room reduces related charges, such as doctor fees, in the same proportion.`,
          `आपका कमरा ${hi(roomPaise)} प्रतिदिन तक और आईसीयू ${hi(icuPaise)} प्रतिदिन तक कवर है। इससे महँगा कमरा लेने पर डॉक्टर की फ़ीस जैसे जुड़े खर्च भी उसी अनुपात में कम मिलते हैं।`), data) });
  }

  // H-08 sub-limits (information)
  {
    const clause = 'Policy wording §4.5 (Sub-limits)';
    const name = 'Sub-limit for this treatment';
    const hit = firstKeyword(diagnosis, Object.keys(rules.subLimits));
    if (hit) {
      const cap = rules.subLimits[hit];
      out.push({ bucket: 'notCovered', rule: makeRule(version, 'H-08', name, 'pass', clause, `Sub-limit '${hit}' applies: ${en(cap)}.`,
        bi(`Treatment for ${hit} is paid up to ${en(cap)}. Anything above that is yours to pay.`, `${hit} का इलाज ${hi(cap)} तक दिया जाता है। उससे ऊपर का खर्च आपको देना होगा।`),
        { diagnosis, matched: hit, capPaise: cap, claimedPaise: claim.claimedPaise }) });
    } else {
      out.push({ bucket: null, rule: makeRule(version, 'H-08', name, 'pass', clause, 'No sub-limit applies to this diagnosis.',
        bi('No special limit applies to this treatment.', 'इस इलाज पर कोई विशेष सीमा लागू नहीं है।'), { diagnosis }) });
    }
  }

  // H-09 co-payment (information)
  {
    const clause = 'Policy wording §5.1 (Co-payment)';
    const name = 'Co-payment';
    const senior = age !== null && age >= rules.seniorCopayAge && copayPercent === rules.seniorCopayPercent && rules.seniorCopayPercent > 0;
    const data = { ageAtLoss: age, policyCopayPercent: policy.copayPercent, seniorCopayPercent: rules.seniorCopayPercent, seniorCopayAge: rules.seniorCopayAge, copayPercent };
    if (copayPercent > 0) {
      out.push({ bucket: 'notCovered', rule: makeRule(version, 'H-09', name, 'pass', clause,
        `Co-pay ${copayPercent}% applies${senior ? ` (member aged ${age}, senior co-pay from ${rules.seniorCopayAge})` : ' (policy co-pay)'}.`,
        senior
          ? bi(`You pay ${copayPercent}% of the approved amount (co-payment) because the patient is ${rules.seniorCopayAge} or older.`,
            `मरीज़ की उम्र ${hn(rules.seniorCopayAge)} साल या उससे ज़्यादा है, इसलिए स्वीकृत राशि का ${hn(copayPercent)}% (को-पेमेंट) आप देंगे।`)
          : bi(`Your policy has a ${copayPercent}% co-payment: you pay ${copayPercent}% of the approved amount.`,
            `आपकी पॉलिसी में ${hn(copayPercent)}% को-पेमेंट है: स्वीकृत राशि का ${hn(copayPercent)}% आप देंगे।`), data) });
    } else {
      out.push({ bucket: null, rule: makeRule(version, 'H-09', name, 'pass', clause, 'No co-payment applies.',
        bi('No co-payment applies.', 'कोई को-पेमेंट लागू नहीं है।'), data) });
    }
  }

  // H-10 remaining sum insured
  {
    const clause = 'Policy schedule (Sum insured and cumulative bonus)';
    const name = 'Remaining sum insured';
    const data = { sumInsuredPaise: policy.sumInsuredPaise, cumulativeBonusPaise: policy.cumulativeBonusPaise, usedSumInsuredPaise: input.usedSumInsuredPaise, availableSumInsuredPaise, claimedPaise: claim.claimedPaise };
    if (claim.claimedPaise > availableSumInsuredPaise) {
      out.push({ bucket: null, rule: makeRule(version, 'H-10', name, 'refer', clause,
        `Claimed ${en(claim.claimedPaise)} exceeds available ${en(availableSumInsuredPaise)} (SI ${en(policy.sumInsuredPaise)} + bonus ${en(policy.cumulativeBonusPaise)} − used ${en(input.usedSumInsuredPaise)}).`,
        bi(`Your remaining cover this year is ${en(availableSumInsuredPaise)}, less than the ${en(claim.claimedPaise)} claimed. The amount above ${en(availableSumInsuredPaise)} is not covered by this policy.`,
          `इस साल आपका बचा हुआ कवर ${hi(availableSumInsuredPaise)} है, जो क्लेम की गई राशि ${hi(claim.claimedPaise)} से कम है। ${hi(availableSumInsuredPaise)} से ऊपर की राशि इस पॉलिसी में कवर नहीं है।`), data) });
    } else {
      out.push({ bucket: 'covered', rule: makeRule(version, 'H-10', name, 'pass', clause,
        `Available ${en(availableSumInsuredPaise)} covers the claimed ${en(claim.claimedPaise)}.`,
        bi(`Cover left this year: ${en(availableSumInsuredPaise)}, including your bonus.`, `इस साल बचा हुआ कवर: ${hi(availableSumInsuredPaise)}, आपके बोनस सहित।`), data) });
    }
  }

  // H-11 other policies
  out.push(otherPolicies(input, version, 'H-11', 'Policy wording §8.4 (Multiple policies and contribution)'));

  // Expected out-of-pocket: deductible, then co-pay on the rest, then anything above the cover left.
  const afterDeductible = Math.max(0, claim.claimedPaise - policy.deductiblePaise);
  const copayShare = Math.round((afterDeductible * copayPercent) / 100);
  const net = Math.min(availableSumInsuredPaise, afterDeductible - copayShare);
  const expectedOutOfPocketPaise = claim.claimedPaise - net;

  const fixedNotCovered: Bilingual[] = [
    bi('Items such as toiletries, admission kits and attendant charges are not paid.', 'निजी उपयोग का सामान, भर्ती किट और अटेंडेंट शुल्क जैसी चीज़ों का भुगतान नहीं होता।'),
  ];
  if (!policy.addOns.includes('consumables')) {
    fixedNotCovered.push(bi('Consumables such as gloves, syringes and PPE kits are not paid without the Consumables add-on.',
      'कंज़्यूमेबल्स ऐड-ऑन के बिना दस्ताने, सिरिंज और पीपीई किट जैसी चीज़ों का भुगतान नहीं होता।'));
  }
  if (policy.deductiblePaise > 0) {
    fixedNotCovered.push(bi(`The first ${en(policy.deductiblePaise)} of the claim (deductible) is yours.`, `क्लेम के पहले ${hi(policy.deductiblePaise)} (डिडक्टिबल) आप देंगे।`));
  }

  return { results: out, availableSumInsuredPaise, expectedOutOfPocketPaise, fixedNotCovered };
}

// ------------------------------------------------------------------ motor

function motorRules(input: CoverageInput, rules: MotorProductRules, version: string) {
  const { policy, claim } = input;
  const vehicle = policy.vehicle;
  const out: Evaluated[] = [];
  const idv = vehicle?.idvPaise ?? policy.sumInsuredPaise;
  const availableSumInsuredPaise = Math.max(0, idv - input.usedSumInsuredPaise);
  const theft = input.claimType === 'theft' || keywordIn(claim.cause, 'theft');
  const thirdParty = input.claimType === 'third_party';

  // M-01
  out.push(policyInForce(input, version, 'M-01', 'Motor policy schedule (Period of insurance)', rules.graceDays));

  // M-02 vehicle matches
  {
    const clause = 'Motor policy schedule (Insured vehicle)';
    const name = 'Vehicle is the insured vehicle';
    const insured = normaliseRegNo(vehicle?.regNo);
    const stated = normaliseRegNo(claim.vehicleRegNo);
    const data = { insuredRegNo: vehicle?.regNo ?? null, claimRegNo: claim.vehicleRegNo ?? null };
    if (!insured) {
      out.push({ bucket: null, rule: makeRule(version, 'M-02', name, 'refer', clause, 'No vehicle on the policy record.',
        bi('We need to confirm the vehicle details on your policy.', 'हमें आपकी पॉलिसी में गाड़ी की जानकारी की पुष्टि करनी है।'), data) });
    } else if (!stated) {
      out.push({ bucket: null, rule: makeRule(version, 'M-02', name, 'refer', clause, 'Registration number not yet captured on the claim. Confirm from photos or RC.',
        bi('We will confirm your vehicle number from the photos or registration certificate.', 'हम फ़ोटो या रजिस्ट्रेशन सर्टिफ़िकेट से आपकी गाड़ी का नंबर पक्का करेंगे।'), data) });
    } else if (insured !== stated) {
      out.push({ bucket: null, rule: makeRule(version, 'M-02', name, 'fail', clause,
        `Claim vehicle ${claim.vehicleRegNo} does not match insured vehicle ${vehicle?.regNo}. Recommendation only. Check for a typing error.`,
        bi(`The vehicle number on the claim (${claim.vehicleRegNo}) is different from the insured vehicle (${vehicle?.regNo}). A claims officer will check this.`,
          `क्लेम में गाड़ी का नंबर (${claim.vehicleRegNo}) बीमित गाड़ी (${vehicle?.regNo}) से अलग है। क्लेम अधिकारी इसकी जाँच करेंगे।`), data) });
    } else {
      out.push({ bucket: 'covered', rule: makeRule(version, 'M-02', name, 'pass', clause, `Registration ${vehicle?.regNo} matches.`,
        bi(`${vehicle?.regNo} is the insured vehicle.`, `${vehicle?.regNo} बीमित गाड़ी है।`), data) });
    }
  }

  // M-03 licence
  {
    const clause = 'Motor policy, Driver clause';
    const name = 'Driver held a valid licence';
    const applicable = thirdParty || ['accident', 'collision', 'injury'].some((k) => keywordIn(claim.cause, k));
    const data = { cause: claim.cause, driverLicenceValid: claim.driverLicenceValid ?? null, applicable };
    if (!applicable) {
      out.push({ bucket: null, rule: makeRule(version, 'M-03', name, 'pass', clause, `Not applicable: cause '${claim.cause}' does not involve driving.`,
        bi('A driving licence check is not needed for this kind of loss.', 'इस तरह के नुकसान के लिए ड्राइविंग लाइसेंस की जाँच ज़रूरी नहीं है।'), data) });
    } else if (claim.driverLicenceValid === undefined) {
      out.push({ bucket: null, rule: makeRule(version, 'M-03', name, 'refer', clause, 'Awaiting registry: licence check not returned yet.',
        bi('We are checking the driving licence with the transport registry.', 'हम परिवहन रजिस्ट्री से ड्राइविंग लाइसेंस की जाँच कर रहे हैं।'), data) });
    } else if (!claim.driverLicenceValid) {
      out.push({ bucket: null, rule: makeRule(version, 'M-03', name, 'refer', clause,
        'Licence registry reports the licence as not valid for this vehicle class on the loss date. Processor to verify. A licence issue is a referral, not an automatic rejection.',
        bi('We need to check the driver\'s licence details with you. A claims officer will contact you.',
          'हमें आपसे ड्राइवर के लाइसेंस की जानकारी की पुष्टि करनी है। क्लेम अधिकारी आपसे संपर्क करेंगे।'), data) });
    } else {
      out.push({ bucket: null, rule: makeRule(version, 'M-03', name, 'pass', clause, 'Licence registry confirms a valid licence for this vehicle class.',
        bi('The driver held a valid licence.', 'ड्राइवर के पास वैध लाइसेंस था।'), data) });
    }
  }

  // M-04 permitted use
  {
    const clause = 'Motor policy, Limitations as to use';
    const name = 'Vehicle used as permitted';
    const data = { policyUse: vehicle?.use ?? null, useAtLoss: claim.vehicleUseAtLoss ?? null };
    if (claim.vehicleUseAtLoss === 'commercial' && vehicle?.use === 'private') {
      out.push({ bucket: null, rule: makeRule(version, 'M-04', name, 'refer', clause, 'Vehicle insured for private use was reported in commercial use (hire or reward) at the time of loss.',
        bi('Your policy covers private use. We need to understand how the vehicle was being used at the time.', 'आपकी पॉलिसी निजी उपयोग के लिए है। हमें समझना है कि उस समय गाड़ी किस काम में थी।'), data) });
    } else {
      out.push({ bucket: null, rule: makeRule(version, 'M-04', name, 'pass', clause,
        claim.vehicleUseAtLoss ? `Use at loss '${claim.vehicleUseAtLoss}' is permitted.` : 'Use at loss not stated. Taken as declared.',
        bi('The vehicle was used as your policy allows.', 'गाड़ी का उपयोग पॉलिसी के अनुसार था।'), data) });
    }
  }

  // M-05 covered peril vs exclusions
  {
    const clause = 'Motor policy Section I (Loss or damage) and General exceptions';
    const name = 'Covered cause of loss';
    const excluded = firstKeyword(claim.cause, rules.exclusions);
    const covered = firstKeyword(claim.cause, rules.coveredPerils) ?? (theft ? 'theft' : null);
    const data = { cause: claim.cause, excluded, covered };
    const causeText = claim.cause.replace(/_/g, ' ');
    if (excluded) {
      out.push({ bucket: null, rule: makeRule(version, 'M-05', name, 'fail', clause, `Cause '${claim.cause}' matches the exclusion '${excluded}'. Recommendation only. A person decides.`,
        bi(`Loss caused by ${excluded.replace(/_/g, ' ')} is not covered by your policy. A claims officer will review this before any decision.`,
          `${excluded.replace(/_/g, ' ')} से हुआ नुकसान आपकी पॉलिसी में कवर नहीं है। कोई भी फ़ैसला लेने से पहले क्लेम अधिकारी इसकी समीक्षा करेंगे।`), data) });
    } else if (thirdParty || covered) {
      out.push({ bucket: 'covered', rule: makeRule(version, 'M-05', name, 'pass', clause, `Cause '${claim.cause}' is a covered peril${thirdParty ? ' (third-party liability)' : ''}.`,
        bi(`Damage from ${causeText} is covered.`, `${causeText} से हुआ नुकसान कवर है।`), data) });
    } else {
      out.push({ bucket: null, rule: makeRule(version, 'M-05', name, 'refer', clause, `Cause '${claim.cause}' is not on the peril list. Processor to classify.`,
        bi('A claims officer will confirm which part of your policy covers this loss.', 'क्लेम अधिकारी पुष्टि करेंगे कि यह नुकसान पॉलिसी के किस हिस्से में कवर है।'), data) });
    }
  }

  // M-06 add-ons
  {
    const clause = 'Motor policy schedule (Add-on covers)';
    const name = 'Add-on covers';
    const known = policy.addOns.filter((a) => ADD_ON_LABELS[a]);
    const data = { addOns: policy.addOns };
    const zeroDep = policy.addOns.includes('zero_depreciation');
    const plain = known.length
      ? bi(`Your add-ons: ${known.map((a) => `${ADD_ON_LABELS[a].label.en} (${(addOnEffect(a, 'motor') ?? ADD_ON_LABELS[a].effect).en.replace(/\.$/, '')})`).join('; ')}.`,
        `आपके ऐड-ऑन: ${known.map((a) => `${ADD_ON_LABELS[a].label.hi} (${(addOnEffect(a, 'motor') ?? ADD_ON_LABELS[a].effect).hi.replace(/।$/, '')})`).join('; ')}।`)
      : bi('Your policy has no add-on covers.', 'आपकी पॉलिसी में कोई ऐड-ऑन कवर नहीं है।');
    out.push({
      bucket: known.length ? 'covered' : null,
      rule: makeRule(version, 'M-06', name, 'pass', clause, `Add-ons on the policy: ${policy.addOns.join(', ') || 'none'}.`, plain, data),
      extra: zeroDep ? undefined : bi('Replaced parts are paid after depreciation: rubber, plastic, tyres and batteries 50%, fibreglass 30%, metal by vehicle age, glass nil.',
        'बदले गए पुर्ज़ों का भुगतान मूल्यह्रास काटकर होता है: रबर, प्लास्टिक, टायर और बैटरी पर 50%, फ़ाइबरग्लास पर 30%, धातु पर गाड़ी की उम्र के हिसाब से, काँच पर शून्य।'),
    });
  }

  // M-07 deductibles
  const compulsory = thirdParty ? 0 : compulsoryDeductibleFor(rules, vehicle?.cc ?? 0);
  const voluntary = thirdParty ? 0 : policy.deductiblePaise;
  {
    const clause = 'Motor policy, Compulsory and voluntary deductible';
    const name = 'Deductibles';
    const data = { cc: vehicle?.cc ?? null, compulsoryPaise: compulsory, voluntaryPaise: voluntary };
    if (thirdParty) {
      out.push({ bucket: null, rule: makeRule(version, 'M-07', name, 'pass', clause, 'Deductibles do not apply to third-party liability.',
        bi('No deductible applies to a third-party claim.', 'थर्ड-पार्टी क्लेम पर कोई कटौती लागू नहीं होती।'), data) });
    } else {
      const total = compulsory + voluntary;
      out.push({ bucket: 'notCovered', rule: makeRule(version, 'M-07', name, 'pass', clause,
        `Compulsory deductible ${en(compulsory)} (${vehicle?.cc ?? '?'}cc)${voluntary ? ` plus voluntary ${en(voluntary)}` : ''}.`,
        voluntary
          ? bi(`You pay the first ${en(total)} of the claim: compulsory deductible ${en(compulsory)} plus your chosen voluntary deductible ${en(voluntary)}.`,
            `क्लेम के पहले ${hi(total)} आप देंगे: अनिवार्य कटौती ${hi(compulsory)} और आपकी चुनी हुई स्वैच्छिक कटौती ${hi(voluntary)}।`)
          : bi(`You pay the first ${en(compulsory)} of the claim (compulsory deductible).`, `क्लेम के पहले ${hi(compulsory)} (अनिवार्य कटौती) आप देंगे।`), data) });
    }
  }

  // M-08 financier
  {
    const clause = 'Motor policy, Hire-purchase / hypothecation endorsement';
    const name = 'Financier interest';
    const financier = policy.financier?.trim() || null;
    out.push(financier
      ? { bucket: 'note', rule: makeRule(version, 'M-08', name, 'pass', clause, `Hypothecated to ${financier}. Total-loss and theft settlements follow the financier's entitlement.`,
        bi(`Your vehicle is financed by ${financier}. If the vehicle is a total loss or stolen, the payment goes to ${financier} first.`,
          `आपकी गाड़ी ${financier} से फ़ाइनेंस है। गाड़ी पूरी तरह खराब होने या चोरी होने पर भुगतान पहले ${financier} को जाएगा।`), { financier }) }
      : { bucket: null, rule: makeRule(version, 'M-08', name, 'pass', clause, 'No financier recorded on the policy.',
        bi('No financier is recorded on your policy.', 'आपकी पॉलिसी में कोई फ़ाइनेंसर दर्ज नहीं है।'), { financier: null }) });
  }

  // M-09 late intimation: refer with a note, never fail
  {
    const clause = 'Motor policy, Condition 1 (Notice of loss)';
    const name = 'Timely intimation';
    const days = calendarDaysBetween(claim.incidentAt, claim.reportedAt);
    const data = { incidentAt: claim.incidentAt, reportedAt: claim.reportedAt, daysToReport: days, limitDays: LATE_INTIMATION_DAYS };
    if (days > LATE_INTIMATION_DAYS) {
      out.push({ bucket: null, rule: makeRule(version, 'M-09', name, 'refer', clause,
        `Reported ${days} days after the loss (more than ${LATE_INTIMATION_DAYS}). Record the reason, because late intimation is not a reason to reject.`,
        bi(`You told us ${days} days after the loss. That is fine. We may ask why, but a late report alone is never a reason to reject a claim.`,
          `आपने नुकसान के ${hn(days)} दिन बाद सूचना दी। कोई बात नहीं। हम देर का कारण पूछ सकते हैं, पर सिर्फ़ देर से सूचना देने पर कोई क्लेम अस्वीकार नहीं होता।`), data) });
    } else {
      out.push({ bucket: null, rule: makeRule(version, 'M-09', name, 'pass', clause, `Reported ${days} day(s) after the loss.`,
        bi('You told us about the loss in good time.', 'आपने नुकसान की सूचना समय पर दी।'), data) });
    }
  }

  // M-10 theft needs FIR
  {
    const clause = 'Motor policy, Condition 1 (Theft: police report)';
    const name = 'Police report for theft';
    out.push(theft
      ? { bucket: null, rule: makeRule(version, 'M-10', name, 'refer', clause, 'Theft claim: FIR, then the police non-traceable report, keys and RC are needed before settlement.',
        bi('For a theft claim we need a copy of the police FIR, and later the police "not traced" report. We will guide you through each step.',
          'चोरी के क्लेम के लिए हमें पुलिस एफ़आईआर की कॉपी चाहिए, और बाद में पुलिस की "गाड़ी नहीं मिली" रिपोर्ट। हम हर कदम पर आपकी मदद करेंगे।'), { theft }) }
      : { bucket: null, rule: makeRule(version, 'M-10', name, 'pass', clause, 'Not a theft claim.',
        bi('A police report is not needed for this claim.', 'इस क्लेम के लिए पुलिस रिपोर्ट ज़रूरी नहीं है।'), { theft }) });
  }

  // M-11 insured declared value
  {
    const clause = 'Motor policy schedule (Insured declared value)';
    const name = 'Within insured declared value';
    const data = { idvPaise: idv, usedPaise: input.usedSumInsuredPaise, availablePaise: availableSumInsuredPaise, claimedPaise: claim.claimedPaise };
    if (!thirdParty && claim.claimedPaise > availableSumInsuredPaise) {
      out.push({ bucket: null, rule: makeRule(version, 'M-11', name, 'refer', clause, `Claimed ${en(claim.claimedPaise)} exceeds the available IDV ${en(availableSumInsuredPaise)}.`,
        bi(`The amount claimed is more than your vehicle's insured value of ${en(availableSumInsuredPaise)}. We pay up to the insured value.`,
          `क्लेम की गई राशि आपकी गाड़ी के बीमित मूल्य ${hi(availableSumInsuredPaise)} से ज़्यादा है। हम बीमित मूल्य तक भुगतान करते हैं।`), data) });
    } else {
      out.push({ bucket: thirdParty ? null : 'covered', rule: makeRule(version, 'M-11', name, 'pass', clause, `IDV ${en(idv)}; claimed ${en(claim.claimedPaise)}.`,
        bi(`Your vehicle's insured value (IDV) is ${en(idv)}.`, `आपकी गाड़ी का बीमित घोषित मूल्य (आईडीवी) ${hi(idv)} है।`), data) });
    }
  }

  // M-12 other policies
  out.push(otherPolicies(input, version, 'M-12', 'Motor policy, Condition (Other insurance and contribution)'));

  const afterDeductible = Math.max(0, claim.claimedPaise - compulsory - voluntary);
  const net = Math.min(availableSumInsuredPaise, afterDeductible);
  const expectedOutOfPocketPaise = claim.claimedPaise - net;

  const fixedNotCovered: Bilingual[] = [];
  if (!policy.addOns.includes('consumables')) {
    fixedNotCovered.push(bi('Consumables such as nuts, bolts, oils and coolant are not paid without the Consumables add-on.',
      'कंज़्यूमेबल्स ऐड-ऑन के बिना नट-बोल्ट, तेल और कूलेंट जैसी चीज़ों का भुगतान नहीं होता।'));
  }
  return { results: out, availableSumInsuredPaise, expectedOutOfPocketPaise, fixedNotCovered };
}

// ------------------------------------------------------------------ entry point

export function evaluateCoverage(input: CoverageInput): CoverageOutput {
  const rules = input.policy.rules;
  const version = input.line === 'health' ? COVERAGE_RULES_VERSION.health : COVERAGE_RULES_VERSION.motor;
  if (input.line === 'health' && rules.kind !== 'health') throw new Error('Health claim evaluated with non-health product rules');
  if (input.line === 'motor' && rules.kind !== 'motor') throw new Error('Motor claim evaluated with non-motor product rules');

  const evaluated = rules.kind === 'health' ? healthRules(input, rules, version) : motorRules(input, rules, version);
  const results = evaluated.results.map((e) => e.rule);
  const overall: RuleOutcome = results.some((r) => r.result === 'fail') ? 'fail' : results.some((r) => r.result === 'refer') ? 'refer' : 'pass';

  const covered: Bilingual[] = [];
  const notCovered: Bilingual[] = [];
  const notes: Bilingual[] = [];
  for (const e of evaluated.results) {
    if (e.rule.result === 'fail') notCovered.push(e.rule.plain);
    else if (e.rule.result === 'refer') notes.push(e.rule.plain);
    else if (e.bucket === 'covered') covered.push(e.rule.plain);
    else if (e.bucket === 'notCovered') notCovered.push(e.rule.plain);
    else if (e.bucket === 'note') notes.push(e.rule.plain);
    if (e.extra) notCovered.push(e.extra);
  }
  notCovered.push(...evaluated.fixedNotCovered);
  notes.push(bi('The amount you may pay is an estimate before the bill or estimate is checked line by line.',
    'आपको कितना देना पड़ सकता है, यह बिल या एस्टिमेट की हर लाइन जाँचने से पहले का अनुमान है।'));
  if (overall === 'fail') {
    notes.push(bi('Nothing has been decided yet. A claims officer reviews every item marked not covered before any decision.',
      'अभी कोई फ़ैसला नहीं हुआ है। कोई भी फ़ैसला लेने से पहले क्लेम अधिकारी "कवर नहीं" वाले हर बिंदु की समीक्षा करते हैं।'));
  }

  return {
    rulesVersion: version,
    results,
    overall,
    availableSumInsuredPaise: evaluated.availableSumInsuredPaise,
    summary: { covered, notCovered, expectedOutOfPocketPaise: evaluated.expectedOutOfPocketPaise, notes },
  };
}
