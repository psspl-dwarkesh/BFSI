// Buying a new policy (customer portal, Plans; requirements §7.10 underwriting before payment, §7.11 issuance,
// §12 payment controls). One proposal per application:
//   quoted --declarations--> accepted (rules) | referred (rules) --underwriter--> accepted | declined (a person)
//   accepted/payment_failed --pay--> paid --issue--> issued;   payment_failed on a decline;   cancelled by the customer
// Status changes go through the guard in the database (20261210000100_plan_sales.sql): acceptance and referral run as
// the acceptance rules, only an underwriter can accept a referral or decline, and automation never declines (rule 1).
// Prices come from pricing.ts, every quote stores its rule and configuration versions and inputs (rule 5), payments go
// through the gateway adapter with an idempotency key (card data never reaches us), and issuance writes the policy,
// its members and the premium payment so the schedule, receipt and 80D documents work like any other policy.

import type { Ctx } from '../../db.ts';
import { ConflictError, DomainError, ForbiddenError, NotFoundError, asActor, audit, emit, idempotent } from '../../db.ts';
import { hasRole, systemActor, type UserActor } from '../../core/types.ts';
import { assertNotConflicted, requireRole } from '../../policy.ts';
import { formatINR } from '../../core/money.ts';
import { failureToggles, gatewayCharge } from '../../adapters/index.ts';
import { withDefaultRules } from '../../engines/product-rules.ts';
import type { HealthProductRules } from '../../engines/types.ts';
import { completeTasks, createTask } from '../tasks.ts';
import { notifyParty, notifyUser } from '../notify.ts';
import { nextNumber } from '../claims/common.ts';
import { FREE_LOOK_DAYS, addDays, addYears, fmtDay, istDay } from '../renewals/rules.ts';
import { findPlan, type Plan } from './catalogue.ts';
import {
  PROPOSAL_SELECT, latestQuote, loadPlanCatalogue, proposalLink, quoteIsCurrent,
  type ProposalDetails, type ProposalRow, type ProposalStatus, type QuoteRow,
} from './common.ts';
import { memberProblems, normaliseRegistration, plannedStart, vehicleProblems } from './details.ts';
import { type MemberInput, type SaleOptions, type SaleQuote, type VehicleInput, offeredAddOns, optionProblems, priceSale } from './pricing.ts';
import { SALES_ACCEPTANCE_RULES_ID, UNDERWRITING_SLA_HOURS, assessProposal, type Declarations } from './underwriting.ts';
import { SALES_TPL } from './templates.ts';

/** The automation actor for acceptance, payment confirmation and issuance (not a UUID, so the database treats it as automation). */
export const SALES_RULES = systemActor(SALES_ACCEPTANCE_RULES_ID, 'New business rules');
const PAY_METHODS = ['upi', 'card', 'netbanking'] as const;
export type SalePayMethod = (typeof PAY_METHODS)[number];

const money = (paise: number) => formatINR(paise);

// ------------------------------------------------------------------ errors (stable codes, English and Hindi)

const GATE: Record<string, { en: string; hi: string }> = {
  referred: { en: 'An underwriter is reviewing this application. You can pay once they have decided.', hi: 'एक अंडरराइटर इस आवेदन की समीक्षा कर रहे हैं। उनके निर्णय के बाद आप भुगतान कर सकेंगे।' },
  declined: { en: 'This application cannot go ahead. Your message from us explains why and what you can do.', hi: 'यह आवेदन आगे नहीं बढ़ सकता। हमारे संदेश में कारण और आपके विकल्प दिए गए हैं।' },
  paid: { en: 'This application is already paid.', hi: 'इस आवेदन का भुगतान हो चुका है।' },
  issued: { en: 'Your policy is already issued.', hi: 'आपकी पॉलिसी जारी हो चुकी है।' },
  cancelled: { en: 'This application was cancelled. Start a new one to buy this plan.', hi: 'यह आवेदन रद्द हो चुका है। यह प्लान खरीदने के लिए नया आवेदन शुरू करें।' },
  quoted: { en: 'Answer the questions before you pay.', hi: 'भुगतान से पहले सवालों के जवाब दें।' },
  answered: { en: 'You have already answered the questions. Continue to payment.', hi: 'आप सवालों के जवाब दे चुके हैं। भुगतान पर आगे बढ़ें।' },
  reviewed: { en: 'Our underwriter reviewed these choices, so they cannot be changed here. Cancel this application and start a new one to change them.', hi: 'हमारे अंडरराइटर ने इन विकल्पों की समीक्षा की है, इसलिए इन्हें यहाँ नहीं बदला जा सकता। बदलने के लिए यह आवेदन रद्द करके नया शुरू करें।' },
};

function gate(status: string): DomainError {
  return new DomainError(status in GATE ? status : 'closed', GATE[status] ?? GATE.cancelled, 409);
}

const EXPIRED = { en: 'This price has expired. Get today\'s price, check it, then continue.', hi: 'इस कीमत की अवधि खत्म हो गई है। आज की कीमत लें, जाँचें, फिर आगे बढ़ें।' };
const PRICE_CHANGED = { en: 'The price was updated. Check the new quote before you continue.', hi: 'कीमत बदल गई है। आगे बढ़ने से पहले नया कोटेशन देखें।' };

// ------------------------------------------------------------------ access

/** Only a signed-in policyholder buys for themselves. */
function requireBuyer(ctx: Ctx): UserActor & { partyId: string } {
  const a = ctx.actor;
  if (a.kind !== 'user' || !a.partyId || !hasRole(a, 'policyholder')) {
    throw new ForbiddenError({ en: 'Only a policyholder can buy a plan here.', hi: 'यहाँ केवल पॉलिसीधारक ही प्लान खरीद सकते हैं।' });
  }
  return a as UserActor & { partyId: string };
}

