// Customer renewal checkout (§7.5 C10/C11, §7.6 green path, §9.4 payment and issuance). One path for every way a
// renewal is paid: the checkout, the one-step green renewal and the auto-debit job all go through payAndIssue(),
// which takes a payment against the current quote with an idempotency key, moves the renewal through
// payment_pending → paid → issued (the automation moves run as the renewal rules), issues the renewed policy and
// recalculates the claims-to-renewal class. A failed payment is committed as a fact (payment_failed), never thrown.

import type { Ctx, Db } from '../../db.ts';
import { ConflictError, DomainError, ForbiddenError, audit, emit } from '../../db.ts';
import type { RenewalStatus } from '../../core/types.ts';
import { failureToggles, gatewayCharge } from '../../adapters/index.ts';
import { HEALTH_DEDUCTIBLE_DISCOUNTS, MOTOR_VOLUNTARY_DEDUCTIBLES } from '../../engines/quote.ts';
import { crossSell, crossSellBlocked, type CrossSellResult } from '../../engines/cross-sell.ts';
import { reclassify } from '../c2r.ts';
import { completeTasks, createTask } from '../tasks.ts';
import { notifyParty, notifyUser } from '../notify.ts';
import { nextNumber, shortRef } from '../claims/common.ts';
import {
  PRE_JOURNEY, QUOTABLE, amountDueNow, assertRenewalAccess, beginJourney, customerName, isCustomerSide, latestQuote, loadRenewal,
  loadRenewalByNo, moveAsRules, moveAuto, openReferral, patchJourney, quoteById, quoteIsCurrent, renewalLink,
  type AccessKind, type RenewalRow, type StoredQuote,
} from './common.ts';
import { priceWithOptions, requote, toQuoteView, type QuoteView } from './quotes.ts';
import {
  FREE_LOOK_DAYS, addDays, breakdownFromQuote, commissionPercent, fmtDateTime, fmtDay, istDay, mandateStatusFor, nextPeriod, plannedDebitAt,
  type QuoteOptionsInput,
} from './rules.ts';
import {
  METHOD_LABELS, PAY_METHODS, mandateMaxPaise, mandateRail, nextDueDate, nextSumInsuredStep, oneStepEligible, paymentGate, renewedPolicyTerms,
  sumInsuredChoices, type ChargeMethod, type PayMethod,
} from './checkout-rules.ts';
import { money, notifyRole } from './support.ts';
import { TPL } from './templates.ts';

const OPEN_FOR_DEBIT: RenewalStatus[] = ['upcoming', 'notified', 'quote_viewed', 'in_progress', 'payment_failed', 'payment_pending', 'grace'];

// ------------------------------------------------------------------ errors with stable codes (the UI translates them)

const GATE_MESSAGES: Record<string, { en: string; hi: string }> = {
  referred: { en: 'An underwriter is reviewing this renewal. You can pay once they have decided.', hi: 'एक अंडरराइटर इस रिन्यूअल की समीक्षा कर रहे हैं। उनके निर्णय के बाद आप भुगतान कर सकेंगे।' },
  lapsed: { en: 'This policy has lapsed, so it cannot be renewed by payment. You can ask us to reinstate it.', hi: 'यह पॉलिसी लैप्स हो गई है, इसलिए भुगतान से रिन्यू नहीं हो सकती। आप इसे फिर से चालू करने का अनुरोध कर सकते हैं।' },
  reinstatement: { en: 'Your reinstatement request is with our team. They will tell you the next step.', hi: 'आपका पुनः चालू करने का अनुरोध हमारी टीम के पास है। वे आपको अगला कदम बताएँगे।' },
  paid: { en: 'This renewal is already paid.', hi: 'इस रिन्यूअल का भुगतान हो चुका है।' },
  issued: { en: 'This renewal is already complete.', hi: 'यह रिन्यूअल पूरा हो चुका है।' },
  declined: { en: 'This renewal cannot go ahead. Your message from us explains why and what you can do.', hi: 'यह रिन्यूअल आगे नहीं बढ़ सकता। हमारे संदेश में कारण और आपके विकल्प दिए गए हैं।' },
  closed: { en: 'This renewal is closed.', hi: 'यह रिन्यूअल बंद है।' },
};

function gateError(reason: string): DomainError {
  return new DomainError(reason, GATE_MESSAGES[reason] ?? GATE_MESSAGES.closed, 409);
}

// ------------------------------------------------------------------ the checkout view

export type ReviewFacts = {
  members: Array<{ id: string; name: string; relation: string; dob: string; coveredSince: string }>;
  nominees: Array<{ name: string; relation: string; sharePercent: number }>;
  contact: { name: string; mobile: string | null; email: string | null; address: string | null; city: string | null };
  vehicle: { registration: string | null; makeModel: string | null; year: string | null; idvPaise: number | null; financier: string | null } | null;
};

export type CheckoutView = {
  renewalNo: string;
  status: RenewalStatus;
  dueDate: string;
  line: 'health' | 'motor';
  plan: string;
  policyNo: string;
  isGroup: boolean;
  periodEnd: string;
  newPeriod: { start: string; end: string };
  riskClass: 'red' | 'amber' | 'green' | null;
  specialist: string | null;
  canRenew: boolean;
  reviewConfirmed: boolean;
  lastYearPremiumPaise: number;
  bonus: { cumulativeBonusPaise: number; ncbPercent: number };
  quote: QuoteView | null;
  claimsInTerm: number;
  options: { sumInsured: number[]; deductibles: number[] };
  referral: { dueAt: string } | null;
  grace: { endsOn: string } | null;
  lapse: { lastDate: string } | null;
  review: ReviewFacts;
  crossSell: CrossSellResult;
  oneStep: { eligible: boolean; method: PayMethod };
  lastAttempt: { receiptNo: string; status: string; failureReason: string | null; amountPaise: number; method: string; at: string } | null;
  receipt: { receiptNo: string; amountPaise: number; method: string; paidAt: string } | null;
  newPolicyNo: string | null;
  mandate: { ref: string; status: string } | null;
};

/**
 * Opens the renewal for the customer: records the first view (→ quote_viewed), produces or reuses the current quote
 * (a quote raised before an underwriter's decision is repriced once the decision is in) and returns the page view.
 */
