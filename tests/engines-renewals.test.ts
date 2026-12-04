// Renewal and retention engines (requirements §7, §8, §12.1). Run: node --test tests/engines-renewals.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  scorePropensity, propensityBand, PROPENSITY_MODEL_REF, PROPENSITY_FALLBACK_REF,
  segmentCustomer,
  nextBestAction,
  buildQuote, nextNcbPercent, idvDepreciationPercent, healthAgeBand, thirdPartyTariffPaise,
  SIGNAL_CATALOGUE, SIGNAL_CODES, classifyRetention, makeSignal,
  REMINDER_OFFSETS, dueReminders, canContact, followUpForTrigger, graceOffsets,
} from '../src/server/engines/renewal-index.ts';
import type {
  PropensityInput, SegmentInput, NbaInput, QuoteInput, QuoteOutput, C2RInput, CanContactInput,
} from '../src/server/engines/renewal-index.ts';

const DEVANAGARI = /[ऀ-ॿ]/;

// ------------------------------------------------------------------ propensity

const typical: PropensityInput = {
  tenureYears: 3, pastRenewals: 2, premiumPaise: 2_000_000, premiumChangePercent: 8, paymentFailures12m: 0, lateRenewals: 0,
  claimsInTerm: 0, claimExperience: 'none', serviceContacts30d: 0, openComplaints: 0, complaints12m: 0, reminderResponseRate: 0.6,
  digitalActive: true, hasAgent: false, otherPolicies: 0, hasMandate: false, productHasHistory: true,
};

const risky: PropensityInput = {
  ...typical, tenureYears: 1, pastRenewals: 0, premiumChangePercent: 28, paymentFailures12m: 2, lateRenewals: 1,
  claimsInTerm: 1, claimExperience: 'rejected', serviceContacts30d: 4, openComplaints: 1, complaints12m: 1,
  reminderResponseRate: 0.1, digitalActive: false,
};

test('propensity: bands follow the thresholds', () => {
  assert.equal(propensityBand(0.75), 'likely');
  assert.equal(propensityBand(0.7499), 'uncertain');
  assert.equal(propensityBand(0.55), 'uncertain');
  assert.equal(propensityBand(0.35), 'at_risk');
  assert.equal(propensityBand(0.3499), 'very_high_risk');
});

test('propensity: typical customer is likely, with three positive bilingual reasons from the model', () => {
  const out = scorePropensity(typical);
  assert.equal(out.modelRef, PROPENSITY_MODEL_REF);
  assert.equal(out.band, 'likely');
  assert.ok(out.propensity >= 0.75 && out.propensity <= 1);
  assert.equal(out.topReasons.length, 3);
  for (const r of out.topReasons) {
    assert.ok(r.en.length > 0);
    assert.match(r.hi, DEVANAGARI);
  }
  assert.deepEqual(scorePropensity(typical), out, 'deterministic');
});

test('propensity: premium shock shows up as a plain bilingual reason', () => {
  const out = scorePropensity({ ...typical, premiumChangePercent: 28 });
  assert.ok(out.propensity < scorePropensity(typical).propensity, 'a bigger increase lowers the score');
  assert.notEqual(out.band, 'likely');
  assert.deepEqual(out.topReasons[0], { en: 'Premium rises 28% this year', hi: 'प्रीमियम इस साल 28% बढ़ रहा है' });
});

test('propensity: risky customer is very high risk and the reasons are the negative drivers', () => {
  const out = scorePropensity(risky);
  assert.equal(out.band, 'very_high_risk');
  assert.equal(out.topReasons.length, 3);
  assert.deepEqual(out.topReasons[0], { en: 'A claim was rejected this term', hi: 'इस अवधि में एक क्लेम अस्वीकार हुआ' });
  assert.ok(out.topReasons.some((r) => r.en === 'Premium rises 28% this year'));
});

test('propensity: products without history use the rule-based fallback', () => {
  const ok = scorePropensity({ ...typical, productHasHistory: false });
  assert.equal(ok.modelRef, PROPENSITY_FALLBACK_REF);
  assert.ok(ok.propensity > 0 && ok.propensity < 1);
  assert.equal(ok.topReasons.length, 3);
  const bad = scorePropensity({ ...risky, productHasHistory: false });
  assert.equal(bad.modelRef, PROPENSITY_FALLBACK_REF);
  assert.equal(bad.band, 'very_high_risk');
});