async function loadRow(ctx: Ctx, proposalNo: string, lock: boolean): Promise<ProposalRow | null> {
  return ctx.db.maybe<ProposalRow>(`${PROPOSAL_SELECT} where p.proposal_no = $1${lock ? ' for update of p' : ''}`, [proposalNo]);
}

/** The customer's own proposal. Someone else's is reported as not found, so its existence is not revealed. */
async function ownProposal(ctx: Ctx, proposalNo: string): Promise<{ buyer: UserActor & { partyId: string }; row: ProposalRow }> {
  const buyer = requireBuyer(ctx);
  const row = await loadRow(ctx, proposalNo, true);
  if (!row || row.party_id !== buyer.partyId) throw new NotFoundError({ en: 'We could not find this application.', hi: 'यह आवेदन नहीं मिला।' });
  return { buyer, row };
}

async function planOf(ctx: Ctx, row: Pick<ProposalRow, 'plan_code'>): Promise<{ plan: Plan; ref: string; validityDays: number }> {
  const { catalogue, ref } = await loadPlanCatalogue(ctx.db);
  const plan = findPlan(catalogue, row.plan_code);
  if (!plan) throw new DomainError('withdrawn', { en: 'This plan is no longer sold. Choose another plan.', hi: 'यह प्लान अब नहीं बेचा जाता। कोई दूसरा प्लान चुनें।' }, 409);
  return { plan, ref, validityDays: catalogue.quoteValidityDays };
}

function firstProblem(problems: Array<{ en: string; hi: string }>): void {
  if (problems.length) throw new DomainError('form', problems[0]);
}

// ------------------------------------------------------------------ pricing and quotes

function startDayFor(line: string, details: ProposalDetails, today: string): string {
  return line === 'motor' ? plannedStart(today, details.vehicle?.previousPolicyEnd ?? null) : today;
}

function price(plan: Plan, details: ProposalDetails, options: SaleOptions, today: string, loadingPercent: number): SaleQuote {
  return priceSale(plan, {
    members: details.members, vehicle: details.vehicle ?? null, options,
    startDay: startDayFor(plan.line, details, today), loadingPercent,
  });
}

async function storeQuote(ctx: Ctx, proposalId: string, q: SaleQuote, options: SaleOptions, catalogueRef: string, validityDays: number): Promise<QuoteRow> {
  const expires = new Date(ctx.now.getTime() + validityDays * 86_400_000);
  const row = await ctx.db.one<{ id: string }>(
    `insert into insure.proposal_quotes(proposal_id, version, options, lines, breakdown, premium_paise, tax_rate_percent, tax_paise, total_paise, cover_paise,
                                        ncb_percent, loading_percent, rules_ref, config_refs, inputs, created_by, created_at, expires_at)
     select $1, coalesce(max(version), 0) + 1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17
       from insure.proposal_quotes where proposal_id = $1
     returning id`,
    [proposalId, JSON.stringify(options), JSON.stringify(q.lines), JSON.stringify(q.breakdown), q.premiumPaise, q.taxRatePercent, q.taxPaise, q.totalPaise,
      q.coverPaise, q.ncbPercent, Number(q.inputs.loadingPercent ?? 0), q.rulesRef, JSON.stringify({ catalogue: catalogueRef, ratingTables: q.tableRef }),
      JSON.stringify(q.inputs), ctx.actor.id, ctx.now.toISOString(), expires.toISOString()]);
  const stored = await latestQuote(ctx.db, proposalId);
  if (!stored || stored.id !== row.id) throw new ConflictError();
  return stored;
}

// ------------------------------------------------------------------ status moves

async function move(ctx: Ctx, row: ProposalRow, to: ProposalStatus, reason: string, extra: Record<string, unknown> = {}): Promise<ProposalRow> {
  if (row.status === to) return row;
  const sets = ['status = $2', 'status_reason = $3'];
  const params: unknown[] = [row.id, to, reason];
  for (const [k, v] of Object.entries(extra)) {
    if (!/^[a-z_]+$/.test(k)) throw new DomainError('invalid', 'Bad column');
    params.push(v !== null && typeof v === 'object' ? JSON.stringify(v) : v);
    sets.push(`${k} = $${params.length}`);
  }
  const updated = await ctx.db.one<{ version: number }>(`update insure.proposals set ${sets.join(', ')} where id = $1 returning version`, params);
  emit(ctx, `proposal.${to}`, { recordRef: row.proposal_no, partyId: row.party_id }, { from: row.status, to, reason });
  audit(ctx, 'proposal.status', 'proposal', row.proposal_no, { from: row.status, to }, reason);
  return { ...row, status: to, status_reason: reason, version: updated.version };
}

/** Moves made by the rules (acceptance, payment confirmation, issuance) run as the rules, whoever triggered them. */
function moveAsRules(ctx: Ctx, row: ProposalRow, to: ProposalStatus, reason: string, extra: Record<string, unknown> = {}): Promise<ProposalRow> {
  return asActor(ctx, SALES_RULES, (inner) => move(inner, row, to, reason, extra));
}

// ------------------------------------------------------------------ starting an application

export type StartInput = {
  planCode: string;
  options: SaleOptions;
  members?: MemberInput[];
  vehicle?: VehicleInput | null;
  nominee?: { name: string; relation: string } | null;
  key: string;
};