export async function openCheckout(ctx: Ctx, renewalNo: string): Promise<CheckoutView> {
  let r = await loadRenewalByNo(ctx, renewalNo, { lock: true });
  const kind = await assertRenewalAccess(ctx, r, 'view');
  const canRenew = isCustomerSide(kind) && await assertRenewalAccess(ctx, r, 'renew').then(() => true, () => false);

  if (canRenew && (r.status === 'upcoming' || r.status === 'notified')) {
    r = await moveAuto(ctx, r, 'quote_viewed', 'Customer opened the renewal quote');
    await patchJourney(ctx, r, { firstViewedAt: ctx.now.toISOString(), lastActivityAt: ctx.now.toISOString() });
  }

  let quote = await latestQuote(ctx, r.id);
  const referral = await openReferral(ctx, r.id);
  if (canRenew && QUOTABLE.includes(r.status) && r.status !== 'referred') {
    if (!quote || !quoteIsCurrent(quote, ctx.now)) {
      const res = await requote(ctx, r, {}, quote ? `Quote v${quote.version} expired. Refreshed with the same choices` : 'First renewal quote');
      r = res.renewal; quote = res.quote;
    } else if (quote.referral_required && !referral) {
      const res = await requote(ctx, r, {}, 'Underwriter decision applied to the price');
      r = res.renewal; quote = res.quote;
    }
  }
  return buildView(ctx, r, quote, canRenew);
}

async function buildView(ctx: Ctx, r: RenewalRow, quote: StoredQuote | null, canRenew: boolean): Promise<CheckoutView> {
  const db = ctx.db;
  const [referral, members, nominees, owner, facts, attempts, newPolicy, mandate, lastMethod] = await Promise.all([
    openReferral(ctx, r.id),
    r.line === 'health'
      ? db.query<ReviewFacts['members'][number]>(
        `select id, name, relation, dob::text as dob, covered_since::text as "coveredSince" from insure.insured_members
          where policy_id = $1 and active order by member_no`, [r.policy_id])
      : Promise.resolve([]),
    db.query<ReviewFacts['nominees'][number]>('select name, relation, share_percent as "sharePercent" from insure.nominees where policy_id = $1 order by created_at', [r.policy_id]),
    r.owner_id ? db.maybe<{ name: string }>('select display_name as name from insure.users where id = $1', [r.owner_id]) : Promise.resolve(null),
    db.one<{ complaints: number; rejected_days: number | null; lines: string[] }>(
      `select (select count(*)::int from insure.grievances g where g.party_id = $1 and g.status not in ('resolved','closed')) as complaints,
              (select min(extract(epoch from ($2::timestamptz - coalesce(c.status_changed_at, c.created_at))) / 86400)::int
                 from insure.claims c join insure.policies p on p.id = c.policy_id where p.party_id = $1 and c.status = 'rejected') as rejected_days,
              coalesce((select array_agg(distinct p.line) from insure.policies p where p.party_id = $1 and p.status in ('active','grace')), '{}') as lines`,
      [r.party_id, ctx.now.toISOString()]),
    db.query<{ receipt_no: string; status: string; failure_reason: string | null; amount_paise: number; method: string; at: string }>(
      `select receipt_no, status, failure_reason, amount_paise, method, to_char(coalesce(completed_at, initiated_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at
         from insure.premium_payments where renewal_id = $1 order by initiated_at desc limit 5`, [r.id]),
    r.new_policy_id ? db.maybe<{ policy_no: string }>('select policy_no from insure.policies where id = $1', [r.new_policy_id]) : Promise.resolve(null),
    db.maybe<{ ref: string; status: string }>(
      `select mandate_ref as ref, status from insure.mandates where policy_id = any($1::uuid[]) and status <> 'cancelled' order by created_at desc limit 1`,
      [[r.policy_id, r.new_policy_id].filter(Boolean)]),
    defaultMethod(db, r.party_id),
  ]);

  const view = quote ? toQuoteView(quote, ctx.now) : null;
  const success = attempts.find((a) => a.status === 'success') ?? null;
  const last = attempts[0] ?? null;

  // Cross-sell: priced through the engine only when the panel can show.
  const gateFacts = { line: r.line, riskClass: r.risk_class, openComplaints: facts.complaints, daysSinceRejectedClaim: facts.rejected_days, linesHeld: facts.lines as Array<'health' | 'motor'> };
  let higherSumInsured: { sumInsuredPaise: number; deltaPaise: number } | null = null;
  const sellable = canRenew && view !== null && view.current && !view.referralRequired && !referral
    && ['quote_viewed', 'in_progress', 'grace', 'payment_failed'].includes(r.status)
    && crossSellBlocked(gateFacts) === null;
  if (sellable && r.line === 'health' && view.chosen.sumInsuredPaise) {
    const next = nextSumInsuredStep(view.chosen.sumInsuredPaise, r.sum_insured_paise);
    if (next) {
      const [base, higher] = await Promise.all([priceWithOptions(ctx, r, {}), priceWithOptions(ctx, r, { sumInsuredPaise: next })]);
      higherSumInsured = { sumInsuredPaise: next, deltaPaise: higher - base };
    }
  }
  const offer: CrossSellResult = sellable
    ? crossSell({ ...gateFacts, addOns: (view?.addOnMenu ?? []).map((a) => ({ code: a.code, label: a.label, deltaPaise: a.deltaPaise, held: a.selected })), higherSumInsured })
    : { visible: false, reason: 'nothing_to_suggest', suggestions: [] };

  const risk = r.risk ?? {};
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
  const vehicle: ReviewFacts['vehicle'] = r.line === 'motor' ? {
    registration: str(risk.regNo) ?? str(risk.registrationNo) ?? str(risk.registration),
    makeModel: [str(risk.make), str(risk.model), str(risk.variant)].filter(Boolean).join(' ') || null,
    year: str(risk.manufactureYear) ?? (typeof risk.manufactureYear === 'number' ? String(risk.manufactureYear) : null),
    idvPaise: view?.idvPaise ?? (typeof risk.idvPaise === 'number' ? risk.idvPaise : r.sum_insured_paise),
    financier: r.journey_state.vehicle?.financier ?? r.financier,
  } : null;

  return {
    renewalNo: r.renewal_no, status: r.status, dueDate: r.due_date, line: r.line, plan: r.plan_name, policyNo: r.policy_no, isGroup: r.is_group,
    periodEnd: r.period_end, newPeriod: nextPeriod(r.period_end, view?.chosen.tenureYears ?? 1),
    riskClass: r.risk_class, specialist: owner?.name ?? null, canRenew,
    reviewConfirmed: r.journey_state.steps?.review?.confirmed === true,
    lastYearPremiumPaise: r.premium_paise,
    bonus: { cumulativeBonusPaise: r.cumulative_bonus_paise, ncbPercent: r.ncb_percent },
    quote: view,
    claimsInTerm: quote?.options.claimsInTerm ?? 0,
    options: {
      sumInsured: r.line === 'health' && view?.chosen.sumInsuredPaise ? sumInsuredChoices(view.chosen.sumInsuredPaise, r.sum_insured_paise) : [],
      deductibles: (r.line === 'health' ? HEALTH_DEDUCTIBLE_DISCOUNTS : MOTOR_VOLUNTARY_DEDUCTIBLES).map((t) => t.deductiblePaise),
    },
    referral: referral ? { dueAt: referral.due_at } : null,
    grace: r.status === 'grace' && r.journey_state.grace ? { endsOn: r.journey_state.grace.endsOn } : null,
    lapse: r.status === 'lapsed' ? { lastDate: r.journey_state.lapse?.lastDate ?? r.due_date } : null,
    review: {
      members, nominees,
      contact: { name: r.party_name, mobile: r.party_mobile, email: r.party_email, address: r.party_address, city: r.party_city },
      vehicle,
    },
    crossSell: offer,
    oneStep: {
      eligible: canRenew && oneStepEligible({ status: r.status, riskClass: r.risk_class, band: r.band, quote: view ? { current: view.current, referralRequired: view.referralRequired } : null, openReferral: referral !== null }),
      method: lastMethod,
    },
    lastAttempt: last ? { receiptNo: last.receipt_no, status: last.status, failureReason: last.failure_reason, amountPaise: last.amount_paise, method: last.method, at: last.at } : null,
    receipt: success ? { receiptNo: success.receipt_no, amountPaise: success.amount_paise, method: success.method, paidAt: success.at } : null,
    newPolicyNo: newPolicy?.policy_no ?? null,
    mandate,
  };
}