// ------------------------------------------------------------------ segmentation

const seg: SegmentInput = {
  premiumPaise: 6_000_000, policiesHeld: 1, band: 'likely', firstRenewal: false, senior: false, claimThisYear: false,
  openComplaint: false, lapsed: false, group: false, highValueThresholdPaise: 5_000_000,
};

test('segment: value × risk matrix cells and treatments', () => {
  const hvlr = segmentCustomer(seg);
  assert.equal(hvlr.cell, 'high_value_low_risk');
  assert.match(hvlr.treatment, /auto-renew invitation/);
  const hvhr = segmentCustomer({ ...seg, band: 'very_high_risk' });
  assert.equal(hvhr.cell, 'high_value_high_risk');
  assert.match(hvhr.treatment, /Retention specialist call/);
  assert.equal(segmentCustomer({ ...seg, premiumPaise: 1_500_000 }).cell, 'low_value_low_risk');
  assert.equal(segmentCustomer({ ...seg, premiumPaise: 1_500_000, band: 'at_risk' }).cell, 'low_value_high_risk');
  assert.equal(segmentCustomer({ ...seg, premiumPaise: 1_500_000, policiesHeld: 3 }).valueTier, 'high', 'policies held count as value');
  assert.equal(segmentCustomer({ ...seg, band: 'uncertain' }).riskTier, 'low');
});

test('segment: overlays are listed and change the treatment', () => {
  const out = segmentCustomer({ ...seg, senior: true, claimThisYear: true, openComplaint: true });
  assert.deepEqual(out.overlays, ['senior', 'claim_this_year', 'open_complaint']);
  assert.match(out.treatment, /pause sales messages/);
  assert.deepEqual(segmentCustomer({ ...seg, firstRenewal: true, lapsed: true, group: true }).overlays, ['first_renewal', 'lapsed', 'group']);
});

// ------------------------------------------------------------------ next-best-action

const nba: NbaInput = {
  band: 'likely', valueTier: 'low', hasMandate: true, reliablePayer: true, premiumIncreasePercent: 5, activeAgent: false,
  poorClaimExperience: false, openClaim: false, openComplaint: false, recentRejection: false, remindersUnopened: 0,
  offerBudgetRemainingPaise: 1_000_000, contactsThisWeek: 0, weeklyContactCap: 3,
};

test('nba: likely renewers get the standard reminder, reliable payers without a mandate get the auto-renew invite', () => {
  assert.equal(nextBestAction(nba).action, 'standard_reminder');
  const invite = nextBestAction({ ...nba, hasMandate: false });
  assert.equal(invite.action, 'auto_renew_invite');
  assert.match(invite.reason, /auto-pay mandate/);
  assert.equal(nextBestAction({ ...nba, remindersUnopened: 3 }).action, 'change_channel');
});

test('nba: service recovery comes first for an open claim, open complaint or recent rejection', () => {
  for (const flag of ['openClaim', 'openComplaint', 'recentRejection'] as const) {
    const out = nextBestAction({ ...nba, band: 'very_high_risk', valueTier: 'high', [flag]: true });
    assert.equal(out.action, 'service_recovery_first', flag);
  }
  const claim = nextBestAction({ ...nba, openClaim: true, hasMandate: false });
  assert.match(claim.reason, /claim is still open/);
  assert.ok(!claim.alternatives.includes('auto_renew_invite'), 'promotional actions paused');
  assert.ok(claim.guardrailNotes.some((n) => n.includes('Promotional actions paused')));
});

test('nba: service recovery is not held back by the weekly cap', () => {
  const out = nextBestAction({ ...nba, openComplaint: true, contactsThisWeek: 3, weeklyContactCap: 3 });
  assert.equal(out.action, 'service_recovery_first');
  assert.ok(out.guardrailNotes.some((n) => n.includes('not held back by the cap')));
});

test('nba: high value at risk → retention call; loyalty benefit only within budget', () => {
  const out = nextBestAction({ ...nba, band: 'very_high_risk', valueTier: 'high', hasMandate: false, reliablePayer: false });
  assert.equal(out.action, 'retention_call');
  assert.ok(out.alternatives.includes('loyalty_benefit'));
  const noBudget = nextBestAction({ ...nba, band: 'very_high_risk', valueTier: 'high', offerBudgetRemainingPaise: 0 });
  assert.ok(!noBudget.alternatives.includes('loyalty_benefit'));
  assert.ok(noBudget.guardrailNotes.some((n) => n.includes('offer budget is used up')));
  assert.equal(nextBestAction({ ...nba, poorClaimExperience: true }).action, 'retention_call', 'poor claim experience');
});