/** Creates the application with its first quote. A repeated request with the same key returns the same application. */
export async function startProposal(ctx: Ctx, input: StartInput): Promise<{ proposalNo: string }> {
  const buyer = requireBuyer(ctx);
  return idempotent(ctx, 'sales.start', input.key, { ...input, key: undefined }, async () => {
    const { catalogue, ref } = await loadPlanCatalogue(ctx.db);
    const plan = findPlan(catalogue, input.planCode);
    if (!plan) throw new NotFoundError({ en: 'We could not find this plan.', hi: 'यह प्लान नहीं मिला।' });
    const product = await ctx.db.maybe<{ code: string }>('select code from insure.products where code = $1 and line = $2', [plan.productCode, plan.line]);
    if (!product) throw new DomainError('withdrawn', { en: 'This plan is not available right now.', hi: 'यह प्लान अभी उपलब्ध नहीं है।' }, 409);
    const today = istDay(ctx.now);

    const details: ProposalDetails = { nominee: input.nominee && input.nominee.name.trim() ? { name: input.nominee.name.trim(), relation: input.nominee.relation } : null };
    if (plan.line === 'health') {
      const members = (input.members ?? []).map((m) => ({ ...m, name: m.name.trim() }));
      firstProblem(memberProblems(plan, members, today));
      details.members = members;
    } else {
      if (!input.vehicle) throw new DomainError('form', { en: 'Enter your car\'s details.', hi: 'अपनी कार की जानकारी भरें।' });
      const vehicle: VehicleInput = { ...input.vehicle, regNo: normaliseRegistration(input.vehicle.regNo), make: input.vehicle.make.trim(), model: input.vehicle.model.trim() };
      firstProblem(vehicleProblems(plan, vehicle, today));
      details.vehicle = vehicle;
    }
    const offered = offeredAddOns(plan, details.vehicle ?? null, startDayFor(plan.line, details, today));
    const options: SaleOptions = { ...input.options, sumInsuredPaise: plan.line === 'health' ? input.options.sumInsuredPaise : null, addOns: [...new Set(input.options.addOns)] };
    firstProblem(optionProblems(plan, options, offered));

    const q = price(plan, details, options, today, 0);
    const proposalNo = await nextNumber(ctx, 'proposal_no_seq', 'PRP-');
    const now = ctx.now.toISOString();
    const row = await ctx.db.one<{ id: string }>(
      `insert into insure.proposals(proposal_no, party_id, plan_code, plan_name, product_code, line, status, status_reason, details, options, catalogue_ref,
                                    created_by, created_at, updated_at)
       values ($1,$2,$3,$4,$5,$6,'quoted',$7,$8,$9,$10,$11,$12,$12) returning id`,
      [proposalNo, buyer.partyId, plan.code, plan.name.en, plan.productCode, plan.line, 'Application started', JSON.stringify(details), JSON.stringify(options), ref,
        buyer.id, now]);
    const quote = await storeQuote(ctx, row.id, q, options, ref, catalogue.quoteValidityDays);
    emit(ctx, 'proposal.quoted', { recordRef: proposalNo, partyId: buyer.partyId }, { planCode: plan.code, quoteId: quote.id, totalPaise: quote.total_paise });
    audit(ctx, 'proposal.started', 'proposal', proposalNo, { planCode: plan.code, catalogue: ref, quoteVersion: quote.version, totalPaise: quote.total_paise, rulesRef: q.rulesRef });
    return { proposalNo };
  });
}

// ------------------------------------------------------------------ changing choices and refreshing the price

/** New choices for sum insured, deductible or add-ons. Answers already given must be confirmed again. */
export async function requoteProposal(ctx: Ctx, proposalNo: string, options: SaleOptions): Promise<{ totalPaise: number }> {
  let { row } = await ownProposal(ctx, proposalNo);
  if (!['quoted', 'accepted', 'payment_failed'].includes(row.status)) throw gate(row.status);
  if (row.decided_by) throw gate('reviewed');
  const { plan, ref, validityDays } = await planOf(ctx, row);
  const today = istDay(ctx.now);
  const chosen: SaleOptions = { ...options, sumInsuredPaise: plan.line === 'health' ? options.sumInsuredPaise : null, addOns: [...new Set(options.addOns)] };
  firstProblem(optionProblems(plan, chosen, offeredAddOns(plan, row.details.vehicle ?? null, startDayFor(plan.line, row.details, today))));
  if (row.status !== 'quoted') row = await move(ctx, row, 'quoted', 'Choices changed: answers to be confirmed again', { declared_at: null });
  const q = price(plan, row.details, chosen, today, row.loading_percent);
  const quote = await storeQuote(ctx, row.id, q, chosen, ref, validityDays);
  await ctx.db.query('update insure.proposals set options = $2 where id = $1', [row.id, JSON.stringify(chosen)]);
  audit(ctx, 'proposal.requoted', 'proposal', row.proposal_no, { quoteVersion: quote.version, options: chosen, totalPaise: quote.total_paise, catalogue: ref });
  return { totalPaise: quote.total_paise };
}

/** Today's price for the same choices, when the last quote has expired. The status does not change. */
export async function refreshQuote(ctx: Ctx, proposalNo: string): Promise<{ totalPaise: number }> {
  const { row } = await ownProposal(ctx, proposalNo);
  if (!['quoted', 'accepted', 'payment_failed'].includes(row.status)) throw gate(row.status);
  const current = await latestQuote(ctx.db, row.id);
  if (current && quoteIsCurrent(current, ctx.now)) return { totalPaise: current.total_paise };
  const { plan, ref, validityDays } = await planOf(ctx, row);
  const quote = await storeQuote(ctx, row.id, price(plan, row.details, row.options, istDay(ctx.now), row.loading_percent), row.options, ref, validityDays);
  audit(ctx, 'proposal.quote_refreshed', 'proposal', row.proposal_no, { quoteVersion: quote.version, totalPaise: quote.total_paise, catalogue: ref });
  return { totalPaise: quote.total_paise };
}

// ------------------------------------------------------------------ declarations, consent and acceptance

