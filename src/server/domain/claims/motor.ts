// Motor damage assessment (§6.8, P5/P6): guided capture → guided estimate priced from the parts the customer marked
// → garage estimate compared line by line → within tolerance the repair is authorised automatically, otherwise an
// assessor reviews; above the survey threshold a licensed surveyor reports. Supplementary estimates follow the same
// comparison. The garage is paid after the final invoice and the customer's delivery confirmation. Total loss and
// on-the-spot cash settlement are alternative paths. The guided estimate reads no photos and is never the decision
// of record.

import type { Ctx, Db } from '../../db.ts';
import { DomainError, ForbiddenError, asActor, audit, emit } from '../../db.ts';
import { systemActor } from '../../core/types.ts';
import { formatINR } from '../../core/money.ts';
import { liveConfig, type ClaimThresholds } from '../../config.ts';
import { assertNotConflicted, assertWithinAuthority, requireRole } from '../../policy.ts';
import { DAMAGE_ESTIMATE_REF, guidedDamageEstimate, calculateMotor, compareEstimates, type MotorEstimateLine, type MotorProductRules, type DamageEstimate } from '../../engines/index.ts';
import { withDefaultRules } from '../../engines/product-rules.ts';
import { isPaused } from '../kill-switches.ts';
import { notifyParty, notifyUser } from '../notify.ts';
import { completeTasks, createTask } from '../tasks.ts';
import { CLAIM_SELECT, loadClaim, shortRef, type ClaimRow } from './common.ts';
import { runValidation } from './pipeline.ts';
import { missingMandatory } from './documents.ts';
import { cashOfferIneligibility, cashOfferState, readCashOffer, type CashOfferState } from './cash-offer.ts';
import { approveClaim, recordApproval } from './decisions.ts';
import { allocateSurvey } from './surveys.ts';

export const MOTOR_ACTOR = systemActor('rule:MOTOR-AUTH@2026.11', 'Motor authorisation rules');

type Vehicle = { make: string; model: string; cc: number; manufactureYear: number; idvPaise: number; regNo: string };

async function vehicleOf(ctx: Ctx, claim: ClaimRow): Promise<{ v: Vehicle; rules: MotorProductRules; addOns: string[]; voluntaryDeductiblePaise: number; city: string }> {
  const r = await ctx.db.one<{ risk: Record<string, unknown>; rules: unknown; add_ons: string[]; deductible_paise: number; city: string | null }>(
    'select p.risk, pr.rules, p.add_ons, p.deductible_paise, py.city from insure.policies p join insure.products pr on pr.code = p.product_code join insure.parties py on py.id = p.party_id where p.id = $1', [claim.policy_id]);
  const risk = r.risk;
  return {
    v: { make: String(risk.make ?? 'Maruti'), model: String(risk.model ?? 'Swift'), cc: Number(risk.cc ?? 1200), manufactureYear: Number(risk.manufactureYear ?? 2021), idvPaise: Number(risk.idvPaise ?? 50000000), regNo: String(risk.regNo ?? '') },
    rules: withDefaultRules('motor', r.rules) as MotorProductRules, addOns: r.add_ons, voluntaryDeductiblePaise: r.deductible_paise, city: r.city ?? 'Pune',
  };
}

function vehicleAgeMonths(year: number, now: Date) {
  return Math.max(0, (now.getUTCFullYear() - year) * 12 + now.getUTCMonth());
}

async function nextAssessmentVersion(ctx: Ctx, claimId: string) {
  const r = await ctx.db.maybe<{ v: number }>('select max(version) as v from insure.assessments where claim_id = $1', [claimId]);
  return (r?.v ?? 0) + 1;
}