test('nba: agent call for medium risk with an agent; weekly cap defers it to the statutory notice', () => {
  const agent = nextBestAction({ ...nba, band: 'uncertain', activeAgent: true });
  assert.equal(agent.action, 'agent_call');
  const capped = nextBestAction({ ...nba, band: 'uncertain', activeAgent: true, contactsThisWeek: 3 });
  assert.equal(capped.action, 'standard_reminder');
  assert.ok(capped.alternatives.includes('agent_call'));
  assert.ok(capped.guardrailNotes.some((n) => n.startsWith('Weekly contact cap reached (3 of 3)')));
  const priceShock = nextBestAction({ ...nba, band: 'at_risk', premiumIncreasePercent: 25 });
  assert.equal(priceShock.action, 'instalment_plan');
  assert.ok(priceShock.alternatives.includes('cover_adjustment'));
});

// ------------------------------------------------------------------ quote: health

const healthInput = (over: Partial<QuoteInput> = {}): QuoteInput => ({
  line: 'health',
  asOf: '2026-12-04T10:00:00+05:30',
  lastYear: {
    basePremiumPaise: 2_400_000, addOns: { room_rent_waiver: 120_000 }, ncbPercent: 0, loadingPercent: 0, discountPaise: 0,
    sumInsuredPaise: 50_000_000, deductiblePaise: 0, taxRatePercent: 18,
  },
  memberAges: { lastYear: [40, 38], thisYear: [41, 39] },
  claimsInTerm: 0,
  ownDamageClaimInTerm: false,
  tariffRevisionPercent: 0,
  seniorCapPercent: 10,
  isIndividualHealth: true,
  options: {},
  addOnCatalogue: { room_rent_waiver: { label: { en: 'Room rent waiver', hi: 'रूम रेंट की सीमा से छूट' }, ratePercent: 5 } },
  ...over,
});

const sum = (q: QuoteOutput, key: 'lastYearPaise' | 'thisYearPaise') => q.lines.reduce((s, l) => s + l[key], 0);
const lineOf = (q: QuoteOutput, code: string) => {
  const found = q.lines.find((l) => l.code === code);
  assert.ok(found, `line ${code}`);
  return found;
};

test('quote: lines add up to both totals and every explanation is bilingual with rupee amounts', () => {
  const q = buildQuote(healthInput({ tariffRevisionPercent: 7.5 }));
  assert.equal(sum(q, 'thisYearPaise'), q.totalPaise);
  assert.equal(sum(q, 'lastYearPaise'), q.lastYearTotalPaise);
  assert.equal(q.premiumPaise + q.taxPaise, q.totalPaise);
  for (const l of q.lines) {
    assert.equal(l.deltaPaise, l.thisYearPaise - l.lastYearPaise);
    assert.ok(Number.isInteger(l.thisYearPaise) && Number.isInteger(l.lastYearPaise));
    assert.match(l.explanation.hi, DEVANAGARI);
  }
  assert.match(lineOf(q, 'tariff_revision').explanation.en, /went up 7\.5%.*₹/);
});

test('quote: individual health GST is 0% (shown as a line), group health is 18%', () => {
  const ind = buildQuote(healthInput());
  const tax = lineOf(ind, 'tax');
  assert.equal(ind.taxPaise, 0);
  assert.equal(tax.thisYearPaise, 0);
  assert.equal(tax.lastYearPaise, Math.round((sum(ind, 'lastYearPaise') - tax.lastYearPaise) * 0.18));
  assert.match(tax.explanation.en, /0% since 22 Sep 2025/);
  assert.match(tax.explanation.hi, /22 सितंबर 2025/);
  const grp = buildQuote(healthInput({ isIndividualHealth: false }));
  assert.equal(grp.taxPaise, Math.round((grp.premiumPaise * 18) / 100));
  assert.equal(lineOf(grp, 'tax').label.en, 'GST (18%)');
});