export type DeclarationsInput = {
  quoteId: string;
  declarations: Declarations;
  /** The customer confirms the answers are true and complete. */
  truthful: boolean;
  /** The customer agrees to the use of the health and identity details for this application. */
  dataUse: boolean;
  /** The customer read the customer information sheet. */
  cisAcknowledged: boolean;
};

export const CONSENT_WORDING_VERSION = 'proposal-consent@2026.12';

function declarationProblems(row: ProposalRow, d: Declarations): Array<{ en: string; hi: string }> {
  if (d.line !== row.line) return [{ en: 'Answer the questions for this plan.', hi: 'इस प्लान के सवालों के जवाब दें।' }];
  if (d.line === 'motor') return [];
  const h = d.health;
  const out: Array<{ en: string; hi: string }> = [];
  const anyYes = h.conditions === 'yes' || h.hospitalised === 'yes' || h.medicines === 'yes';
  const members = row.details.members ?? [];
  const valid = h.memberConditions.filter((c) => Number.isInteger(c.member) && c.member >= 0 && c.member < members.length && c.text.trim().length >= 2);
  if (valid.length !== h.memberConditions.length) out.push({ en: 'Check the details you gave for each person.', hi: 'हर व्यक्ति के लिए दी गई जानकारी जाँचें।' });
  if (anyYes && !valid.length) out.push({ en: 'You answered yes. Tell us who it is about and what the condition, stay or medicine is.', hi: 'आपने हाँ कहा है। बताएँ कि यह किसके बारे में है और स्थिति, भर्ती या दवा क्या है।' });
  return out;
}

/**
 * The customer's answers and consent. The acceptance rules then accept (the customer can pay) or refer to an
 * underwriter with a task and a plain message; they never decline.
 */
export async function submitDeclarations(ctx: Ctx, proposalNo: string, input: DeclarationsInput): Promise<{ outcome: 'accepted' | 'referred' }> {
  const owned = await ownProposal(ctx, proposalNo);
  const buyer = owned.buyer;
  let row = owned.row;
  if (row.status !== 'quoted') throw gate(row.status === 'accepted' || row.status === 'payment_failed' ? 'answered' : row.status);
  if (!input.truthful || !input.dataUse || !input.cisAcknowledged) {
    throw new DomainError('consent', { en: 'Tick the boxes to confirm your answers, your consent and that you read the key facts.', hi: 'अपने जवाब, अपनी सहमति और मुख्य जानकारी पढ़ने की पुष्टि के लिए बॉक्स पर टिक करें।' });
  }
  const quote = await latestQuote(ctx.db, row.id);
  if (!quote || quote.id !== input.quoteId) throw new ConflictError(PRICE_CHANGED);
  if (!quoteIsCurrent(quote, ctx.now)) throw new DomainError('expired', EXPIRED, 409);
  firstProblem(declarationProblems(row, input.declarations));
  const { plan } = await planOf(ctx, row);

  const declarations: Declarations = input.declarations.line === 'health'
    ? { line: 'health', health: { ...input.declarations.health, memberConditions: input.declarations.health.memberConditions.map((c) => ({ member: c.member, text: c.text.trim().slice(0, 300) })) } }
    : input.declarations;
  const now = ctx.now.toISOString();
  await ctx.db.query(
    'update insure.proposals set declarations = $2, declared_at = $3, consent = $4, cis_acknowledged_at = $3 where id = $1',
    [row.id, JSON.stringify(declarations), now, JSON.stringify({ wording: CONSENT_WORDING_VERSION, truthful: true, dataUse: true, cis: true, at: now, by: buyer.id })]);
  audit(ctx, 'proposal.declared', 'proposal', row.proposal_no, { quoteId: quote.id, wording: CONSENT_WORDING_VERSION });

  const acceptance = assessProposal({
    plan, startDay: String(quote.inputs.startDay ?? istDay(ctx.now)), kycVerified: row.kyc_status === 'verified', sumInsuredPaise: quote.cover_paise,
    members: row.details.members, vehicle: row.details.vehicle ?? null, declarations,
  });
  await ctx.db.query(
    `insert into insure.proposal_decisions(proposal_id, outcome, decided_by_rule, reasons, inputs, quote_id, decided_at) values ($1,$2,$3,$4,$5,$6,$7)`,
    [row.id, acceptance.outcome, acceptance.ruleRef, JSON.stringify(acceptance.reasons), JSON.stringify(acceptance.inputs), quote.id, now]);

  if (acceptance.outcome === 'accepted') {
    row = await moveAsRules(ctx, row, 'accepted', 'Accepted by the new business rules', { referral_reasons: [] });
    audit(ctx, 'proposal.accepted', 'proposal', row.proposal_no, { ruleRef: acceptance.ruleRef, quoteId: quote.id });
    return { outcome: 'accepted' };
  }

  const reasons = acceptance.reasons;
  row = await moveAsRules(ctx, row, 'referred', `Referred: ${reasons.map((r) => r.code).join(', ')}`, { referral_reasons: reasons });
  const due = new Date(ctx.now.getTime() + UNDERWRITING_SLA_HOURS * 3_600_000);
  await asActor(ctx, SALES_RULES, async (inner) => {
    await createTask(inner, {
      type: 'proposal_underwriting', title: `Underwrite application ${row.proposal_no} (${row.plan_name})`, recordType: 'proposal', recordId: row.id,
      recordRef: row.proposal_no, queueRole: 'underwriter', dueAt: due, priority: 2, payload: { reasons: reasons.map((r) => r.code), quoteId: quote.id },
    });
    await notifyParty(inner, { partyId: row.party_id, template: SALES_TPL.referred, recordRef: row.proposal_no,
      vars: { name: row.party_name, plan: row.plan_name, proposal_no: row.proposal_no, due: fmtDay(istDay(due)), link: proposalLink(row.proposal_no) } });
    const underwriters = await inner.db.query<{ id: string }>(
      `select u.id from insure.users u join insure.role_assignments ra on ra.user_id = u.id and ra.role = 'underwriter' and ra.status = 'active'
        where u.active and $1 = any(u.lines) and not exists (select 1 from insure.user_conflicts uc where uc.user_id = u.id and uc.party_id = $2)
        order by u.display_name limit 5`, [row.line, row.party_id]);
    for (const u of underwriters) {
      await notifyUser(inner, { userId: u.id, template: SALES_TPL.staffReferral, recordRef: row.proposal_no,
        vars: { proposal_no: row.proposal_no, plan: row.plan_name, due: fmtDay(istDay(due)), reasons: reasons.map((r) => r.text.en).join(' ') } });
    }
  });
  audit(ctx, 'proposal.referred', 'proposal', row.proposal_no, { ruleRef: acceptance.ruleRef, reasons: reasons.map((r) => r.code), dueAt: due.toISOString() });
  return { outcome: 'referred' };
}