/** The method the customer last paid a premium with (auto-debits aside), else UPI. */
async function defaultMethod(db: Db, partyId: string): Promise<PayMethod> {
  const row = await db.maybe<{ method: string }>(
    `select pp.method from insure.premium_payments pp join insure.policies p on p.id = pp.policy_id
      where p.party_id = $1 and pp.status = 'success' and pp.method = any($2::text[]) order by pp.completed_at desc nulls last limit 1`,
    [partyId, [...PAY_METHODS]]);
  return (row?.method as PayMethod | undefined) ?? 'upi';
}

// ------------------------------------------------------------------ customer actions before paying

/** The customer changes sum insured, deductible or add-ons; a new quote version is stored (and referred if needed). */
export async function requoteRenewal(ctx: Ctx, renewalNo: string, options: QuoteOptionsInput): Promise<{ referral: boolean; totalPaise: number }> {
  let r = await loadRenewalByNo(ctx, renewalNo, { lock: true });
  const kind = await assertRenewalAccess(ctx, r, 'renew');
  if (!isCustomerSide(kind)) throw new ForbiddenError({ en: 'Only the customer can change their renewal choices here.', hi: 'यहाँ केवल ग्राहक ही अपने रिन्यूअल के विकल्प बदल सकते हैं।' });
  const gate = paymentGate(r.status, (await openReferral(ctx, r.id)) !== null);
  if (!gate.allowed) throw gateError(gate.reason);
  if (r.status === 'payment_pending') throw new ConflictError({ en: 'A payment is in progress. Wait for it to finish before you change your choices.', hi: 'एक भुगतान चल रहा है। विकल्प बदलने से पहले उसके पूरा होने का इंतज़ार करें।' });
  if (PRE_JOURNEY.includes(r.status)) r = await beginJourney(ctx, r, kind);
  if (r.status === 'referred') throw gateError('referred');
  const res = await requote(ctx, r, options, `Choices changed by ${ctx.actor.name}`);
  await patchJourney(ctx, res.renewal, { lastActivityAt: ctx.now.toISOString() });
  return { referral: res.quote.referral_required, totalPaise: res.quote.total_paise };
}

/** The customer confirms the pre-filled details are right. Payment is only offered after this. */
export async function confirmReview(ctx: Ctx, renewalNo: string): Promise<void> {
  let r = await loadRenewalByNo(ctx, renewalNo, { lock: true });
  const kind = await assertRenewalAccess(ctx, r, 'renew');
  if (!isCustomerSide(kind)) throw new ForbiddenError({ en: 'Only the customer can confirm these details.', hi: 'इन जानकारियों की पुष्टि केवल ग्राहक कर सकते हैं।' });
  const gate = paymentGate(r.status, (await openReferral(ctx, r.id)) !== null);
  if (!gate.allowed) throw gateError(gate.reason);
  if (gate.startJourney) r = await beginJourney(ctx, r, kind);
  if (r.status === 'referred') throw gateError('referred');
  const now = ctx.now.toISOString();
  await patchJourney(ctx, r, { steps: { ...(r.journey_state.steps ?? {}), review: { confirmed: true, at: now, by: ctx.actor.id } }, lastActivityAt: now }, 'payment');
  audit(ctx, 'renewal.review_confirmed', 'renewal', r.renewal_no, { by: kind });
}

// ------------------------------------------------------------------ paying

export type PayInput = { quoteId: string; method: ChargeMethod; key: string; autoDebit: boolean };

export type PayOutcome =
  | { ok: true; renewalNo: string; receiptNo: string; amountPaise: number; issued: boolean; newPolicyNo: string | null; mandateRef: string | null }
  | { ok: false; renewalNo: string; receiptNo: string; amountPaise: number; reason: string };

/** Checkout payment: after the review is confirmed, against the quote the customer saw. */
export async function payRenewal(ctx: Ctx, renewalNo: string, input: PayInput): Promise<PayOutcome> {
  const r = await loadRenewalByNo(ctx, renewalNo, { lock: true });
  const kind = await assertRenewalAccess(ctx, r, 'pay');
  if (input.method === 'mandate') throw new DomainError('invalid', { en: 'Choose UPI, card or net banking.', hi: 'UPI, कार्ड या नेट बैंकिंग चुनें।' });
  const done = await existingAttempt(ctx, r, input.key);
  if (done) return done;
  if (r.journey_state.steps?.review?.confirmed !== true) throw new DomainError('review', { en: 'Check and confirm your details before you pay.', hi: 'भुगतान से पहले अपनी जानकारी जाँचें और पुष्टि करें।' });
  return payAndIssue(ctx, r, kind, input);
}