test('quote: claims never load an individual health premium and the explanation says so', () => {
  const none = buildQuote(healthInput());
  const two = buildQuote(healthInput({ claimsInTerm: 2 }));
  assert.equal(two.premiumPaise, none.premiumPaise);
  assert.match(lineOf(two, 'claims').explanation.en, /cumulative bonus/);
  assert.match(lineOf(two, 'claims').explanation.hi, /क्यूमुलेटिव बोनस/);
  const three = buildQuote(healthInput({ claimsInTerm: 3 }));
  assert.equal(three.referralRequired, true);
  assert.ok(three.referralReasons.some((r) => r.includes('cannot be declined')));
});

test('quote: senior increase above the 10% cap needs referral; within the cap it does not', () => {
  assert.equal(healthAgeBand(60).label, '56–60');
  assert.equal(healthAgeBand(61).label, '61–65');
  const breach = buildQuote(healthInput({ memberAges: { lastYear: [60], thisYear: [61] } }));
  assert.equal(breach.seniorCap.applies, true);
  assert.equal(breach.seniorCap.breached, true);
  assert.ok(breach.seniorCap.increasePercent > 10);
  assert.equal(breach.referralRequired, true);
  assert.ok(breach.referralReasons.includes('Senior citizen increase above 10% needs review before it can be offered'));
  const within = buildQuote(healthInput({ memberAges: { lastYear: [62], thisYear: [63] }, tariffRevisionPercent: 5 }));
  assert.equal(within.seniorCap.applies, true);
  assert.equal(within.seniorCap.increasePercent, 5);
  assert.equal(within.seniorCap.breached, false);
  assert.equal(within.referralRequired, false);
  assert.equal(buildQuote(healthInput()).seniorCap.applies, false);
});

test('quote: deductible discounts, sum-insured referral and no pre-selected add-ons', () => {
  const d25 = buildQuote(healthInput({ options: { deductiblePaise: 2_500_000 } }));
  assert.equal(lineOf(d25, 'deductible_discount').thisYearPaise, -240_000); // 10% of ₹24,000
  const d50 = buildQuote(healthInput({ options: { deductiblePaise: 5_000_000 } }));
  assert.equal(lineOf(d50, 'deductible_discount').thisYearPaise, -432_000); // 18% of ₹24,000
  const si = buildQuote(healthInput({ options: { sumInsuredPaise: 100_000_000 } }));
  assert.ok(lineOf(si, 'sum_insured').thisYearPaise > 0);
  assert.ok(si.referralReasons.some((r) => r.startsWith('Sum insured increase above 50%')));
  const q = buildQuote(healthInput({ addOnCatalogue: { ...healthInput().addOnCatalogue, opd: { label: { en: 'OPD', hi: 'ओपीडी' }, ratePercent: 12 } } }));
  assert.deepEqual(q.lines.filter((l) => l.code.startsWith('addon:')).map((l) => l.code), ['addon:room_rent_waiver']);
});

test('quote: alternatives are offered, not applied — higher deductible is cheaper, quarterly instalments carry ~3%', () => {
  const q = buildQuote(healthInput());
  const higher = q.alternatives.find((a) => a.kind === 'higher_deductible');
  assert.ok(higher && higher.totalPaise < q.totalPaise);
  const inst = q.alternatives.find((a) => a.kind === 'instalments');
  assert.ok(inst);
  assert.equal(inst.totalPaise, q.totalPaise + Math.round(q.totalPaise * 0.03)); // 0% GST so the charge is the whole difference
  assert.match(inst.detail.en, /^4 instalments of ₹/);
  const drop = q.alternatives.find((a) => a.kind === 'drop_addon');
  assert.ok(drop && drop.totalPaise < q.totalPaise);
  assert.equal(lineOf(q, 'deductible_discount').thisYearPaise, 0, 'the quote itself is unchanged');
  const quarterly = buildQuote(healthInput({ options: { frequency: 'quarterly' } }));
  assert.equal(quarterly.totalPaise, inst.totalPaise);
  assert.equal(quarterly.instalmentPaise, Math.round(quarterly.totalPaise / 4));
  assert.equal(q.instalmentPaise, undefined);
});

// ------------------------------------------------------------------ quote: motor