// ------------------------------------------------------------------ cancelling

export async function cancelProposal(ctx: Ctx, proposalNo: string): Promise<void> {
  const { row } = await ownProposal(ctx, proposalNo);
  if (!['quoted', 'accepted', 'payment_failed', 'referred'].includes(row.status)) throw gate(row.status);
  await move(ctx, row, 'cancelled', 'Cancelled by the customer');
  await completeTasks(ctx, row.id, ['proposal_underwriting']);
}

// ------------------------------------------------------------------ the underwriter's decision

export type UnderwritingDecision = { outcome: 'accept' | 'decline'; loadingPercent: number; note: string };

/**
 * An underwriter accepts a referred application, with or without a premium loading, or declines it with a reason
 * the customer is sent. Only a person with the underwriter role can do either (checked here and by the database).
 */
export async function decideProposal(ctx: Ctx, proposalNo: string, input: UnderwritingDecision): Promise<{ status: ProposalStatus; totalPaise: number | null }> {
  const actor = requireRole(ctx.actor, 'underwriter');
  let row = await loadRow(ctx, proposalNo, true);
  if (!row) throw new NotFoundError();
  assertNotConflicted(actor, row.party_id);
  if (row.status !== 'referred') throw new ConflictError({ en: 'This application is not waiting for an underwriting decision.', hi: 'यह आवेदन अंडरराइटिंग निर्णय की प्रतीक्षा में नहीं है।' });
  const note = input.note.trim();
  if (note.length < 20) throw new DomainError('note', 'Write the reason in at least 20 characters. The customer sees it if you decline.');
  const loading = input.outcome === 'accept' ? Math.round(input.loadingPercent) : 0;
  if (!Number.isFinite(loading) || loading < 0 || loading > 100) throw new DomainError('loading', 'A loading is between 0% and 100%.');
  const now = ctx.now.toISOString();

  if (input.outcome === 'decline') {
    await ctx.db.query(
      `insert into insure.proposal_decisions(proposal_id, outcome, decided_by_user, reasons, inputs, note, decided_at) values ($1,'declined',$2,$3,$4,$5,$6)`,
      [row.id, actor.id, JSON.stringify(row.referral_reasons), JSON.stringify({ referral: row.referral_reasons.map((r) => r.code) }), note, now]);
    row = await move(ctx, row, 'declined', note, { decided_by: actor.id });
    await completeTasks(ctx, row.id, ['proposal_underwriting']);
    await notifyParty(ctx, { partyId: row.party_id, template: SALES_TPL.declined, recordRef: row.proposal_no,
      vars: { name: row.party_name, plan: row.plan_name, proposal_no: row.proposal_no, reason: note, link: '/c/grievances' } });
    audit(ctx, 'proposal.declined', 'proposal', row.proposal_no, { by: actor.id }, note);
    return { status: 'declined', totalPaise: null };
  }

  const { plan, ref, validityDays } = await planOf(ctx, row);
  const q = price(plan, row.details, row.options, istDay(ctx.now), loading);
  const quote = await storeQuote(ctx, row.id, q, row.options, ref, validityDays);
  await ctx.db.query(
    `insert into insure.proposal_decisions(proposal_id, outcome, decided_by_user, reasons, inputs, loading_percent, note, quote_id, decided_at)
     values ($1,'accepted',$2,$3,$4,$5,$6,$7,$8)`,
    [row.id, actor.id, JSON.stringify(row.referral_reasons), JSON.stringify({ referral: row.referral_reasons.map((r) => r.code), loadingPercent: loading }), loading, note, quote.id, now]);
  row = await move(ctx, row, 'accepted', `Accepted by underwriter${loading ? ` with a ${loading}% loading` : ''}`, { decided_by: actor.id, loading_percent: loading });
  await completeTasks(ctx, row.id, ['proposal_underwriting']);
  await notifyParty(ctx, { partyId: row.party_id, template: SALES_TPL.accepted, recordRef: row.proposal_no,
    vars: {
      name: row.party_name, plan: row.plan_name, proposal_no: row.proposal_no, premium: money(quote.total_paise), link: proposalLink(row.proposal_no),
      terms: loading ? `It includes a ${loading}% loading because of what you told us.` : 'There is no change to the standard terms.',
      terms_hi: loading ? `आपकी दी गई जानकारी के कारण इसमें ${loading}% लोडिंग शामिल है।` : 'मानक शर्तों में कोई बदलाव नहीं है।',
    } });
  audit(ctx, 'proposal.accepted', 'proposal', row.proposal_no, { by: actor.id, loadingPercent: loading, quoteId: quote.id, totalPaise: quote.total_paise }, note);
  return { status: 'accepted', totalPaise: quote.total_paise };
}