/** The green path: one confirm, then quote + pay + issue in this one command. */
export async function oneStepRenew(ctx: Ctx, renewalNo: string, input: Omit<PayInput, 'autoDebit'>): Promise<PayOutcome> {
  const r = await loadRenewalByNo(ctx, renewalNo, { lock: true });
  const kind = await assertRenewalAccess(ctx, r, 'pay');
  if (input.method === 'mandate') throw new DomainError('invalid', { en: 'Choose UPI, card or net banking.', hi: 'UPI, कार्ड या नेट बैंकिंग चुनें।' });
  const done = await existingAttempt(ctx, r, input.key);
  if (done) return done;
  const referral = await openReferral(ctx, r.id);
  const q = await latestQuote(ctx, r.id);
  const eligible = oneStepEligible({
    status: r.status, riskClass: r.risk_class, band: r.band, openReferral: referral !== null,
    quote: q ? { current: quoteIsCurrent(q, ctx.now), referralRequired: q.referral_required } : null,
  });
  if (!eligible) throw new DomainError('not_eligible', { en: 'This renewal needs a full review. Open it to see the details.', hi: 'इस रिन्यूअल की पूरी समीक्षा ज़रूरी है। विवरण देखने के लिए इसे खोलें।' }, 409);
  const now = ctx.now.toISOString();
  await patchJourney(ctx, r, { steps: { ...(r.journey_state.steps ?? {}), review: { confirmed: true, at: now, by: ctx.actor.id }, one_step: { confirmed: true, at: now, by: ctx.actor.id } } });
  return payAndIssue(ctx, r, kind, { ...input, autoDebit: false });
}

/** A repeated request with the same key returns what happened the first time. */
async function existingAttempt(ctx: Ctx, r: RenewalRow, key: string): Promise<PayOutcome | null> {
  const p = await ctx.db.maybe<{ renewal_id: string | null; receipt_no: string; amount_paise: number; status: string; failure_reason: string | null }>(
    'select renewal_id, receipt_no, amount_paise, status, failure_reason from insure.premium_payments where idempotency_key = $1', [key]);
  if (!p) return null;
  if (p.renewal_id !== r.id) throw new DomainError('idempotency', { en: 'This payment request was already used for a different renewal.', hi: 'यह भुगतान अनुरोध पहले किसी दूसरे रिन्यूअल के लिए इस्तेमाल हो चुका है।' }, 409);
  if (p.status === 'success') {
    const np = r.new_policy_id ? await ctx.db.maybe<{ policy_no: string }>('select policy_no from insure.policies where id = $1', [r.new_policy_id]) : null;
    const m = await ctx.db.maybe<{ mandate_ref: string }>("select mandate_ref from insure.mandates where consent_ref = $1", [`CONSENT-${p.receipt_no}`]);
    return { ok: true, renewalNo: r.renewal_no, receiptNo: p.receipt_no, amountPaise: p.amount_paise, issued: r.status === 'issued', newPolicyNo: np?.policy_no ?? null, mandateRef: m?.mandate_ref ?? null };
  }
  if (p.status === 'failed') return { ok: false, renewalNo: r.renewal_no, receiptNo: p.receipt_no, amountPaise: p.amount_paise, reason: p.failure_reason ?? 'Payment did not go through' };
  throw new ConflictError({ en: 'This payment is still being processed. Refresh in a moment.', hi: 'यह भुगतान अभी प्रोसेस हो रहा है। थोड़ी देर में पेज रीफ़्रेश करें।' });
}

/** The one payment path. The caller holds the renewal lock and has checked access. */
export async function payAndIssue(ctx: Ctx, r0: RenewalRow, kind: AccessKind, input: PayInput): Promise<PayOutcome> {
  let r = r0;
  const gate = paymentGate(r.status, (await openReferral(ctx, r.id)) !== null);
  if (!gate.allowed) throw gateError(gate.reason);
  if (gate.startJourney) {
    r = await beginJourney(ctx, r, kind);
    if (r.status === 'referred') throw gateError('referred');
  }
  const q = await latestQuote(ctx, r.id);
  if (!q || q.id !== input.quoteId) throw new ConflictError({ en: 'The price was updated. Check the new quote before you pay.', hi: 'कीमत बदल गई है। भुगतान से पहले नया कोटेशन देखें।' });
  if (!quoteIsCurrent(q, ctx.now)) throw new ConflictError({ en: 'This quote has expired. Reload the page for the current price.', hi: 'इस कोटेशन की अवधि खत्म हो गई है। मौजूदा कीमत के लिए पेज फिर से लोड करें।' });
  if (q.referral_required) throw gateError('referred');
  const amount = amountDueNow(q);
  const method = input.method;

  if (r.status !== 'payment_pending') r = await moveAuto(ctx, r, 'payment_pending', `Payment of ${money(amount)} started (${METHOD_LABELS[method].en})`);
  const receiptNo = await nextNumber(ctx, 'premium_payment_no_seq', 'RCPT-');
  const payment = await ctx.db.one<{ id: string }>(
    `insert into insure.premium_payments(receipt_no, renewal_id, policy_id, quote_id, amount_paise, method, idempotency_key, status, initiated_by, initiated_at)
     values ($1,$2,$3,$4,$5,$6,$7,'initiated',$8,$9) returning id`,
    [receiptNo, r.id, r.policy_id, q.id, amount, method, input.key, ctx.actor.id, ctx.now.toISOString()]);
  const toggles = await failureToggles(ctx.db);
  const charge = gatewayCharge({ idempotencyKey: input.key, amountPaise: amount, method, fail: toggles.payment_gateway_fails === true });
  const refsOf = { renewalId: r.id, policyId: r.policy_id, partyId: r.party_id, recordRef: r.renewal_no };

  if (charge.status === 'failed') {
    const reason = charge.reason ?? 'Declined by the bank';
    await ctx.db.query("update insure.premium_payments set status = 'failed', gateway_ref = $2, failure_reason = $3, completed_at = $4 where id = $1",
      [payment.id, charge.ref, reason, ctx.now.toISOString()]);
    r = await moveAsRules(ctx, r, 'payment_failed', `Payment ${receiptNo} declined: ${reason}`);
    await patchJourney(ctx, r, { lastActivityAt: ctx.now.toISOString() });
    await notifyParty(ctx, { partyId: r.party_id, template: TPL.paymentFailed, renewalId: r.id, recordRef: r.renewal_no,
      vars: { name: customerName(r), amount: money(amount), policy_no: r.policy_no, reason, link: `${renewalLink(r)}/pay` } });
    if (r.agent_user_id) await notifyUser(ctx, { userId: r.agent_user_id, template: TPL.agentPaymentHelp, recordRef: r.renewal_no, vars: { renewal_no: r.renewal_no, amount: money(amount) } });
    emit(ctx, 'renewal.payment.failed', refsOf, { receiptNo, amountPaise: amount, method, reason });
    audit(ctx, 'renewal.payment', 'renewal', r.renewal_no, { receiptNo, amountPaise: amount, method, status: 'failed', reason, quoteId: q.id });
    await reclassify(ctx, r.party_id);
    return { ok: false, renewalNo: r.renewal_no, receiptNo, amountPaise: amount, reason };
  }

  await ctx.db.query("update insure.premium_payments set status = 'success', gateway_ref = $2, completed_at = $3 where id = $1", [payment.id, charge.ref, ctx.now.toISOString()]);
  r = await moveAsRules(ctx, r, 'paid', `Payment ${receiptNo} of ${money(amount)} received`);
  await patchJourney(ctx, r, {
    payment: { receiptNo, at: ctx.now.toISOString(), method }, coverFrom: ctx.now.toISOString(), lastActivityAt: ctx.now.toISOString(),
    ...(input.autoDebit ? { mandateOptIn: true } : {}),
  }, 'issuance');
  await notifyParty(ctx, { partyId: r.party_id, template: TPL.paymentReceived, renewalId: r.id, recordRef: r.renewal_no,
    vars: { name: customerName(r), amount: money(amount), policy_no: r.policy_no, receipt_no: receiptNo } });
  emit(ctx, 'renewal.payment.received', refsOf, { receiptNo, amountPaise: amount, method, gatewayRef: charge.ref });
  audit(ctx, 'renewal.payment', 'renewal', r.renewal_no, { receiptNo, amountPaise: amount, method, status: 'success', quoteId: q.id, gatewayRef: charge.ref });

  const issued = await issueRenewal(ctx, r, q, { receiptNo, amountPaise: amount }, toggles.issuance_fails === true);
  let mandateRef: string | null = null;
  if (input.autoDebit && method !== 'mandate') mandateRef = await setUpMandate(ctx, issued.renewal, q, method, receiptNo, issued.newPolicyId);
  await reclassify(ctx, r.party_id);
  return { ok: true, renewalNo: r.renewal_no, receiptNo, amountPaise: amount, issued: issued.newPolicyNo !== null, newPolicyNo: issued.newPolicyNo, mandateRef };
}