const motorInput = (over: Partial<QuoteInput> = {}): QuoteInput => ({
  line: 'motor',
  asOf: '2026-12-04T10:00:00+05:30',
  lastYear: {
    basePremiumPaise: 1_400_000, addOns: { zero_depreciation: 250_000 }, ncbPercent: 20, loadingPercent: 0, discountPaise: 0,
    sumInsuredPaise: 56_000_000, deductiblePaise: 0, taxRatePercent: 18, idvPaise: 56_000_000,
  },
  claimsInTerm: 0,
  ownDamageClaimInTerm: false,
  vehicleAgeYears: 3,
  tariffRevisionPercent: 0,
  seniorCapPercent: 10,
  isIndividualHealth: false,
  options: {},
  addOnCatalogue: {},
  ...over,
});

test('quote: NCB steps up a slab for a claim-free year and resets after an own-damage claim', () => {
  assert.equal(nextNcbPercent(0, false), 20);
  assert.equal(nextNcbPercent(20, false), 25);
  assert.equal(nextNcbPercent(25, false), 35);
  assert.equal(nextNcbPercent(35, false), 45);
  assert.equal(nextNcbPercent(45, false), 50);
  assert.equal(nextNcbPercent(50, false), 50);
  assert.equal(nextNcbPercent(35, true), 0);
  assert.equal(nextNcbPercent(35, true, true), 35, 'NCB protection keeps the slab');
  const clean = buildQuote(motorInput());
  assert.equal(clean.ncbPercent, 25);
  assert.match(lineOf(clean, 'ncb').explanation.en, /from 20% to 25%/);
  const claim = buildQuote(motorInput({ ownDamageClaimInTerm: true, claimsInTerm: 1, lastYear: { ...motorInput().lastYear, ncbPercent: 35 } }));
  assert.equal(claim.ncbPercent, 0);
  assert.equal(lineOf(claim, 'ncb').thisYearPaise, 0);
  assert.ok(claim.totalPaise > clean.totalPaise);
  const protect = claim.alternatives.find((a) => a.kind === 'bonus_protect');
  assert.ok(protect && protect.totalPaise > claim.totalPaise);
});

test('quote: IDV depreciates by vehicle age and the own-damage premium follows it', () => {
  assert.equal(idvDepreciationPercent(0.3), 5);
  assert.equal(idvDepreciationPercent(0.7), 15);
  assert.equal(idvDepreciationPercent(1), 20);
  assert.equal(idvDepreciationPercent(2.5), 30);
  assert.equal(idvDepreciationPercent(3.5), 40);
  assert.equal(idvDepreciationPercent(4.5), 50);
  const q = buildQuote(motorInput());
  assert.equal(q.idvPaise, 48_000_000); // ₹5,60,000 at 30% → ₹8,00,000 showroom → 40% → ₹4,80,000
  assert.equal(lineOf(q, 'idv').thisYearPaise, -200_000); // OD ₹14,000 × 4.8/5.6 = ₹12,000
  const chosen = buildQuote(motorInput({ options: { sumInsuredPaise: 70_000_000 } }));
  assert.equal(chosen.idvPaise, 52_800_000, 'customer IDV is held within +10%');
});

test('quote: motor GST 18%, fixed third-party tariff and a cheaper voluntary deductible', () => {
  const q = buildQuote(motorInput());
  assert.equal(q.taxPaise, Math.round((q.premiumPaise * 18) / 100));
  assert.equal(lineOf(q, 'third_party').thisYearPaise, thirdPartyTariffPaise());
  assert.equal(thirdPartyTariffPaise(1800), 789_700);
  assert.equal(sum(q, 'thisYearPaise'), q.totalPaise);
  const higher = q.alternatives.find((a) => a.kind === 'higher_deductible');
  assert.ok(higher && higher.totalPaise < q.totalPaise);
  assert.equal(q.seniorCap.applies, false);
});

// ------------------------------------------------------------------ claims-to-renewal

const c2r: C2RInput = {
  signals: [], daysToExpiry: 30, claimOpen: false, claimRejectedOrReduced: false, repeatedContacts: false, slowOrManyQueries: false,
  premiumRisingAfterClaim: false, openComplaint: false, fastCleanClaim: false, noClaimsOnTime: false,
};