// ------------------------------------------------------------------ paying

export type PayInput = { quoteId: string; method: SalePayMethod; key: string };
export type PayOutcome =
  | { ok: true; receiptNo: string; amountPaise: number; policyNo: string | null }
  | { ok: false; receiptNo: string; amountPaise: number; reason: string };

async function existingAttempt(ctx: Ctx, row: ProposalRow, key: string): Promise<PayOutcome | null> {
  const p = await ctx.db.maybe<{ proposal_id: string; receipt_no: string; amount_paise: number; status: string; failure_reason: string | null }>(
    'select proposal_id::text as proposal_id, receipt_no, amount_paise, status, failure_reason from insure.proposal_payments where idempotency_key = $1', [key]);
  if (!p) return null;
  if (p.proposal_id !== row.id) throw new DomainError('idempotency', { en: 'This payment request was already used for another application.', hi: 'यह भुगतान अनुरोध पहले किसी दूसरे आवेदन के लिए इस्तेमाल हो चुका है।' }, 409);
  if (p.status === 'failed') return { ok: false, receiptNo: p.receipt_no, amountPaise: p.amount_paise, reason: p.failure_reason ?? 'Payment did not go through' };
  if (p.status === 'initiated') throw new ConflictError({ en: 'This payment is still being processed. Refresh in a moment.', hi: 'यह भुगतान अभी प्रोसेस हो रहा है। थोड़ी देर में पेज रीफ़्रेश करें।' });
  const policy = row.policy_id ? await ctx.db.maybe<{ policy_no: string }>('select policy_no from insure.policies where id = $1', [row.policy_id]) : null;
  return { ok: true, receiptNo: p.receipt_no, amountPaise: p.amount_paise, policyNo: policy?.policy_no ?? null };
}

/** One payment attempt against the quote the customer saw. A decline is recorded as a fact, never thrown. */
export async function payProposal(ctx: Ctx, proposalNo: string, input: PayInput): Promise<PayOutcome> {
  let { row } = await ownProposal(ctx, proposalNo);
  if (!PAY_METHODS.includes(input.method)) throw new DomainError('invalid', { en: 'Choose UPI, card or net banking.', hi: 'UPI, कार्ड या नेट बैंकिंग चुनें।' });
  const done = await existingAttempt(ctx, row, input.key);
  if (done) return done;
  if (row.status !== 'accepted' && row.status !== 'payment_failed') throw gate(row.status);
  const quote = await latestQuote(ctx.db, row.id);
  if (!quote || quote.id !== input.quoteId) throw new ConflictError(PRICE_CHANGED);
  if (!quoteIsCurrent(quote, ctx.now)) throw new DomainError('expired', EXPIRED, 409);

  const amount = quote.total_paise;
  const receiptNo = await nextNumber(ctx, 'premium_payment_no_seq', 'RCPT-');
  const payment = await ctx.db.one<{ id: string }>(
    `insert into insure.proposal_payments(proposal_id, quote_id, receipt_no, amount_paise, method, idempotency_key, status, initiated_by, initiated_at)
     values ($1,$2,$3,$4,$5,$6,'initiated',$7,$8) returning id`,
    [row.id, quote.id, receiptNo, amount, input.method, input.key, ctx.actor.id, ctx.now.toISOString()]);
  const toggles = await failureToggles(ctx.db);
  const charge = gatewayCharge({ idempotencyKey: input.key, amountPaise: amount, method: input.method, fail: toggles.payment_gateway_fails === true });
  const refs = { recordRef: row.proposal_no, partyId: row.party_id };

  if (charge.status === 'failed') {
    const reason = charge.reason ?? 'Declined by the bank';
    await ctx.db.query("update insure.proposal_payments set status = 'failed', gateway_ref = $2, failure_reason = $3, completed_at = $4 where id = $1",
      [payment.id, charge.ref, reason, ctx.now.toISOString()]);
    row = await moveAsRules(ctx, row, 'payment_failed', `Payment ${receiptNo} declined: ${reason}`);
    await notifyParty(ctx, { partyId: row.party_id, template: SALES_TPL.paymentFailed, recordRef: row.proposal_no,
      vars: { name: row.party_name, plan: row.plan_name, proposal_no: row.proposal_no, amount: money(amount), reason, link: `${proposalLink(row.proposal_no)}/pay` } });
    emit(ctx, 'proposal.payment.failed', refs, { receiptNo, amountPaise: amount, method: input.method, reason });
    audit(ctx, 'proposal.payment', 'proposal', row.proposal_no, { receiptNo, amountPaise: amount, method: input.method, status: 'failed', reason, quoteId: quote.id });
    return { ok: false, receiptNo, amountPaise: amount, reason };
  }

  await ctx.db.query("update insure.proposal_payments set status = 'success', gateway_ref = $2, completed_at = $3 where id = $1", [payment.id, charge.ref, ctx.now.toISOString()]);
  row = await moveAsRules(ctx, row, 'paid', `Payment ${receiptNo} of ${money(amount)} received`);
  await notifyParty(ctx, { partyId: row.party_id, template: SALES_TPL.paymentReceived, recordRef: row.proposal_no,
    vars: { name: row.party_name, plan: row.plan_name, proposal_no: row.proposal_no, amount: money(amount), receipt_no: receiptNo } });
  emit(ctx, 'proposal.payment.received', refs, { receiptNo, amountPaise: amount, method: input.method, gatewayRef: charge.ref });
  audit(ctx, 'proposal.payment', 'proposal', row.proposal_no, { receiptNo, amountPaise: amount, method: input.method, status: 'success', quoteId: quote.id, gatewayRef: charge.ref });

  const issued = await issue(ctx, row, quote, toggles.issuance_fails === true, true);
  return { ok: true, receiptNo, amountPaise: amount, policyNo: issued };
}