// ------------------------------------------------------------------ issuance

/**
 * Issues the renewed policy right after payment: new number, the next period, premium and options from the quote,
 * bonus carried as the engine computed, members, disclosures and nominees carried over, the old policy marked
 * renewed. When the issuance rail is down the renewal stays paid, the customer is told their payment is safe and
 * renewal operations get a task; the scheduler retries.
 */
async function issueRenewal(ctx: Ctx, r: RenewalRow, q: StoredQuote, pay: { receiptNo: string; amountPaise: number }, fail: boolean): Promise<{ renewal: RenewalRow; newPolicyNo: string | null; newPolicyId: string | null }> {
  const refsOf = { renewalId: r.id, policyId: r.policy_id, partyId: r.party_id, recordRef: r.renewal_no };
  if (fail) {
    if (!r.journey_state.issuanceDelayNotified) {
      await notifyParty(ctx, { partyId: r.party_id, template: TPL.issuanceDelayed, renewalId: r.id, recordRef: r.renewal_no,
        vars: { name: customerName(r), amount: money(pay.amountPaise), receipt_no: pay.receiptNo, paid_at: fmtDateTime(ctx.now) } });
      await patchJourney(ctx, r, { issuanceDelayNotified: true });
    }
    await createTask(ctx, {
      type: 'renewal_issuance', title: `Issue the renewed policy for ${r.renewal_no} (paid, receipt ${pay.receiptNo})`, recordType: 'renewal', recordId: r.id,
      recordRef: r.renewal_no, queueRole: 'renewal_ops', dueAt: new Date(ctx.now.getTime() + 4 * 3_600_000), priority: 1, payload: { receiptNo: pay.receiptNo },
    });
    await notifyRole(ctx, 'renewal_ops', r, TPL.staffIssuanceRetry, { renewal_no: r.renewal_no, receipt_no: pay.receiptNo });
    emit(ctx, 'renewal.issuance.delayed', refsOf, { receiptNo: pay.receiptNo });
    audit(ctx, 'renewal.issuance', 'renewal', r.renewal_no, { status: 'delayed', receiptNo: pay.receiptNo });
    return { renewal: r, newPolicyNo: null, newPolicyId: null };
  }

  const o = q.options;
  const terms = renewedPolicyTerms({
    line: r.line, oldPolicyNo: r.policy_no, periodEnd: r.period_end, sumInsuredPaise: r.sum_insured_paise, cumulativeBonusPaise: r.cumulative_bonus_paise,
    ncbPercent: r.ncb_percent, productRules: r.product_rules,
    quote: { sumInsuredPaise: o.sumInsuredPaise, idvPaise: o.idvPaise, ncbPercent: o.ncbPercent, tenureYears: o.tenureYears, claimsInTerm: o.claimsInTerm ?? 0 },
  });
  const clash = await ctx.db.maybe<{ id: string }>('select id from insure.policies where policy_no = $1', [terms.policyNo]);
  if (clash) throw new ConflictError({ en: `Policy ${terms.policyNo} already exists. Renewal operations will check it.`, hi: `पॉलिसी ${terms.policyNo} पहले से मौजूद है। रिन्यूअल टीम इसे जाँचेगी।` });
  const breakdown = breakdownFromQuote({ lines: q.lines, ncbPercent: o.ncbPercent, idvPaise: o.idvPaise }, r.line,
    { loadingPercent: o.uwLoadingPercent ?? 0, taxRatePercent: o.taxRatePercent, reliefPerYearPaise: Math.round((o.reliefPaise ?? 0) / Math.max(1, o.tenureYears)) });
  const risk = { ...(r.risk ?? {}), premium: breakdown, ...(r.line === 'motor' && o.idvPaise ? { idvPaise: o.idvPaise } : {}) };
  const now = ctx.now.toISOString();
  const policy = await ctx.db.one<{ id: string }>(
    `insert into insure.policies(policy_no, party_id, product_code, line, plan_name, period_start, period_end, first_inception, sum_insured_paise,
                                 cumulative_bonus_paise, ncb_percent, premium_paise, premium_mode, status, is_group, group_name, agent_user_id,
                                 wording_version, add_ons, deductible_paise, copay_percent, risk, previous_policy_id, e_card_no, financier, issued_at, created_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'active',$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$25) returning id`,
    [terms.policyNo, r.party_id, r.product_code, r.line, r.plan_name, terms.periodStart, terms.periodEnd, r.first_inception, terms.sumInsuredPaise,
      terms.cumulativeBonusPaise, terms.ncbPercent, q.total_paise, o.frequency, r.is_group, r.group_name, r.agent_user_id,
      r.product_wording_version || r.wording_version, o.addOns, o.deductiblePaise, r.copay_percent, JSON.stringify(risk), r.policy_id, r.e_card_no,
      r.journey_state.vehicle?.financier ?? r.financier, now]);

  // Members (with their disclosures) and nominees carry over; journey changes apply.
  const removed = new Set(r.journey_state.members?.removedIds ?? []);
  const old = await ctx.db.query<{ id: string; member_no: string }>('select id, member_no from insure.insured_members where policy_id = $1 and active order by member_no', [r.policy_id]);
  let n = old.length;
  for (const m of old) {
    if (removed.has(m.id)) continue;
    const added = await ctx.db.one<{ id: string }>(
      `insert into insure.insured_members(policy_id, member_no, name, relation, dob, gender, covered_since, pre_existing, active, e_card_no)
       select $2, member_no, name, relation, dob, gender, covered_since, pre_existing, true, e_card_no from insure.insured_members where id = $1 returning id`,
      [m.id, policy.id]);
    await ctx.db.query(
      `insert into insure.disclosures(member_id, condition, diagnosed_on, declared_at, declared_by, status, waiting_until, note)
       select $2, condition, diagnosed_on, declared_at, declared_by, status, waiting_until, note from insure.disclosures where member_id = $1`, [m.id, added.id]);
  }
  for (const m of r.journey_state.members?.added ?? []) {
    n += 1;
    await ctx.db.query(
      `insert into insure.insured_members(policy_id, member_no, name, relation, dob, gender, covered_since, active) values ($1,$2,$3,$4,$5,$6,$7,true)`,
      [policy.id, `M${n}`, m.name, m.relation, m.dob, m.gender ?? null, terms.periodStart]);
  }
  const nomineeChange = r.journey_state.nomineeChange;
  if (nomineeChange) {
    await ctx.db.query('insert into insure.nominees(policy_id, name, relation, share_percent, created_at) values ($1,$2,$3,$4,$5)',
      [policy.id, nomineeChange.name, nomineeChange.relation, nomineeChange.sharePercent, now]);
  } else {
    await ctx.db.query(
      `insert into insure.nominees(policy_id, name, relation, share_percent, user_id, created_at)
       select $2, name, relation, share_percent, user_id, $3 from insure.nominees where policy_id = $1`, [r.policy_id, policy.id, now]);
  }

  await ctx.db.query("update insure.policies set status = 'renewed', version = version + 1 where id = $1", [r.policy_id]);
  const issued = await moveAsRules(ctx, r, 'issued', `Renewed as ${terms.policyNo}`, { new_policy_id: policy.id });

  // An existing auto-debit follows the policy to its next year.
  const nextDebit = plannedDebitAt(nextDueDate(terms.periodEnd), ctx.now);
  await ctx.db.query(
    `update insure.mandates set policy_id = $2, next_debit_at = $3::timestamptz, next_debit_paise = $4, pre_debit_notified_at = null, updated_at = $5::timestamptz,
            history = history || $6::jsonb
      where policy_id = $1 and status in ('active','paused','needs_approval')`,
    [r.policy_id, policy.id, nextDebit.toISOString(), q.total_paise, now, JSON.stringify([{ at: now, action: 'moved_to_renewed_policy', policyNo: terms.policyNo }])]);
  await completeTasks(ctx, r.id, ['renewal_issuance']);

  const freeLookUntil = fmtDay(addDays(istDay(ctx.now), FREE_LOOK_DAYS));
  await notifyParty(ctx, { partyId: r.party_id, template: TPL.policyIssued, renewalId: r.id, recordRef: terms.policyNo,
    vars: {
      name: customerName(r), new_policy_no: terms.policyNo, period: `${fmtDay(terms.periodStart)} to ${fmtDay(terms.periodEnd)}`, premium: money(q.total_paise),
      e_card: r.line === 'health' ? ', e-card' : '', e_card_hi: r.line === 'health' ? ', ई-कार्ड' : '',
      // What the app now issues for this line (src/server/documents). e_card stays for templates published before this.
      documents: r.line === 'health' ? 'policy schedule, premium receipt, 80D tax certificate and e-card' : 'policy schedule and premium receipt',
      documents_hi: r.line === 'health' ? 'पॉलिसी शेड्यूल, प्रीमियम रसीद, 80D टैक्स सर्टिफिकेट और ई-कार्ड' : 'पॉलिसी शेड्यूल और प्रीमियम रसीद', link: `/c/policies/${terms.policyNo}`, free_look_until: freeLookUntil,
    } });
  if (r.agent_user_id) {
    const commission = Math.round((q.premium_paise * commissionPercent(r.line, r.product_rules)) / 100);
    await notifyUser(ctx, { userId: r.agent_user_id, template: TPL.agentRenewalIssued, recordRef: r.renewal_no, vars: { renewal_no: r.renewal_no, policy_no: terms.policyNo, commission: money(commission) } });
  }
  emit(ctx, 'renewal.policy.issued', refsOf, { newPolicyId: policy.id, newPolicyNo: terms.policyNo, receiptNo: pay.receiptNo, periodStart: terms.periodStart, periodEnd: terms.periodEnd });
  audit(ctx, 'renewal.issuance', 'renewal', r.renewal_no, {
    status: 'issued', newPolicyNo: terms.policyNo, period: [terms.periodStart, terms.periodEnd], premiumPaise: q.total_paise, sumInsuredPaise: terms.sumInsuredPaise,
    cumulativeBonusPaise: terms.cumulativeBonusPaise, ncbPercent: terms.ncbPercent, quoteId: q.id, receiptNo: pay.receiptNo,
  });
  return { renewal: issued, newPolicyNo: terms.policyNo, newPolicyId: policy.id };
}