test('c2r: the signal catalogue covers every §8.1 row', () => {
  const expected = [
    'claim_open_near_renewal', 'claim_rejected', 'claim_reduced_heavily', 'multiple_queries', 'settlement_late', 'low_csat',
    'complaint_open', 'complaint_12m', 'contacts_3_in_30d', 'assistant_unresolved', 'premium_up_after_claim', 'payment_failures',
    'fast_clean_claim', 'high_csat', 'no_claim_in_term',
  ];
  assert.deepEqual(Object.keys(SIGNAL_CATALOGUE).sort(), [...expected].sort());
  assert.equal(SIGNAL_CODES.length, 15);
  assert.equal(SIGNAL_CATALOGUE.claim_rejected.effect, 'strong_increase');
  assert.equal(SIGNAL_CATALOGUE.multiple_queries.effect, 'increase');
  assert.equal(SIGNAL_CATALOGUE.fast_clean_claim.effect, 'decrease');
  assert.equal(SIGNAL_CATALOGUE.no_claim_in_term.effect, 'neutral');
  for (const def of Object.values(SIGNAL_CATALOGUE)) assert.match(def.label.hi, DEVANAGARI);
});

test('c2r: RED_UNRESOLVED_CLAIM needs an open claim, repeated contacts and expiry within 45 days', () => {
  const out = classifyRetention({
    ...c2r, claimOpen: true, repeatedContacts: true, daysToExpiry: 30,
    signals: [makeSignal('claim_open_near_renewal', '2026-12-01T00:00:00Z', 'diagnosis text never read')],
  });
  assert.equal(out.playbook, 'RED_UNRESOLVED_CLAIM');
  assert.equal(out.riskClass, 'red');
  assert.equal(out.suppressGenericReminders, true);
  assert.equal(out.pauseSalesMessages, true);
  assert.equal(out.needsSpecialistSameDay, true);
  assert.ok(out.riskDelta > 0.3);
  assert.ok(!out.reasons.join(' ').includes('diagnosis'), 'signal detail is never echoed');
  const later = classifyRetention({ ...c2r, claimOpen: true, repeatedContacts: true, daysToExpiry: 60 });
  assert.notEqual(later.playbook, 'RED_UNRESOLVED_CLAIM');
  assert.equal(later.pauseSalesMessages, true, 'an open claim still pauses sales');
});

test('c2r: RED_REJECTED_OR_REDUCED within 90 days of expiry', () => {
  const out = classifyRetention({ ...c2r, claimRejectedOrReduced: true, daysToExpiry: 80 });
  assert.equal(out.playbook, 'RED_REJECTED_OR_REDUCED');
  assert.equal(out.riskClass, 'red');
  assert.ok(out.actions.some((a) => a.includes('appeal route')));
  assert.notEqual(classifyRetention({ ...c2r, claimRejectedOrReduced: true, daysToExpiry: 120 }).riskClass, 'red');
});

test('c2r: amber playbooks — slow paid, premium after claim, open complaint', () => {
  const slow = classifyRetention({ ...c2r, slowOrManyQueries: true });
  assert.equal(slow.playbook, 'AMBER_SLOW_PAID');
  assert.equal(slow.riskClass, 'amber');
  assert.ok(slow.actions.some((a) => a.includes('owns the delay')));
  const premium = classifyRetention({ ...c2r, premiumRisingAfterClaim: true });
  assert.equal(premium.playbook, 'AMBER_PREMIUM_AFTER_CLAIM');
  assert.ok(premium.actions.some((a) => a.includes('bonus-protection')));
  const complaint = classifyRetention({ ...c2r, openComplaint: true });
  assert.equal(complaint.playbook, 'AMBER_OPEN_COMPLAINT');
  assert.equal(complaint.pauseSalesMessages, true);
  assert.equal(complaint.suppressGenericReminders, true);
  assert.ok(complaint.actions.includes('Limit renewal reminders to the statutory notice'));
});

test('c2r: green playbooks — fast clean claim, no claims, standard', () => {
  const fast = classifyRetention({ ...c2r, fastCleanClaim: true, signals: [makeSignal('high_csat', '2026-11-01T00:00:00Z')] });
  assert.equal(fast.playbook, 'GREEN_FAST_CLEAN');
  assert.equal(fast.riskClass, 'green');
  assert.ok(fast.riskDelta < 0);
  assert.ok(fast.actions.includes('Auto-renew invitation'));
  const noClaims = classifyRetention({ ...c2r, noClaimsOnTime: true });
  assert.equal(noClaims.playbook, 'GREEN_NO_CLAIMS');
  assert.equal(noClaims.riskDelta, 0);
  assert.equal(classifyRetention(c2r).playbook, 'GREEN_STANDARD');
});