// ------------------------------------------------------------------ issuance

/**
 * Issues the policy for a paid application: a new policy number, cover for a year from the start day, the plan's
 * terms and the quoted premium (with its breakdown, so next year's renewal starts from it), members with their
 * declared conditions, the nominee, and the premium payment that the receipt and 80D documents read. When the
 * issuance rail is down the application stays paid, the customer is told the payment is safe, and a task is raised.
 */
async function issue(ctx: Ctx, row: ProposalRow, quote: QuoteRow, fail: boolean, firstTry: boolean): Promise<string | null> {
  const payment = await ctx.db.one<{ receipt_no: string; amount_paise: number; method: string; gateway_ref: string | null; idempotency_key: string; initiated_by: string; initiated_at: string; completed_at: string }>(
    `select receipt_no, amount_paise, method, gateway_ref, idempotency_key, initiated_by, initiated_at::text as initiated_at, completed_at::text as completed_at
       from insure.proposal_payments where proposal_id = $1 and status = 'success' order by completed_at desc limit 1`, [row.id]);
  if (fail) {
    await asActor(ctx, SALES_RULES, async (inner) => {
      if (firstTry) {
        await notifyParty(inner, { partyId: row.party_id, template: SALES_TPL.issuanceDelayed, recordRef: row.proposal_no,
          vars: { name: row.party_name, amount: money(payment.amount_paise), receipt_no: payment.receipt_no } });
      }
      await createTask(inner, {
        type: 'proposal_issuance', title: `Issue the policy for application ${row.proposal_no} (paid, receipt ${payment.receipt_no})`, recordType: 'proposal',
        recordId: row.id, recordRef: row.proposal_no, queueRole: 'renewal_ops', dueAt: new Date(ctx.now.getTime() + 4 * 3_600_000), priority: 1, payload: { receiptNo: payment.receipt_no },
      });
    });
    emit(ctx, 'proposal.issuance.delayed', { recordRef: row.proposal_no, partyId: row.party_id }, { receiptNo: payment.receipt_no });
    audit(ctx, 'proposal.issuance', 'proposal', row.proposal_no, { status: 'delayed', receiptNo: payment.receipt_no });
    return null;
  }

  const { plan } = await planOf(ctx, row);
  const product = await ctx.db.one<{ wording_version: string; rules: unknown }>('select wording_version, rules from insure.products where code = $1', [row.product_code]);
  const today = istDay(ctx.now);
  const planned = typeof quote.inputs.startDay === 'string' ? quote.inputs.startDay : today;
  const start = planned > today ? planned : today;
  const end = addDays(addYears(start, 1), -1);
  const seq = (await nextNumber(ctx, 'sales_policy_no_seq', '')).trim();
  const policyNo = `${row.line === 'health' ? 'ABHP' : 'ABMP'}-${seq}`;
  const clash = await ctx.db.maybe<{ id: string }>('select id from insure.policies where policy_no = $1', [policyNo]);
  if (clash) throw new ConflictError({ en: `Policy ${policyNo} already exists. Our team will check it.`, hi: `पॉलिसी ${policyNo} पहले से मौजूद है। हमारी टीम इसे जाँचेगी।` });
  const eCard = row.line === 'health' ? `ECARD-${seq}` : null;
  const v = row.details.vehicle ?? null;
  const risk: Record<string, unknown> = {
    planCode: plan.code, cover: plan.cover, proposalNo: row.proposal_no, premium: quote.breakdown, quoteRulesRef: quote.rules_ref,
    ...(v ? { regNo: v.regNo, make: v.make, model: v.model, manufactureYear: v.manufactureYear, cc: v.cc, use: 'private', exShowroomPaise: v.exShowroomPaise,
      thirdPartyPaise: quote.breakdown.thirdPartyPaise ?? null, ...(quote.breakdown.idvPaise ? { idvPaise: quote.breakdown.idvPaise } : {}) } : {}),
  };
  const now = ctx.now.toISOString();
  const policy = await ctx.db.one<{ id: string }>(
    `insert into insure.policies(policy_no, party_id, product_code, line, plan_name, period_start, period_end, first_inception, sum_insured_paise, cumulative_bonus_paise,
                                 ncb_percent, premium_paise, premium_mode, status, is_group, wording_version, add_ons, deductible_paise, copay_percent, risk, e_card_no,
                                 cis_acknowledged_at, financier, issued_at, created_at)
     values ($1,$2,$3,$4,$5,$6,$7,$6,$8,0,$9,$10,'annual','active',false,$11,$12,$13,$14,$15,$16,$17,$18,$19,$19) returning id`,
    [policyNo, row.party_id, row.product_code, row.line, row.plan_name, start, end, quote.cover_paise, quote.ncb_percent, quote.total_paise, product.wording_version,
      row.options.addOns, row.options.deductiblePaise, plan.line === 'health' ? plan.copayPercent : 0, JSON.stringify(risk), eCard, row.cis_acknowledged_at,
      v?.financier ?? null, now]);

  if (row.line === 'health') {
    const rules = withDefaultRules('health', product.rules) as HealthProductRules;
    const conditions = row.declarations?.line === 'health' ? row.declarations.health.memberConditions : [];
    const [sy, sm, sd] = start.split('-').map(Number);
    const waitingUntil = new Date(Date.UTC(sy, sm - 1 + rules.pedWaitingMonths, sd)).toISOString().slice(0, 10);
    const members = row.details.members ?? [];
    for (let i = 0; i < members.length; i += 1) {
      const m = members[i];
      const own = conditions.filter((c) => c.member === i).map((c) => c.text);
      const added = await ctx.db.one<{ id: string }>(
        `insert into insure.insured_members(policy_id, member_no, name, relation, dob, gender, covered_since, pre_existing, active, e_card_no)
         values ($1,$2,$3,$4,$5,$6,$7,$8,true,$9) returning id`,
        [policy.id, `M${i + 1}`, m.name, m.relation, m.dob, m.gender, start, own, `${eCard}-${i + 1}`]);
      for (const text of own) {
        await ctx.db.query(
          `insert into insure.disclosures(member_id, condition, diagnosed_on, declared_at, declared_by, status, waiting_until, note) values ($1,$2,null,$3,$4,'accepted_with_waiting',$5,$6)`,
          [added.id, text, row.declared_at ?? now, row.created_by, waitingUntil, `Declared on application ${row.proposal_no}; accepted by underwriting`]);
      }
    }
  }
  if (row.details.nominee) {
    await ctx.db.query('insert into insure.nominees(policy_id, name, relation, share_percent, created_at) values ($1,$2,$3,100,$4)',
      [policy.id, row.details.nominee.name, row.details.nominee.relation, now]);
  }
  // The premium that bought the policy, where the receipt, the 80D certificate and the payments page read it.
  await ctx.db.query(
    `insert into insure.premium_payments(receipt_no, renewal_id, policy_id, quote_id, amount_paise, method, gateway_ref, idempotency_key, status, initiated_by, initiated_at, completed_at)
     values ($1,null,$2,null,$3,$4,$5,$6,'success',$7,$8,$9)`,
    [payment.receipt_no, policy.id, payment.amount_paise, payment.method, payment.gateway_ref, `sale:${payment.idempotency_key}`, payment.initiated_by, payment.initiated_at, payment.completed_at]);

  await moveAsRules(ctx, row, 'issued', `Issued as ${policyNo}`, { policy_id: policy.id });
  await completeTasks(ctx, row.id, ['proposal_issuance']);
  const freeLookUntil = fmtDay(addDays(today, FREE_LOOK_DAYS));
  await asActor(ctx, SALES_RULES, (inner) => notifyParty(inner, { partyId: row.party_id, template: SALES_TPL.policyIssued, recordRef: policyNo,
    vars: {
      name: row.party_name, plan: row.plan_name, policy_no: policyNo, period: `${fmtDay(start)} to ${fmtDay(end)}`, premium: money(quote.total_paise),
      documents: row.line === 'health' ? 'policy schedule, premium receipt and 80D tax certificate' : 'policy schedule and premium receipt',
      documents_hi: row.line === 'health' ? 'पॉलिसी शेड्यूल, प्रीमियम रसीद और 80D टैक्स सर्टिफिकेट' : 'पॉलिसी शेड्यूल और प्रीमियम रसीद',
      link: `/c/policies/${policyNo}`,
      // Free look applies to health cover, not to motor.
      free_look: row.line === 'health' ? ` Free-look period until ${freeLookUntil}: if the terms do not suit you, you can cancel and the refund is paid within 7 days.` : '',
      free_look_hi: row.line === 'health' ? ` फ़्री-लुक अवधि ${freeLookUntil} तक: अगर शर्तें आपके लिए ठीक नहीं हैं, तो आप रद्द कर सकते हैं और रिफ़ंड 7 दिन में मिलेगा।` : '',
    } }));
  emit(ctx, 'policy.issued', { recordRef: policyNo, policyId: policy.id, partyId: row.party_id }, { proposalNo: row.proposal_no, receiptNo: payment.receipt_no, periodStart: start, periodEnd: end, source: 'new_business' });
  audit(ctx, 'proposal.issuance', 'proposal', row.proposal_no, {
    status: 'issued', policyNo, period: [start, end], premiumPaise: quote.total_paise, coverPaise: quote.cover_paise, quoteId: quote.id, quoteRulesRef: quote.rules_ref,
    configRefs: quote.config_refs, receiptNo: payment.receipt_no,
  });
  return policyNo;
}