/** Retries issuance for a paid renewal (scheduler, once the issuance rail is back). */
export async function retryIssuance(ctx: Ctx, renewalId: string): Promise<boolean> {
  const r = await loadRenewal(ctx, renewalId, { lock: true });
  if (r.status !== 'paid') return false;
  const p = await ctx.db.maybe<{ receipt_no: string; amount_paise: number; quote_id: string | null }>(
    "select receipt_no, amount_paise, quote_id from insure.premium_payments where renewal_id = $1 and status = 'success' order by completed_at desc limit 1", [r.id]);
  if (!p?.quote_id) return false;
  const toggles = await failureToggles(ctx.db);
  if (toggles.issuance_fails === true) return false;
  const q = await quoteById(ctx, p.quote_id);
  const out = await issueRenewal(ctx, r, q, { receiptNo: p.receipt_no, amountPaise: p.amount_paise }, false);
  await reclassify(ctx, r.party_id);
  return out.newPolicyNo !== null;
}

// ------------------------------------------------------------------ auto-debit

/** Sets up auto-debit for next year on the rail the customer just paid with (unless one already covers the policy). */
async function setUpMandate(ctx: Ctx, r: RenewalRow, q: StoredQuote, method: PayMethod, receiptNo: string, newPolicyId: string | null): Promise<string> {
  const policyIds = [r.policy_id, newPolicyId].filter((x): x is string => Boolean(x));
  const existing = await ctx.db.maybe<{ mandate_ref: string }>(
    "select mandate_ref from insure.mandates where policy_id = any($1::uuid[]) and status in ('active','paused','needs_approval','pending_authentication') limit 1", [policyIds]);
  if (existing) return existing.mandate_ref;
  const o = q.options;
  const terms = renewedPolicyTerms({
    line: r.line, oldPolicyNo: r.policy_no, periodEnd: r.period_end, sumInsuredPaise: r.sum_insured_paise, cumulativeBonusPaise: r.cumulative_bonus_paise,
    ncbPercent: r.ncb_percent, productRules: r.product_rules,
    quote: { sumInsuredPaise: o.sumInsuredPaise, idvPaise: o.idvPaise, ncbPercent: o.ncbPercent, tenureYears: o.tenureYears, claimsInTerm: o.claimsInTerm ?? 0 },
  });
  const max = mandateMaxPaise(q.total_paise);
  const status = mandateStatusFor(max);
  const ref = shortRef('MND');
  const nextDebit = plannedDebitAt(nextDueDate(terms.periodEnd), ctx.now);
  const now = ctx.now.toISOString();
  const rail = mandateRail(method);
  await ctx.db.query(
    `insert into insure.mandates(mandate_ref, party_id, policy_id, rail, max_amount_paise, status, next_debit_at, next_debit_paise, consent_ref, created_at, updated_at, history)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10,$11)`,
    [ref, r.party_id, newPolicyId ?? r.policy_id, rail, max, status, nextDebit.toISOString(), q.total_paise, `CONSENT-${receiptNo}`, now,
      JSON.stringify([{ at: now, action: 'created', by: ctx.actor.id, receiptNo }])]);
  const railLabel = { upi_autopay: 'UPI AutoPay', card: 'card', enach: 'e-NACH' }[rail];
  await notifyParty(ctx, { partyId: r.party_id, template: TPL.mandateCreated, recordRef: ref,
    vars: { name: customerName(r), mandate_ref: ref, rail: railLabel, max_amount: money(max), next_debit: fmtDay(istDay(nextDebit)) } });
  emit(ctx, 'mandate.created', { partyId: r.party_id, policyId: newPolicyId ?? r.policy_id, recordRef: ref }, { rail, maxAmountPaise: max, status });
  audit(ctx, 'mandate.created', 'mandate', ref, { rail, maxAmountPaise: max, status, receiptNo, nextDebitAt: nextDebit.toISOString() });
  return ref;
}