async function insertAssessment(ctx: Ctx, claim: ClaimRow, kind: string, lines: Array<MotorEstimateLine & { payablePaise?: number; reasonCode?: string | null; clause?: string | null; explanation?: unknown; confidence?: number; comparePaise?: number | null }>, totals: { claimed: number; payable: number }, meta: Record<string, unknown>, author?: { id: string; label: string }) {
  if (['garage_estimate', 'garage_supplementary', 'surveyor', 'assessor', 'settlement'].includes(kind)) {
    await ctx.db.query("update insure.assessments set status = 'superseded' where claim_id = $1 and kind = $2 and status <> 'superseded'", [claim.id, kind]);
  }
  const a = await ctx.db.one<{ id: string }>(
    `insert into insure.assessments(claim_id, version, kind, author, author_label, status, total_claimed_paise, total_payable_paise, meta, created_at)
     values ($1,$2,$3,$4,$5,'submitted',$6,$7,$8,$9) returning id`,
    [claim.id, await nextAssessmentVersion(ctx, claim.id), kind, author?.id ?? ctx.actor.id, author?.label ?? ctx.actor.name, totals.claimed, totals.payable, JSON.stringify(meta), ctx.now.toISOString()]);
  for (const l of lines) {
    const payable = Math.min(l.payablePaise ?? l.claimedPaise, l.claimedPaise);
    await ctx.db.query(
      `insert into insure.assessment_lines(assessment_id, line_no, category, description, part_material, action, quantity, claimed_paise, payable_paise, reason_code, clause, explanation, confidence, review_state, compare_paise)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [a.id, l.lineNo, l.category, l.description, l.material ?? null, l.action ?? null, l.quantity, l.claimedPaise, payable,
        payable < l.claimedPaise ? (l.reasonCode ?? 'DEPRECIATION') : (l.reasonCode ?? null), l.clause ?? null, l.explanation ? JSON.stringify(l.explanation) : null, l.confidence ?? null, 'auto', l.comparePaise ?? null]);
  }
  return a.id;
}

/** After guided capture (C4/P5): the advisory guided estimate from the marked parts, stored for comparison with the garage. */
export async function runGuidedEstimate(outer: Ctx, claimId: string): Promise<DamageEstimate | null> {
  return asActor(outer, systemActor(DAMAGE_ESTIMATE_REF, 'Guided damage estimate'), async (ctx) => {
    const claim = await loadClaim(ctx, claimId);
    const panels = ((claim.draft_data as Record<string, unknown>).panels as Array<{ panel: string; severity: 'minor' | 'moderate' | 'severe' }> | undefined) ?? [];
    if (claim.line !== 'motor' || !panels.length) return null;
    const { v, city } = await vehicleOf(ctx, claim);
    const est = guidedDamageEstimate({ make: v.make, model: v.model, city, panels, vehicleAgeMonths: vehicleAgeMonths(v.manufactureYear, ctx.now) });
    // Where the parts came from: marked by the customer, or suggested from their photos and confirmed (photo-fill.ts).
    const draftInfo = claim.draft_data as { panelsSource?: string; photoFill?: { id?: string } };
    const panelsFrom = { panelsSource: draftInfo.panelsSource === 'photo_suggestion' ? 'photo_suggestion' : 'customer', photoFillId: draftInfo.photoFill?.id ?? null };
    await insertAssessment(ctx, claim, 'ai_estimate', est.lines.map((l) => ({ ...l })), { claimed: est.totalPaise, payable: est.totalPaise }, { modelRef: est.modelRef, advisory: true, ...panelsFrom }, { id: est.modelRef, label: 'Guided damage estimate (advisory)' });
    await ctx.db.query("update insure.claims set repair_stage = coalesce(repair_stage, 'awaiting_estimate') where id = $1", [claimId]);
    // On-the-spot cash option for minor damage (§6.8): offered from the guided estimate when small and clean. An offer the
    // customer already answered is never replaced; when no offer is made, the reason is kept for the customer.
    const draft = claim.draft_data as Record<string, unknown>;
    if (!draft.cashAccepted && !draft.cashDeclined && claim.claim_type === 'own_damage') {
      const t = await liveConfig<ClaimThresholds>('threshold', 'claims', ctx.db);
      const cashMax = Math.min(t.body.stpCapPaise.own_damage ?? 0, 2_500_000);
      const paused = await isPaused(ctx.db, ['claim_stp'], [claim.product_code, claim.region]);
      let reason = cashOfferIneligibility({ estimatePaise: est.totalPaise, capPaise: cashMax, anySevere: panels.some((p) => p.severity === 'severe'), fraudBand: claim.fraud_band, paused });
      let amount = 0;
      if (!reason) {
        const { rules, addOns, voluntaryDeductiblePaise } = await vehicleOf(ctx, claim);
        const calc = calculateMotor({ lines: est.lines, rules, vehicleAgeMonths: vehicleAgeMonths(v.manufactureYear, ctx.now), cc: v.cc, idvPaise: v.idvPaise, addOns, voluntaryDeductiblePaise });
        amount = calc.netPayablePaise;
        reason = cashOfferIneligibility({ estimatePaise: est.totalPaise, capPaise: cashMax, anySevere: false, fraudBand: claim.fraud_band, netPayablePaise: amount, paused });
      }
      if (!reason) {
        await ctx.db.query("update insure.claims set draft_data = (draft_data - 'cashOfferIneligible') || jsonb_build_object('cashOffer', $2::jsonb) where id = $1",
          [claimId, JSON.stringify({ amountPaise: amount, validUntil: new Date(ctx.now.getTime() + 7 * 86400_000).toISOString(), basis: est.modelRef, offeredAt: ctx.now.toISOString() })]);
        emit(ctx, 'claim.cash_offer.made', { claimId, recordRef: claim.claim_no, partyId: claim.party_id }, { amount });
        audit(ctx, 'claim.cash_offer.made', 'claim', claim.claim_no, { amount, estimate: est.totalPaise, modelRef: est.modelRef, capPaise: cashMax });
      } else {
        await ctx.db.query("update insure.claims set draft_data = (draft_data - 'cashOffer') || jsonb_build_object('cashOfferIneligible', $2::jsonb) where id = $1",
          [claimId, JSON.stringify({ reason, estimatePaise: est.totalPaise, at: ctx.now.toISOString() })]);
      }
    }
    emit(ctx, 'claim.guided_estimate', { claimId, recordRef: claim.claim_no, partyId: claim.party_id, partnerIds: [claim.garage_id] }, { total: est.totalPaise });
    return est;
  });
}

async function offerStateFor(ctx: Pick<Ctx, 'db' | 'now'>, claim: ClaimRow): Promise<CashOfferState> {
  const early = claim.status === 'registered' || claim.status === 'documents_pending';
  const missing = early ? await missingMandatory(ctx, claim) : [];
  return cashOfferState({ draft: claim.draft_data, status: claim.status, fraudBand: claim.fraud_band, repairStage: claim.repair_stage, now: ctx.now, missingDocuments: missing.length });
}

function assertOwnClaim(ctx: Ctx, claim: ClaimRow) {
  const a = ctx.actor;
  if (a.kind !== 'user' || a.partyId !== claim.party_id || !a.roles.some((r) => r === 'policyholder' || r === 'member_delegate')) throw new ForbiddenError({ en: 'This claim is not on your account', hi: 'यह क्लेम आपके खाते में नहीं है।' });
}

/**
 * Customer accepts the on-the-spot cash offer and repairs anywhere: approved by the cash rule within the cap and
 * paid to the customer's bank. Any network-garage work on the claim stops.
 */
export async function acceptCashOffer(ctx: Ctx, claimId: string) {
  let claim = await loadClaim(ctx, claimId, { lock: true });
  assertOwnClaim(ctx, claim);
  let state = await offerStateFor(ctx, claim);
  if (state.kind === 'none' || !state.offer) throw new DomainError('state', { en: 'There is no cash offer on this claim', hi: 'इस क्लेम पर नकद निपटान का कोई प्रस्ताव नहीं है।' });
  if (state.kind === 'expired') throw new DomainError('expired', state.reason!);
  if (!state.canAccept) throw new DomainError('state', state.reason ?? { en: 'This offer can no longer be accepted', hi: 'यह प्रस्ताव अब स्वीकार नहीं किया जा सकता।' });
  // Never pay before the cover and risk checks: a claim not yet validated is validated first, then re-checked.
  if (claim.status === 'registered' || claim.status === 'documents_pending') {
    await runValidation(ctx, claimId);
    claim = await loadClaim(ctx, claimId, { lock: true });
    state = await offerStateFor(ctx, claim);
    if (!state.canAccept || !state.offer) throw new DomainError('state', state.reason ?? { en: 'This offer can no longer be accepted', hi: 'यह प्रस्ताव अब स्वीकार नहीं किया जा सकता।' });
  }
  if (await isPaused(ctx.db, ['claim_stp'], [claim.product_code, claim.region])) {
    throw new DomainError('paused', { en: 'Instant cash settlement is paused for now. Your claim continues with a garage, or try again later.', hi: 'तुरंत नकद निपटान अभी रुका हुआ है। आपका क्लेम गैराज के ज़रिए आगे बढ़ेगा, या बाद में फिर कोशिश करें।' });
  }
  const cover = await ctx.db.maybe<{ summary: { overall?: string } }>('select summary from insure.coverage_sheets where claim_id = $1 order by version desc limit 1', [claimId]);
  if (cover?.summary?.overall !== 'pass') throw new DomainError('state', { en: 'Our team needs to check your cover before a cash settlement. Your claim continues on the normal route.', hi: 'नकद निपटान से पहले हमारी टीम को आपका कवर जाँचना होगा। आपका क्लेम सामान्य प्रक्रिया से आगे बढ़ेगा।' });
  const offer = state.offer;
  await ctx.db.query("update insure.claims set draft_data = draft_data || jsonb_build_object('repairMode', 'reimbursement', 'cashAccepted', true, 'cashAcceptedAt', $2::text), garage_id = null where id = $1", [claimId, ctx.now.toISOString()]);
  audit(ctx, 'claim.cash_offer.accepted', 'claim', claim.claim_no, { amount: offer.amountPaise, validUntil: offer.validUntil });
  emit(ctx, 'claim.cash_offer.accepted', { claimId, recordRef: claim.claim_no, partyId: claim.party_id, partnerIds: [claim.garage_id] }, { amount: offer.amountPaise });
  return asActor(ctx, MOTOR_ACTOR, async (inner) => {
    const fresh = await loadClaim(inner, claimId, { lock: true });
    await completeTasks(inner, fresh.id, ['assess_claim', 'estimate_review']);
    return recordApproval(inner, fresh, { amountPaise: offer.amountPaise, rationale: null, ruleRef: 'rule:MOTOR-CASH@2026.11' });
  });
}

/** Customer keeps the network-garage route. The offer is recorded as declined and the claim continues as before. */
export async function declineCashOffer(ctx: Ctx, claimId: string, reason?: string) {
  const claim = await loadClaim(ctx, claimId, { lock: true });
  assertOwnClaim(ctx, claim);
  const state = await offerStateFor(ctx, claim);
  if (!state.offer || !state.canDecline) throw new DomainError('state', state.reason ?? { en: 'There is no open cash offer on this claim', hi: 'इस क्लेम पर नकद निपटान का कोई खुला प्रस्ताव नहीं है।' });
  await ctx.db.query("update insure.claims set draft_data = draft_data || jsonb_build_object('cashDeclined', $2::jsonb) where id = $1",
    [claimId, JSON.stringify({ at: ctx.now.toISOString(), reason: reason?.trim() || null })]);
  audit(ctx, 'claim.cash_offer.declined', 'claim', claim.claim_no, { amount: state.offer.amountPaise }, reason?.trim() || null);
  emit(ctx, 'claim.cash_offer.declined', { claimId, recordRef: claim.claim_no, partyId: claim.party_id }, { amount: state.offer.amountPaise });
}

/** Read for the customer and staff claim pages: the advisory estimate and where the cash offer stands. */
export async function motorOfferView(db: Db, now: Date, claimNo: string, opts: { partyId?: string } = {}) {
  const claim = await db.maybe<ClaimRow>(`${CLAIM_SELECT} where c.claim_no = $1${opts.partyId ? ' and p.party_id = $2' : ''}`, opts.partyId ? [claimNo, opts.partyId] : [claimNo]);
  if (!claim || claim.line !== 'motor') return null;
  const ai = await db.maybe<{ id: string; total_claimed_paise: number; created_at: string; author: string }>(
    "select a.id, a.total_claimed_paise, a.created_at::text, a.author from insure.assessments a where a.claim_id = $1 and a.kind = 'ai_estimate' order by a.version desc limit 1", [claim.id]);
  const aiLines = ai ? await db.query<{ line_no: number; description: string; category: string; action: string | null; claimed_paise: number }>(
    'select line_no, description, category, action, claimed_paise from insure.assessment_lines where assessment_id = $1 order by line_no', [ai.id]) : [];
  const state = await offerStateFor({ db, now }, claim);
  const draft = claim.draft_data as Record<string, unknown>;
  const declined = draft.cashDeclined as { at?: string; reason?: string | null } | undefined;
  return {
    claimId: claim.id, status: claim.status, claimType: claim.claim_type,
    panels: (draft.panels as Array<{ panel: string; severity: string }> | undefined) ?? [],
    // 'photo_suggestion' only when the parts came from a photo suggestion the customer confirmed: screens may then say
    // "Suggested from your photos, confirmed by you". Otherwise the customer marked them.
    panelsSource: draft.panelsSource === 'photo_suggestion' ? 'photo_suggestion' as const : 'customer' as const,
    estimate: ai ? {
      totalPaise: Number(ai.total_claimed_paise), createdAt: ai.created_at,
      lines: aiLines.map((l) => ({ lineNo: l.line_no, description: l.description, category: l.category, action: l.action, amountPaise: Number(l.claimed_paise) })),
    } : null,
    offer: readCashOffer(draft), state,
    acceptedAt: (draft.cashAcceptedAt as string | undefined) ?? null, declinedAt: declined?.at ?? null, declineReason: declined?.reason ?? null,
  };
}

export type MotorOfferView = NonNullable<Awaited<ReturnType<typeof motorOfferView>>>;

/** Claim statuses in which a garage may still send an estimate. */
export const ESTIMATE_OPEN_STATUSES: readonly string[] = ['under_validation', 'under_assessment', 'documents_pending', 'registered'];
/** Repair stages in which a garage may still send an estimate (null: no stage yet, treated as awaiting an estimate). */
export const ESTIMATE_OPEN_STAGES: readonly (string | null)[] = [null, 'awaiting_estimate', 'estimate_submitted'];

/**
 * Whether a garage may (re)submit an estimate: the claim is open and the repair is not yet authorised. Once a repair
 * is authorised, an estimate would set the stage back to 'estimate_submitted' and undo the assessor's authorisation.
 */
export function estimateOpen(claim: { status: string; repairStage: string | null }): boolean {
  return ESTIMATE_OPEN_STATUSES.includes(claim.status) && ESTIMATE_OPEN_STAGES.includes(claim.repairStage ?? null);
}

/** P5: the garage enters its estimate (or a supplementary one). Compared with the guided estimate line by line. */
export async function submitGarageEstimate(ctx: Ctx, claimId: string, input: { lines: MotorEstimateLine[]; supplementary?: boolean; note?: string }) {
  const actor = requireRole(ctx.actor, 'garage');
  const claim = await loadClaim(ctx, claimId, { lock: true });
  if (claim.garage_id !== actor.partnerId) throw new ForbiddenError('This job is not assigned to your garage');
  if (!input.lines.length || input.lines.some((l) => l.claimedPaise <= 0 || !l.description.trim())) throw new DomainError('invalid', 'Every estimate line needs a description and an amount');
  if (!ESTIMATE_OPEN_STATUSES.includes(claim.status)) throw new DomainError('state', 'Estimates can only be submitted while the claim is open');
  if (!estimateOpen({ status: claim.status, repairStage: claim.repair_stage ?? null })) throw new DomainError('state', 'This repair is already authorised. Ask the assessor if the work has changed.');
  const t = await liveConfig<ClaimThresholds>('threshold', 'claims', ctx.db);
  const { v, rules, addOns, voluntaryDeductiblePaise } = await vehicleOf(ctx, claim);
  let ai = await ctx.db.maybe<{ id: string }>("select id from insure.assessments where claim_id = $1 and kind = 'ai_estimate' order by version desc limit 1", [claimId]);
  if (!ai) { await runGuidedEstimate(ctx, claimId); ai = await ctx.db.maybe<{ id: string }>("select id from insure.assessments where claim_id = $1 and kind = 'ai_estimate' order by version desc limit 1", [claimId]); }
  const aiLines = ai ? await ctx.db.query<{ line_no: number; category: MotorEstimateLine['category']; description: string; part_material: MotorEstimateLine['material']; action: MotorEstimateLine['action']; quantity: number; claimed_paise: number }>(
    'select line_no, category, description, part_material, action, quantity, claimed_paise from insure.assessment_lines where assessment_id = $1 order by line_no', [ai.id]) : [];
  const aiEst: MotorEstimateLine[] = aiLines.map((l) => ({ lineNo: l.line_no, category: l.category, description: l.description, material: l.part_material ?? undefined, action: l.action ?? undefined, quantity: Number(l.quantity), claimedPaise: l.claimed_paise }));
  const cmp = compareEstimates(input.lines, aiEst, t.body.estimateTolerancePercent);
  const calc = calculateMotor({ lines: input.lines, rules, vehicleAgeMonths: vehicleAgeMonths(v.manufactureYear, ctx.now), cc: v.cc, idvPaise: v.idvPaise, addOns, voluntaryDeductiblePaise });
  const kind = input.supplementary ? 'garage_supplementary' : 'garage_estimate';
  const assessmentId = await insertAssessment(ctx, claim, kind,
    calc.lines.map((l) => ({ lineNo: l.lineNo, category: l.category as MotorEstimateLine['category'], description: l.description, material: l.material as MotorEstimateLine['material'], action: l.action as MotorEstimateLine['action'], quantity: l.quantity, claimedPaise: l.claimedPaise, payablePaise: l.payablePaise, reasonCode: l.reasonCode, clause: l.clause, explanation: l.explanation, comparePaise: cmp.lines.find((c) => c.lineNo === l.lineNo)?.aiPaise ?? null })),
    { claimed: calc.totals.claimedPaise, payable: calc.netPayablePaise },
    { comparison: cmp, adjustments: calc.adjustments, totalLossSuggested: calc.totalLossSuggested, repairToIdvPercent: calc.repairToIdvPercent, note: input.note ?? null, engine: 'calc:motor-od@2026.11' });
  await ctx.db.query("update insure.claims set repair_stage = 'estimate_submitted', claimed_paise = greatest(coalesce(claimed_paise,0), $2) where id = $1", [claimId, calc.totals.claimedPaise]);
  emit(ctx, 'claim.estimate.submitted', { claimId, recordRef: claim.claim_no, partyId: claim.party_id, partnerIds: [claim.garage_id] }, { kind, total: calc.totals.claimedPaise, variance: cmp.variancePercent, within: cmp.withinTolerance });
  audit(ctx, 'claim.estimate.submitted', 'claim', claim.claim_no, { kind, total: calc.totals.claimedPaise, variancePercent: cmp.variancePercent });
  return routeEstimate(ctx, claimId, assessmentId, { cmp, calc, rules });
}

async function routeEstimate(outer: Ctx, claimId: string, assessmentId: string, x: { cmp: ReturnType<typeof compareEstimates>; calc: ReturnType<typeof calculateMotor>; rules: MotorProductRules }) {
  return asActor(outer, MOTOR_ACTOR, async (ctx) => {
    const claim = await loadClaim(ctx, claimId, { lock: true });
    const t = await liveConfig<ClaimThresholds>('threshold', 'claims', ctx.db);
    const reasons: string[] = [];
    const surveyThreshold = t.body.surveyThresholdPaise ?? x.rules.surveyThresholdPaise ?? 5_000_000;
    if (x.calc.totalLossSuggested) {
      await ctx.db.query("update insure.claims set draft_data = draft_data || '{\"totalLoss\":true}'::jsonb where id = $1", [claimId]);
      reasons.push(`Repair cost is ${x.calc.repairToIdvPercent}% of the insured value: total-loss route proposed`);
    }
    const survey = await ctx.db.maybe("select 1 from insure.surveys where claim_id = $1 and status not in ('declined','withdrawn')", [claimId]);
    if (x.calc.totals.claimedPaise > surveyThreshold && !survey) {
      await allocateSurvey(ctx, claimId);
      reasons.push(`Above ${formatINR(surveyThreshold)}: a licensed surveyor has been appointed`);
    }
    if (!x.cmp.withinTolerance) reasons.push(`Garage estimate differs from the guided estimate by ${x.cmp.variancePercent}% (tolerance ${x.cmp.tolerancePercent}%)`);
    if ((claim.fraud_band ?? 'low') !== 'low') reasons.push('Risk score needs a person');
    if (x.calc.netPayablePaise > (t.body.stpCapPaise.own_damage ?? 0)) reasons.push(`Above the automatic authorisation cap of ${formatINR(t.body.stpCapPaise.own_damage ?? 0)}`);
    if (await isPaused(ctx.db, ['motor_auth', 'claim_stp'], [claim.product_code])) reasons.push('Automatic authorisation is switched off');
    if (claim.status !== 'under_assessment' && claim.status !== 'under_validation') reasons.push(`Claim is ${claim.status.replace(/_/g, ' ')}`);

    if (!reasons.length) {
      await authoriseRepair(ctx, claim, assessmentId, x.calc.netPayablePaise, null);
      return { authorised: true, reasons: [] as string[] };
    }
    await createTask(ctx, { type: 'estimate_review', title: `Review garage estimate on ${claim.claim_no}`, recordType: 'claim', recordId: claim.id, recordRef: claim.claim_no, queueRole: 'motor_assessor', dueAt: new Date(ctx.now.getTime() + 86400_000), priority: 2, payload: { assessmentId, reasons } });
    for (const u of await ctx.db.query<{ id: string }>('select id from insure.users where partner_id = $1', [claim.garage_id])) {
      await notifyUser(ctx, { userId: u.id, template: 'partner.estimate_under_review', vars: { claim_no: claim.claim_no, reasons: reasons.join('; ') }, claimId, recordRef: claim.claim_no });
    }
    return { authorised: false, reasons };
  });
}

async function authoriseRepair(ctx: Ctx, claim: ClaimRow, assessmentId: string, amountPaise: number, rationale: string | null) {
  const isRule = ctx.actor.kind !== 'user';
  const decisionNo = shortRef('DEC');
  await ctx.db.query(
    `insert into insure.decisions(decision_no, claim_id, subject, outcome, amount_paise, claimed_paise, reasons, rationale, decided_by_user, decided_by_rule, authority_level, assessment_id, record_ref, decided_at)
     values ($1,$2,'repair_authorisation','authorised',$3,$4,'[]',$5,$6,$7,$8,$9,$10,$11)`,
    [decisionNo, claim.id, amountPaise, claim.claimed_paise ?? amountPaise, rationale, isRule ? null : ctx.actor.id, isRule ? MOTOR_ACTOR.id : null, isRule ? 'STP' : 'Assessor', assessmentId, claim.claim_no, ctx.now.toISOString()]);
  await ctx.db.query("update insure.assessments set status = 'accepted' where id = $1", [assessmentId]);
  await ctx.db.query("update insure.claims set repair_stage = 'authorised' where id = $1", [claim.id]);
  await completeTasks(ctx, claim.id, ['estimate_review']);
  const share = Math.max(0, (claim.claimed_paise ?? amountPaise) - amountPaise);
  for (const u of await ctx.db.query<{ id: string }>('select id from insure.users where partner_id = $1', [claim.garage_id])) {
    await notifyUser(ctx, { userId: u.id, template: 'partner.repair_authorised', vars: { claim_no: claim.claim_no, amount: formatINR(amountPaise) }, claimId: claim.id, recordRef: claim.claim_no });
  }
  await notifyParty(ctx, { partyId: claim.party_id, template: 'motor.repair_authorised', claimId: claim.id, recordRef: claim.claim_no, vars: { claim_no: claim.claim_no, amount: formatINR(amountPaise), share: formatINR(share) } });
  emit(ctx, 'claim.repair.authorised', { claimId: claim.id, recordRef: claim.claim_no, partyId: claim.party_id, partnerIds: [claim.garage_id] }, { amount: amountPaise, decisionNo, by: isRule ? 'rules' : ctx.actor.name });
  audit(ctx, isRule ? 'decision.repair.rule' : 'decision.repair', 'claim', claim.claim_no, { decisionNo, amount: amountPaise }, rationale);
}

/** Assessor reviews the disagreements (desk or live video) and authorises the repair; their figure is of record. */
export async function assessorAuthorise(ctx: Ctx, claimId: string, input: { lines?: Array<{ lineNo: number; payablePaise: number; reasonCode?: string; clause?: string }>; note: string; mode?: 'desk' | 'video' }) {
  const actor = requireRole(ctx.actor, 'motor_assessor', 'claims_manager');
  if (input.note.trim().length < 10) throw new DomainError('invalid', 'Record what you checked');
  const claim = await loadClaim(ctx, claimId, { lock: true });
  assertNotConflicted(actor, claim.party_id);
  const base = await ctx.db.maybe<{ id: string; meta: Record<string, unknown> }>(
    "select id, meta from insure.assessments where claim_id = $1 and kind in ('surveyor','garage_supplementary','garage_estimate') and status <> 'superseded' order by version desc limit 1", [claimId]);
  if (!base) throw new DomainError('state', 'There is no estimate to authorise');
  const lines = await ctx.db.query<{ line_no: number; category: MotorEstimateLine['category']; description: string; part_material: string | null; action: string | null; quantity: number; claimed_paise: number; payable_paise: number; reason_code: string | null; clause: string | null }>(
    'select line_no, category, description, part_material, action, quantity, claimed_paise, payable_paise, reason_code, clause from insure.assessment_lines where assessment_id = $1 order by line_no', [base.id]);
  const edits = new Map((input.lines ?? []).map((l) => [l.lineNo, l]));
  const out = lines.map((l) => {
    const e = edits.get(l.line_no);
    const payable = e ? Math.min(e.payablePaise, l.claimed_paise) : l.payable_paise;
    if (e && payable < l.payable_paise && !e.reasonCode) throw new DomainError('invalid', `Line ${l.line_no}: choose a reason code for the reduction`);
    return { lineNo: l.line_no, category: l.category, description: l.description, material: (l.part_material ?? undefined) as MotorEstimateLine['material'], action: (l.action ?? undefined) as MotorEstimateLine['action'], quantity: Number(l.quantity), claimedPaise: l.claimed_paise, payablePaise: payable, reasonCode: e?.reasonCode ?? l.reason_code, clause: e?.clause ?? l.clause };
  });
  const adjustments = ((base.meta.adjustments as Array<{ amountPaise: number }> | undefined) ?? []).reduce((s, a) => s + a.amountPaise, 0);
  const payable = Math.max(0, out.reduce((s, l) => s + l.payablePaise, 0) - Math.abs(adjustments));
  assertWithinAuthority(actor, payable);
  const id = await insertAssessment(ctx, claim, 'assessor', out, { claimed: out.reduce((s, l) => s + l.claimedPaise, 0), payable }, { basedOn: base.id, mode: input.mode ?? 'desk', adjustments: base.meta.adjustments ?? [] });
  await authoriseRepair(ctx, claim, id, payable, input.note);
  return { payablePaise: payable };
}

export async function updateRepairStage(ctx: Ctx, claimId: string, stage: 'in_repair' | 'ready', readyDate?: string) {
  const actor = requireRole(ctx.actor, 'garage');
  const claim = await loadClaim(ctx, claimId);
  if (claim.garage_id !== actor.partnerId) throw new ForbiddenError();
  const order = ['awaiting_estimate', 'estimate_submitted', 'authorised', 'in_repair', 'ready', 'delivered'];
  if (order.indexOf(stage) <= order.indexOf(claim.repair_stage ?? 'awaiting_estimate') || (stage === 'in_repair' && claim.repair_stage !== 'authorised')) {
    throw new DomainError('state', stage === 'in_repair' ? 'Repairs can start once they are authorised' : 'Milestones move forward only');
  }
  await ctx.db.query('update insure.claims set repair_stage = $2, ready_date = coalesce($3::date, ready_date) where id = $1', [claimId, stage, readyDate ?? null]);
  await notifyParty(ctx, { partyId: claim.party_id, template: stage === 'ready' ? 'motor.ready' : 'motor.in_repair', claimId, recordRef: claim.claim_no, vars: { claim_no: claim.claim_no, ready_date: readyDate ?? '' } });
  emit(ctx, `claim.repair.${stage}`, { claimId, recordRef: claim.claim_no, partyId: claim.party_id, partnerIds: [claim.garage_id] }, { readyDate });
}

/** P6: final invoice. Settlement = authorised payable capped at the invoice; approved by the rules within tolerance. */
export async function submitFinalInvoice(ctx: Ctx, claimId: string, input: { invoiceNo: string; invoicePaise: number }) {
  const actor = requireRole(ctx.actor, 'garage');
  const claim = await loadClaim(ctx, claimId, { lock: true });
  if (claim.garage_id !== actor.partnerId) throw new ForbiddenError();
  if (!['authorised', 'in_repair', 'ready'].includes(claim.repair_stage ?? '')) throw new DomainError('state', 'The invoice follows an authorised repair');
  if (!input.invoiceNo.trim() || input.invoicePaise <= 0) throw new DomainError('invalid', 'Enter the invoice number and total');
  const auth = await ctx.db.one<{ amount_paise: number; assessment_id: string }>(
    "select amount_paise, assessment_id from insure.decisions where claim_id = $1 and subject = 'repair_authorisation' order by decided_at desc limit 1", [claimId]);
  await ctx.db.query("update insure.claims set draft_data = draft_data || jsonb_build_object('invoiceNo', $2::text, 'invoicePaise', $3::bigint) where id = $1", [claimId, input.invoiceNo, input.invoicePaise]);
  const t = await liveConfig<ClaimThresholds>('threshold', 'claims', ctx.db);
  const payable = Math.min(auth.amount_paise, input.invoicePaise);
  emit(ctx, 'claim.invoice.submitted', { claimId, recordRef: claim.claim_no, partyId: claim.party_id, partnerIds: [claim.garage_id] }, { invoiceNo: input.invoiceNo, total: input.invoicePaise });
  if (input.invoicePaise > auth.amount_paise * (1 + t.body.estimateTolerancePercent / 100) + 500_000) {
    await createTask(ctx, { type: 'estimate_review', title: `Invoice above authorisation on ${claim.claim_no}`, recordType: 'claim', recordId: claimId, recordRef: claim.claim_no, queueRole: 'motor_assessor', dueAt: new Date(ctx.now.getTime() + 86400_000), priority: 2 });
    return { approved: false, payablePaise: payable, reason: 'Invoice is above the authorised amount. An assessor will review the difference' };
  }
  return asActor(ctx, MOTOR_ACTOR, async (inner) => {
    const fresh = await loadClaim(inner, claimId, { lock: true });
    await inner.db.query("update insure.assessments set status = 'accepted' where id = $1", [auth.assessment_id]);
    const res = await recordApproval(inner, fresh, { amountPaise: payable, rationale: null, ruleRef: MOTOR_ACTOR.id, configVersions: { thresholds: t.ref } });
    return { approved: true, payablePaise: payable, decisionNo: res.decisionNo };
  });
}

/** Customer confirms delivery (and rates the repair): unlocks payment to the garage. */
export async function confirmDelivery(ctx: Ctx, claimId: string, input: { satisfied: boolean; comment?: string }) {
  const claim = await loadClaim(ctx, claimId, { lock: true });
  if (ctx.actor.kind !== 'user' || (ctx.actor.partyId !== claim.party_id && !ctx.actor.roles.includes('member_delegate'))) throw new ForbiddenError();
  if (claim.repair_stage !== 'ready') throw new DomainError('state', 'The garage has not marked the vehicle ready yet');
  await ctx.db.query("update insure.claims set repair_stage = 'delivered', delivery_confirmed_at = $2 where id = $1", [claimId, ctx.now.toISOString()]);
  if (!input.satisfied) {
    await createTask(ctx, { type: 'repair_complaint', title: `Customer not satisfied with repair on ${claim.claim_no}`, recordType: 'claim', recordId: claimId, recordRef: claim.claim_no, queueRole: 'motor_assessor', dueAt: new Date(ctx.now.getTime() + 2 * 86400_000), priority: 2, payload: { comment: input.comment ?? '' } });
  }
  emit(ctx, 'claim.repair.delivered', { claimId, recordRef: claim.claim_no, partyId: claim.party_id, partnerIds: [claim.garage_id] }, { satisfied: input.satisfied });
  audit(ctx, 'claim.delivery.confirmed', 'claim', claim.claim_no, { satisfied: input.satisfied }, input.comment ?? null);
}

/** Total loss: IDV less compulsory deductible and salvage, paid per the financier's interest. Needs authority. */
export async function settleTotalLoss(ctx: Ctx, claimId: string, input: { salvagePaise: number; note: string }) {
  const actor = requireRole(ctx.actor, 'motor_assessor', 'claims_manager', 'senior_processor');
  const claim = await loadClaim(ctx, claimId, { lock: true });
  const { v, rules } = await vehicleOf(ctx, claim);
  const deductible = v.cc > 1500 ? rules.compulsoryDeductiblePaise.above1500cc : rules.compulsoryDeductiblePaise.upTo1500cc;
  const amount = Math.max(0, v.idvPaise - deductible - Math.max(0, input.salvagePaise));
  await ctx.db.query("update insure.claims set draft_data = draft_data || '{\"totalLoss\":true}'::jsonb where id = $1", [claimId]);
  await insertAssessment(ctx, claim, 'assessor', [
    { lineNo: 1, category: 'part', description: 'Insured declared value (total loss)', quantity: 1, claimedPaise: v.idvPaise, payablePaise: v.idvPaise },
    { lineNo: 2, category: 'labour', description: 'Compulsory deductible', quantity: 1, claimedPaise: deductible, payablePaise: 0, reasonCode: 'DEDUCTIBLE', clause: 'IMT compulsory deductible' },
    { lineNo: 3, category: 'labour', description: 'Salvage retained by customer', quantity: 1, claimedPaise: Math.max(0, input.salvagePaise), payablePaise: 0, reasonCode: 'SALVAGE', clause: 'Total loss: salvage' },
  ], { claimed: v.idvPaise, payable: amount }, { totalLoss: true, steps: ['Registration cancellation with RTO', 'Salvage disposal', 'Financier no-objection'] });
  audit(ctx, 'claim.total_loss.proposed', 'claim', claim.claim_no, { idv: v.idvPaise, salvage: input.salvagePaise, amount }, input.note);
  void actor;
  return approveClaim(ctx, claimId, { rationale: input.note, amountPaise: amount });
}