/** Tries issuance again for a paid application (the customer's "check again", or a person in operations). */
export async function retryIssuance(ctx: Ctx, proposalNo: string): Promise<{ policyNo: string | null }> {
  let row: ProposalRow | null;
  if (ctx.actor.kind === 'user' && hasRole(ctx.actor, 'policyholder')) {
    row = (await ownProposal(ctx, proposalNo)).row;
  } else {
    requireRole(ctx.actor, 'renewal_ops', 'underwriter');
    row = await loadRow(ctx, proposalNo, true);
    if (!row) throw new NotFoundError();
  }
  if (row.status === 'issued') {
    const p = row.policy_id ? await ctx.db.maybe<{ policy_no: string }>('select policy_no from insure.policies where id = $1', [row.policy_id]) : null;
    return { policyNo: p?.policy_no ?? null };
  }
  if (row.status !== 'paid') throw gate(row.status);
  const quote = await ctx.db.maybe<QuoteRow & { id: string }>(
    `select q.id, q.version, q.options, q.lines, q.breakdown, q.premium_paise, q.tax_rate_percent, q.tax_paise, q.total_paise, q.cover_paise, q.ncb_percent,
            q.loading_percent, q.rules_ref, q.config_refs, q.inputs, q.created_at::text as created_at, q.expires_at::text as expires_at
       from insure.proposal_payments pp join insure.proposal_quotes q on q.id = pp.quote_id
      where pp.proposal_id = $1 and pp.status = 'success' order by pp.completed_at desc limit 1`, [row.id]);
  if (!quote) throw new ConflictError();
  const toggles = await failureToggles(ctx.db);
  const policyNo = await issue(ctx, row, quote, toggles.issuance_fails === true, false);
  return { policyNo };
}

export { PAY_METHODS as SALE_PAY_METHODS };