type DueMandate = { id: string; mandate_ref: string; party_id: string; max_amount_paise: number; next_debit_at: string; renewal_id: string };

/**
 * Charges one due auto-debit through the same pay + issue path. The caller (the scheduler) checked the timing and
 * the 24-hour notice. A premium above the mandate's ceiling is not taken: the customer is asked to approve it.
 */
export async function debitMandate(ctx: Ctx, m: DueMandate): Promise<'charged' | 'failed' | 'needs_approval' | 'skipped'> {
  let r = await loadRenewal(ctx, m.renewal_id, { lock: true });
  if (!OPEN_FOR_DEBIT.includes(r.status)) return 'skipped';
  const now = ctx.now.toISOString();
  const skip = async (action: string) => {
    await ctx.db.query(
      `update insure.mandates set next_debit_at = null, pre_debit_notified_at = null, updated_at = $2::timestamptz, history = history || $3::jsonb where id = $1`,
      [m.id, now, JSON.stringify([{ at: now, action, renewalNo: r.renewal_no }])]);
  };
  if (await openReferral(ctx, r.id)) { await skip('skipped_referral'); return 'skipped'; }
  let q = await latestQuote(ctx, r.id);
  if ((!q || !quoteIsCurrent(q, ctx.now)) && QUOTABLE.includes(r.status)) {
    const res = await requote(ctx, r, {}, 'Quote refreshed for the auto-debit');
    r = res.renewal; q = res.quote;
  }
  if (!q || !quoteIsCurrent(q, ctx.now) || q.referral_required || r.status === 'referred') { await skip('skipped_no_quote'); return 'skipped'; }
  const amount = amountDueNow(q);
  if (amount > m.max_amount_paise) {
    await ctx.db.query(
      `update insure.mandates set status = 'needs_approval', updated_at = $2::timestamptz, history = history || $3::jsonb where id = $1`,
      [m.id, now, JSON.stringify([{ at: now, action: 'above_ceiling', amountPaise: amount, renewalNo: r.renewal_no }])]);
    await notifyParty(ctx, { partyId: r.party_id, template: TPL.mandateApprovalNeeded, renewalId: r.id, recordRef: m.mandate_ref,
      vars: { name: customerName(r), policy_no: r.policy_no, amount: money(amount), mandate_ref: m.mandate_ref, max_amount: money(m.max_amount_paise), link: renewalLink(r) } });
    audit(ctx, 'mandate.needs_approval', 'mandate', m.mandate_ref, { amountPaise: amount, maxAmountPaise: m.max_amount_paise, renewalNo: r.renewal_no });
    return 'needs_approval';
  }
  const key = `mandate:${m.mandate_ref}:${r.renewal_no}:${m.next_debit_at}`;
  const prior = await existingAttempt(ctx, r, key);
  const outcome = prior ?? await payAndIssue(ctx, r, 'system', { quoteId: q.id, method: 'mandate', key, autoDebit: false });
  if (!outcome.ok) { await skip('debit_failed'); return 'failed'; }
  if (!outcome.issued) await skip('debited_issuance_pending');
  return 'charged';
}

// ------------------------------------------------------------------ reads for pages (customer-scoped, no writes)

export type RenewalCta = {
  renewalNo: string;
  status: RenewalStatus;
  riskClass: 'red' | 'amber' | 'green' | null;
  specialist: string | null;
  oneStep: { quoteId: string; amountPaise: number; method: PayMethod } | null;
};