// ------------------------------------------------------------------ cadence

test('cadence: reminder offsets due now, catch-up without bursts, grace dailies', () => {
  assert.deepEqual([...REMINDER_OFFSETS], [60, 30, 15, 7, 3, 1, 0]);
  const due = '2027-01-15';
  assert.deepEqual(dueReminders(due, '2026-12-16T10:00:00+05:30', [], 30), [30]);
  assert.deepEqual(dueReminders(due, '2026-12-15T20:00:00Z', [], 30), [30], 'asOf is read in IST (01:30 on 16 Dec)');
  assert.deepEqual(dueReminders(due, '2026-12-16T10:00:00+05:30', [60, 30], 30), []);
  assert.deepEqual(dueReminders(due, '2027-01-10T10:00:00+05:30', [60], 30), [7]);
  assert.deepEqual(dueReminders(due, '2027-01-15T10:00:00+05:30', [60, 30, 15, 7, 3, 1], 30), [0]);
  assert.deepEqual(dueReminders(due, '2027-01-17T10:00:00+05:30', [0], 30), [-2]);
  assert.deepEqual(dueReminders(due, '2027-02-20T10:00:00+05:30', [], 30), [], 'after grace');
  assert.deepEqual(dueReminders(due, '2027-01-17T10:00:00+05:30', [], 0), [], 'motor: no grace');
  assert.deepEqual(dueReminders(due, '2026-11-01T10:00:00+05:30', [], 30), [], 'more than 60 days out');
  assert.deepEqual(graceOffsets(3), [-1, -2, -3]);
});

const contact: CanContactInput = {
  asOf: '2026-12-04T12:00:00+05:30', quietHours: { from: '21:00', to: '09:00' }, sentThisWeek: 0, weeklyCap: 3,
  consentGranted: true, dndRegistered: false, category: 'reminder',
};

test('cadence: quiet hours, consent, DND and the weekly cap', () => {
  assert.deepEqual(canContact(contact), { allowed: true });
  const night = canContact({ ...contact, asOf: '2026-12-04T22:30:00+05:30' });
  assert.equal(night.allowed, false);
  assert.equal(night.sendAfter, '2026-12-05T09:00:00+05:30');
  const early = canContact({ ...contact, asOf: '2026-12-04T01:30:00Z' }); // 07:00 IST
  assert.equal(early.sendAfter, '2026-12-04T09:00:00+05:30');
  const noConsent = canContact({ ...contact, consentGranted: false, category: 'statutory' });
  assert.equal(noConsent.allowed, false);
  assert.match(noConsent.reason ?? '', /No consent/);
  assert.equal(canContact({ ...contact, dndRegistered: true, category: 'marketing' }).allowed, false);
  assert.equal(canContact({ ...contact, dndRegistered: true, category: 'reminder' }).allowed, true);
  const capped = canContact({ ...contact, sentThisWeek: 3 });
  assert.equal(capped.allowed, false);
  assert.equal(capped.sendAfter, '2026-12-07T09:00:00+05:30', 'next Monday after quiet hours');
  assert.equal(canContact({ ...contact, sentThisWeek: 3, category: 'statutory' }).allowed, true);
  assert.equal(canContact({ ...contact, sentThisWeek: 5, category: 'service' }).allowed, true);
});

test('cadence: follow-ups react to what the customer did (§7.9)', () => {
  assert.equal(followUpForTrigger('reminder_not_opened').switchChannel, true);
  assert.equal(followUpForTrigger('quote_viewed_not_paid').delayHours, 24);
  const claim = followUpForTrigger('claim_or_complaint');
  assert.equal(claim.pauseSalesMessages, true);
  assert.equal(claim.routeTo, 'service_recovery');
  assert.equal(followUpForTrigger('payment_failed', { premiumPaise: 8_000_000 }).createTask, true);
  assert.equal(followUpForTrigger('payment_failed', { premiumPaise: 1_000_000 }).createTask, false);
  assert.equal(followUpForTrigger('call_back_requested').createTask, true);
  assert.equal(followUpForTrigger('lapsed').durationDays, 90);
});