/** Per open renewal of the customer: whether the one-step green path is offered, and who helps otherwise. */
export async function renewalCtas(db: Db, partyId: string, now: Date): Promise<Record<string, RenewalCta>> {
  const rows = await db.query<{
    renewal_no: string; status: RenewalStatus; risk_class: RenewalCta['riskClass']; band: 'likely' | 'uncertain' | 'at_risk' | 'very_high_risk' | null;
    specialist: string | null; quote_id: string | null; total_paise: number | null; options: { frequency?: string; instalmentPaise?: number } | null;
    referral_required: boolean | null; expires_at: string | null; open_referral: boolean;
  }>(
    `select r.renewal_no, r.status, r.risk_class, r.band, u.display_name as specialist,
            q.id as quote_id, q.total_paise, q.options, q.referral_required, to_char(q.expires_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as expires_at,
            exists (select 1 from insure.underwriting_referrals ur where ur.renewal_id = r.id and ur.status = 'open') as open_referral
       from insure.renewals r join insure.policies p on p.id = r.policy_id
       left join insure.users u on u.id = r.owner_id
       left join lateral (select id, total_paise, options, referral_required, expires_at from insure.quotes q where q.renewal_id = r.id order by version desc limit 1) q on true
      where p.party_id = $1 and r.status not in ('issued','lost','ported_out','cancelled','declined')`, [partyId]);
  const method = await defaultMethod(db, partyId);
  const out: Record<string, RenewalCta> = {};
  for (const x of rows) {
    const current = x.expires_at !== null && Date.parse(x.expires_at) > now.getTime();
    const eligible = x.quote_id !== null && oneStepEligible({
      status: x.status, riskClass: x.risk_class, band: x.band, openReferral: x.open_referral,
      quote: { current, referralRequired: x.referral_required === true },
    });
    const amount = x.options && x.options.frequency && x.options.frequency !== 'annual' && x.options.instalmentPaise ? x.options.instalmentPaise : x.total_paise ?? 0;
    out[x.renewal_no] = {
      renewalNo: x.renewal_no, status: x.status, riskClass: x.risk_class, specialist: x.specialist,
      oneStep: eligible && x.quote_id ? { quoteId: x.quote_id, amountPaise: amount, method } : null,
    };
  }
  return out;
}

export type RenewalReceipt = {
  receiptNo: string; renewalNo: string | null; policyNo: string; newPolicyNo: string | null; amountPaise: number; method: string;
  status: 'initiated' | 'success' | 'failed' | 'refunded'; failureReason: string | null; at: string;
};

/** Premium payments the customer made for renewals, newest first. */
export async function renewalReceipts(db: Db, partyId: string): Promise<RenewalReceipt[]> {
  return db.query<RenewalReceipt>(
    `select pp.receipt_no as "receiptNo", r.renewal_no as "renewalNo", p.policy_no as "policyNo", np.policy_no as "newPolicyNo", pp.amount_paise as "amountPaise",
            pp.method, pp.status, pp.failure_reason as "failureReason",
            to_char(coalesce(pp.completed_at, pp.initiated_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at
       from insure.premium_payments pp join insure.policies p on p.id = pp.policy_id
       left join insure.renewals r on r.id = pp.renewal_id
       left join insure.policies np on np.id = r.new_policy_id
      where p.party_id = $1 order by pp.initiated_at desc limit 50`, [partyId]);
}

export type RenewalConfirmation = {
  renewalNo: string; status: RenewalStatus; plan: string; line: 'health' | 'motor'; oldPolicyNo: string;
  receipt: { receiptNo: string; amountPaise: number; method: string; paidAt: string } | null;
  failed: { receiptNo: string; amountPaise: number; reason: string | null; at: string } | null;
  newPolicy: { policyNo: string; periodStart: string; periodEnd: string; premiumPaise: number; sumInsuredPaise: number } | null;
  mandate: { ref: string; rail: string; status: string; maxAmountPaise: number; nextDebitAt: string | null } | null;
};

/** The confirmation view: receipt and the renewed policy (or the payment that did not go through). */
export async function renewalConfirmation(db: Db, partyId: string, renewalNo: string): Promise<RenewalConfirmation | null> {
  const r = await db.maybe<{ id: string; renewal_no: string; status: RenewalStatus; plan: string; line: 'health' | 'motor'; policy_no: string; policy_id: string; new_policy_id: string | null }>(
    `select r.id, r.renewal_no, r.status, p.plan_name as plan, p.line, p.policy_no, p.id as policy_id, r.new_policy_id
       from insure.renewals r join insure.policies p on p.id = r.policy_id where r.renewal_no = $1 and p.party_id = $2`, [renewalNo, partyId]);
  if (!r) return null;
  const iso = (c: string) => `to_char(${c} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
  const [payments, newPolicy, mandate] = await Promise.all([
    db.query<{ receipt_no: string; amount_paise: number; method: string; status: string; failure_reason: string | null; at: string }>(
      `select receipt_no, amount_paise, method, status, failure_reason, ${iso('coalesce(completed_at, initiated_at)')} as at
         from insure.premium_payments where renewal_id = $1 order by initiated_at desc limit 5`, [r.id]),
    r.new_policy_id
      ? db.maybe<{ policyNo: string; periodStart: string; periodEnd: string; premiumPaise: number; sumInsuredPaise: number }>(
        `select policy_no as "policyNo", period_start::text as "periodStart", period_end::text as "periodEnd", premium_paise as "premiumPaise", sum_insured_paise as "sumInsuredPaise"
           from insure.policies where id = $1`, [r.new_policy_id])
      : Promise.resolve(null),
    db.maybe<{ ref: string; rail: string; status: string; maxAmountPaise: number; nextDebitAt: string | null }>(
      `select mandate_ref as ref, rail, status, max_amount_paise as "maxAmountPaise", ${iso('next_debit_at')} as "nextDebitAt"
         from insure.mandates where policy_id = any($1::uuid[]) and status <> 'cancelled' order by created_at desc limit 1`,
      [[r.policy_id, r.new_policy_id].filter(Boolean)]),
  ]);
  const ok = payments.find((p) => p.status === 'success');
  const lastFailed = !ok && payments[0]?.status === 'failed' ? payments[0] : null;
  return {
    renewalNo: r.renewal_no, status: r.status, plan: r.plan, line: r.line, oldPolicyNo: r.policy_no,
    receipt: ok ? { receiptNo: ok.receipt_no, amountPaise: ok.amount_paise, method: ok.method, paidAt: ok.at } : null,
    failed: lastFailed ? { receiptNo: lastFailed.receipt_no, amountPaise: lastFailed.amount_paise, reason: lastFailed.failure_reason, at: lastFailed.at } : null,
    newPolicy, mandate,
  };
}
