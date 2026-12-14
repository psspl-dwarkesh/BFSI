// Cashless health track (§6.9, P2/P3, O7): hospital pre-authorisation with a 1-hour regulatory clock (escalation at
// 45 minutes), enhancement, and discharge authorisation within 3 hours — hospital charges beyond that are booked
// to the insurer as breach cost. Standard procedures within package are authorised automatically; everything else
// goes to a medical officer with the reasons highlighted. Automation never denies.

import type { Ctx } from '../../db.ts';
import { DomainError, ForbiddenError, asActor, audit, emit } from '../../db.ts';
import { hasRole, systemActor } from '../../core/types.ts';
import { formatINR } from '../../core/money.ts';
import { liveConfig, type ClaimThresholds } from '../../config.ts';
import { assertMakerChecker, assertNotConflicted, assertWithinAuthority, requireRole } from '../../policy.ts';
import type { HealthProductRules } from '../../engines/index.ts';
import { withDefaultRules } from '../../engines/product-rules.ts';
import { isPaused } from '../kill-switches.ts';
import { notifyParty, notifyUser } from '../notify.ts';
import { completeTasks, createTask } from '../tasks.ts';
import { loadClaim, moveClaim, nextNumber, post, shortRef, slaMinutes, type ClaimRow } from './common.ts';
import { createDraft, saveDraft, submitClaim } from './intake.ts';
import { adjudicateBill, runCoverage, runFraud } from './pipeline.ts';
import { billLineFacts, saveHospitalBillLines } from './bill-entry.ts';
import { toEngineLines, type BillLineInput } from './bill-lines.ts';
import { recordApproval } from './decisions.ts';

export const PREAUTH_ACTOR = systemActor('rule:PREAUTH@2026.11', 'Pre-authorisation rules');

type PreauthRow = {
  id: string; request_no: string; claim_id: string; hospital_id: string; kind: 'initial' | 'enhancement' | 'discharge'; diagnosis: string; procedure_code: string | null;
  room_category: string | null; expected_days: number | null; estimate_paise: number; status: string; approved_paise: number | null; requested_by: string;
  requested_at: string; due_at: string; escalate_at: string; reasons: Array<{ text: string }>;
};

async function hospitalUsers(ctx: Ctx, hospitalId: string) {
  return ctx.db.query<{ id: string }>('select id from insure.users where partner_id = $1 and active', [hospitalId]);
}

/** The promise clock for each request kind, as named in the `sla`/`regulatory` config. */
export function requestClock(kind: string): 'cashless_initial' | 'preauth_review' | 'discharge' {
  if (kind === 'discharge') return 'discharge';
  return kind === 'enhancement' ? 'preauth_review' : 'cashless_initial';
}

async function rulesFor(ctx: Ctx, claim: ClaimRow): Promise<HealthProductRules> {
  const r = await ctx.db.one<{ rules: unknown }>('select pr.rules from insure.products pr where pr.code = $1', [claim.product_code]);
  return withDefaultRules('health', r.rules) as HealthProductRules;
}

async function authorisedSoFar(ctx: Ctx, claimId: string): Promise<number> {
  const r = await ctx.db.one<{ total: number }>(
    "select coalesce(max(approved_paise) filter (where kind = 'initial'),0) + coalesce(sum(approved_paise) filter (where kind = 'enhancement'),0) as total from insure.preauth_requests where claim_id = $1 and status = 'approved'", [claimId]);
  return Number(r.total);
}

/** P2: the hospital raises a pre-authorisation. Creates and registers the cashless claim, then runs the rules. */
export async function requestPreauth(ctx: Ctx, input: {
  policyId: string; memberId: string; diagnosis: string; diagnosisCode?: string; procedureCode?: string; procedureName?: string; treatmentPlan: string;
  roomCategory: string; expectedDays: number; estimatePaise: number; admissionAt?: string; emergency?: boolean;
}) {
  const actor = requireRole(ctx.actor, 'hospital_desk', 'tpa');
  if (!actor.partnerId) throw new ForbiddenError('Your login is not linked to a hospital');
  const hospital = await ctx.db.one<{ cashless_status: string; empanelment_status: string; name: string }>('select cashless_status, empanelment_status, name from insure.partners where id = $1', [actor.partnerId]);
  if (hospital.empanelment_status !== 'active' || hospital.cashless_status !== 'live') throw new DomainError('network', 'Cashless is suspended for this hospital. The patient can still claim reimbursement.');
  if (input.estimatePaise <= 0 || input.expectedDays < 1) throw new DomainError('invalid', 'Enter the estimate and the expected length of stay');
  if (input.diagnosis.trim().length < 3 || input.treatmentPlan.trim().length < 5) throw new DomainError('invalid', 'Enter the diagnosis and the planned treatment');
  const member = await ctx.db.maybe('select 1 from insure.insured_members where id = $1 and policy_id = $2 and active', [input.memberId, input.policyId]);
  if (!member) throw new DomainError('invalid', 'This patient is not an insured member of that policy');

  const { claimId } = await createDraft(ctx, { policyId: input.policyId, claimType: 'cashless', memberId: input.memberId, cause: input.procedureCode ? 'planned_procedure' : 'illness', emergency: input.emergency, channel: 'hospital', hospitalId: actor.partnerId });
  await saveDraft(ctx, claimId, {
    incidentAt: input.admissionAt ?? ctx.now.toISOString(), claimedPaise: input.estimatePaise, diagnosis: input.diagnosis, admissionDate: (input.admissionAt ?? ctx.now.toISOString()).slice(0, 10),
    description: `Cashless request from ${hospital.name}: ${input.treatmentPlan}`, memberId: input.memberId, hospitalId: actor.partnerId,
  });
  await ctx.db.query("update insure.claims set draft_data = draft_data || $2::jsonb where id = $1",
    [claimId, JSON.stringify({ procedureCode: input.procedureCode ?? null, losDays: input.expectedDays, roomCategory: input.roomCategory, diagnosisCode: input.diagnosisCode ?? null })]);
  const { claimNo } = await submitClaim(ctx, claimId);
  const req = await insertRequest(ctx, claimId, actor.partnerId, 'initial', input);
  const decision = await autoAdjudicate(ctx, req.id);
  return { claimId, claimNo, requestNo: req.requestNo, dueAt: req.dueAt.toISOString(), ...decision };
}

export type InsuredLookup = {
  ref: string; policyNo: string; planName: string; holder: string; matchedMemberId: string | null;
  members: Array<{ id: string; name: string; relation: string; age: number }>;
  packages: Array<{ code: string; name: string; ratePaise: number; normalStayDays: number }>;
};

function ageOn(dob: string, at: Date): number {
  const [y, m, d] = dob.slice(0, 10).split('-').map(Number);
  const month = at.getUTCMonth() + 1;
  return at.getUTCFullYear() - y - (month < m || (month === m && at.getUTCDate() < d) ? 1 : 0);
}

/**
 * Resolves the patient's e-card (member or policy) or policy number to an active health policy. Exact match only:
 * a hospital desk cannot browse or search members. Possession of the number on the patient's card is the authority.
 */
async function lookupInsured(ctx: Ctx, ref: string): Promise<InsuredLookup & { policyId: string }> {
  const actor = requireRole(ctx.actor, 'hospital_desk', 'tpa');
  if (!actor.partnerId) throw new ForbiddenError('Your login is not linked to a hospital');
  const hospital = await ctx.db.one<{ cashless_status: string; empanelment_status: string }>(
    'select cashless_status, empanelment_status from insure.partners where id = $1', [actor.partnerId]);
  if (hospital.empanelment_status !== 'active' || hospital.cashless_status !== 'live') {
    throw new DomainError('network', 'Cashless is suspended for this hospital. The patient can still claim reimbursement.');
  }
  const key = ref.trim().toUpperCase();
  if (key.length < 4) throw new DomainError('invalid', "Enter the e-card or policy number on the patient's card.");
  const member = await ctx.db.maybe<{ id: string; policy_id: string }>(
    'select id, policy_id from insure.insured_members where upper(e_card_no) = $1 and active limit 1', [key]);
  const policy = await ctx.db.maybe<{ id: string; policy_no: string; plan_name: string; product_code: string; line: string; status: string; holder: string }>(
    `select p.id, p.policy_no, p.plan_name, p.product_code, p.line, p.status, pa.name as holder
       from insure.policies p join insure.parties pa on pa.id = p.party_id
      where ${member ? 'p.id = $1' : '(upper(p.policy_no) = $1 or upper(p.e_card_no) = $1)'} limit 1`,
    [member ? member.policy_id : key]);
  if (!policy) throw new DomainError('not_found', 'No policy matches that number. Check the e-card and try again.');
  if (policy.line !== 'health') throw new DomainError('invalid', 'That is not a health policy. Cashless here covers hospital treatment only.');
  if (policy.status !== 'active') {
    throw new DomainError('state', 'This policy is not in force, so cashless cannot be authorised. The patient can still claim reimbursement.');
  }
  const members = await ctx.db.query<{ id: string; name: string; relation: string; dob: string }>(
    'select id, name, relation, dob::text as dob from insure.insured_members where policy_id = $1 and active order by member_no', [policy.id]);
  if (!members.length) throw new DomainError('not_found', 'No insured members are recorded on this policy. Ask the patient to call us, or claim reimbursement after discharge.');
  const product = await ctx.db.one<{ rules: unknown }>('select rules from insure.products where code = $1', [policy.product_code]);
  const rules = withDefaultRules('health', product.rules) as HealthProductRules;
  return {
    ref: key, policyId: policy.id, policyNo: policy.policy_no, planName: policy.plan_name, holder: policy.holder, matchedMemberId: member?.id ?? null,
    members: members.map((m) => ({ id: m.id, name: m.name, relation: m.relation, age: ageOn(m.dob, ctx.now) })),
    packages: Object.entries(rules.packages ?? {}).map(([code, p]) => ({ code, name: p.name, ratePaise: p.ratePaise, normalStayDays: p.normalStayDays })),
  };
}

/** P2: the hospital desk finds the patient from their card before raising a cashless request. Every look-up is recorded. */
export async function findInsuredForCashless(ctx: Ctx, ref: string): Promise<InsuredLookup> {
  const f = await lookupInsured(ctx, ref);
  audit(ctx, 'preauth.member_lookup', 'policy', f.policyNo, { by: f.matchedMemberId ? 'member_e_card' : 'policy_number' });
  return { ref: f.ref, policyNo: f.policyNo, planName: f.planName, holder: f.holder, matchedMemberId: f.matchedMemberId, members: f.members, packages: f.packages };
}

/** P2: raise a cashless request for a patient identified by the number on their card. The patient must be on that policy. */
export async function requestPreauthForCard(ctx: Ctx, input: {
  ref: string; memberId: string; diagnosis: string; procedureCode?: string; treatmentPlan: string; roomCategory: string;
  expectedDays: number; estimatePaise: number; emergency?: boolean;
}) {
  const found = await lookupInsured(ctx, input.ref);
  if (!found.members.some((m) => m.id === input.memberId)) throw new DomainError('invalid', 'Choose the patient from this policy.');
  const pkg = input.procedureCode ? found.packages.find((p) => p.code === input.procedureCode) : undefined;
  if (input.procedureCode && !pkg) throw new DomainError('invalid', 'Choose a procedure from the list, or choose other treatment.');
  return requestPreauth(ctx, {
    policyId: found.policyId, memberId: input.memberId, diagnosis: input.diagnosis, procedureCode: pkg?.code, procedureName: pkg?.name,
    treatmentPlan: input.treatmentPlan, roomCategory: input.roomCategory, expectedDays: input.expectedDays, estimatePaise: input.estimatePaise,
    emergency: input.emergency,
  });
}

async function insertRequest(ctx: Ctx, claimId: string, hospitalId: string, kind: 'initial' | 'enhancement' | 'discharge', input: { diagnosis: string; diagnosisCode?: string; procedureCode?: string; procedureName?: string; treatmentPlan?: string; roomCategory?: string; expectedDays?: number; estimatePaise: number; packagePaise?: number | null; note?: string }) {
  const sla = await slaMinutes(ctx, requestClock(kind));
  const requestNo = await nextNumber(ctx, 'preauth_no_seq', 'PA-');
  const due = new Date(ctx.now.getTime() + sla.minutes * 60_000);
  const escalate = new Date(ctx.now.getTime() + (sla.escalateAt ?? Math.round(sla.minutes * 0.75)) * 60_000);
  const row = await ctx.db.one<{ id: string }>(
    `insert into insure.preauth_requests(request_no, claim_id, hospital_id, kind, diagnosis, diagnosis_code, procedure_code, procedure_name, treatment_plan, room_category, expected_days, estimate_paise, package_paise, requested_by, requested_at, due_at, escalate_at, note)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) returning id`,
    [requestNo, claimId, hospitalId, kind, input.diagnosis, input.diagnosisCode ?? null, input.procedureCode ?? null, input.procedureName ?? null, input.treatmentPlan ?? null,
      input.roomCategory ?? null, input.expectedDays ?? null, input.estimatePaise, input.packagePaise ?? null, ctx.actor.id, ctx.now.toISOString(), due.toISOString(), escalate.toISOString(), input.note ?? null]);
  const claim = await loadClaim(ctx, claimId);
  emit(ctx, `preauth.${kind}.requested`, { claimId, recordRef: claim.claim_no, partyId: claim.party_id, partnerIds: [hospitalId] }, { requestNo, estimate: input.estimatePaise, dueAt: due.toISOString() });
  audit(ctx, 'preauth.requested', 'claim', claim.claim_no, { requestNo, kind, estimate: input.estimatePaise });
  return { id: row.id, requestNo, dueAt: due };
}

/**
 * Rules pass: eligibility and coverage, diagnosis–procedure match, cost within package, stay within norms, fraud
 * band low, amount under the cashless STP cap, kill switch off. All pass → authorised by rule. Otherwise → MO.
 */
async function autoAdjudicate(outer: Ctx, requestId: string) {
  return asActor(outer, PREAUTH_ACTOR, async (ctx) => {
    const req = await ctx.db.one<PreauthRow>('select * from insure.preauth_requests where id = $1 for update', [requestId]);
    let claim = await loadClaim(ctx, req.claim_id, { lock: true });
    if (claim.status === 'registered') claim = await moveClaim(ctx, claim, 'under_validation', `Pre-authorisation ${req.request_no} received`);
    const rules = await rulesFor(ctx, claim);
    const t = await liveConfig<ClaimThresholds>('threshold', 'claims', ctx.db);
    const reasons: Array<{ code: string; text: string }> = [];
    let approvedPaise = req.estimate_paise;
    let customerShare = 0;

    if (req.kind !== 'discharge') {
      const coverage = await runCoverage(ctx, claim);
      if (coverage.overall !== 'pass') reasons.push(...coverage.results.filter((r) => r.result !== 'pass').map((r) => ({ code: r.ruleId, text: `${r.name}: ${r.explanation}` })));
      const pkg = req.procedure_code ? rules.packages?.[req.procedure_code] : undefined;
      if (req.kind === 'initial') {
        if (!pkg) reasons.push({ code: 'NO_PACKAGE', text: 'No agreed package for this procedure: needs medical review of the tariff' });
        else {
          if (req.estimate_paise > pkg.ratePaise) reasons.push({ code: 'ABOVE_PACKAGE', text: `Estimate ${formatINR(req.estimate_paise)} is above the agreed package ${formatINR(pkg.ratePaise)}` });
          if ((req.expected_days ?? 0) > pkg.normalStayDays + 1) reasons.push({ code: 'LOS_NORM', text: `Expected stay ${req.expected_days} days vs norm ${pkg.normalStayDays}` });
          approvedPaise = Math.min(req.estimate_paise, pkg.ratePaise);
        }
      } else {
        reasons.push({ code: 'ENHANCEMENT', text: 'Enhancements are reviewed by a medical officer against the clinical update' });
      }
      const fraud = await runFraud(ctx, claim);
      if (fraud.band !== 'low') reasons.push({ code: 'FRAUD_BAND', text: `Risk score ${fraud.score} (${fraud.band}), reviewed by a person` });
      const cap = t.body.stpCapPaise.cashless ?? 0;
      if (approvedPaise > cap) reasons.push({ code: 'ABOVE_STP_CAP', text: `Above the automatic authorisation cap of ${formatINR(cap)}` });
      const policy = await ctx.db.one<{ copay_percent: number; sum_insured_paise: number; cumulative_bonus_paise: number }>('select copay_percent, sum_insured_paise, cumulative_bonus_paise from insure.policies where id = $1', [claim.policy_id]);
      customerShare = Math.round((approvedPaise * policy.copay_percent) / 100);
      approvedPaise = Math.min(approvedPaise - customerShare, coverage.availableSumInsuredPaise);
    } else {
      // Discharge: line-level adjudication of the itemised final bill the hospital entered, against what was authorised.
      const draft = claim.draft_data as Record<string, unknown>;
      const roomRent = Number(draft.roomRentPerDayPaise ?? 0);
      const facts = await billLineFacts(ctx.db, claim);
      if (!facts.breakup?.lines.length) {
        approvedPaise = 0;
        reasons.push({ code: 'NO_BILL_LINES', text: 'The final bill has no itemised lines. A medical officer or processor enters them from the bill before settlement' });
      } else {
        const bill = await adjudicateBill(ctx, claim, toEngineLines(facts.breakup), { roomCategory: String(draft.roomCategory ?? req.room_category ?? 'single_private'), roomRentPerDayPaise: roomRent, diagnosis: req.diagnosis, kind: 'settlement' });
        approvedPaise = bill.netPayablePaise;
        customerShare = Math.max(0, req.estimate_paise - bill.netPayablePaise);
        const authorised = await authorisedSoFar(ctx, claim.id);
        if (approvedPaise > authorised * 1.1) reasons.push({ code: 'ABOVE_AUTHORISED', text: `Payable ${formatINR(approvedPaise)} exceeds the authorised ${formatINR(authorised)} by more than 10%` });
        if (bill.flaggedCount > 0) reasons.push({ code: 'LOW_CONFIDENCE_LINES', text: `${bill.flaggedCount} bill line(s) need confirmation` });
        for (const m of facts.mismatches) reasons.push({ code: `BILL_${m.code}`, text: m.text });
        if (!facts.stp.ok && facts.stp.reason) reasons.push({ code: facts.stp.code ?? 'BILL_LINES', text: facts.stp.reason });
      }
      const openAlert = await ctx.db.maybe("select 1 from insure.fraud_alerts where claim_id = $1 and status = 'open'", [claim.id]);
      if (openAlert) reasons.push({ code: 'OPEN_ALERT', text: 'Open fraud alert on this claim' });
    }
    if (await isPaused(ctx.db, ['preauth_auto', 'claim_stp'], [claim.product_code])) reasons.push({ code: 'KILL_SWITCH', text: 'Automatic authorisation is switched off: every request goes to a medical officer' });

    if (reasons.length === 0) {
      return authorise(ctx, req, claim, Math.max(0, approvedPaise), customerShare, null);
    }
    await ctx.db.query("update insure.preauth_requests set status = 'referred', reasons = $2 where id = $1", [req.id, JSON.stringify(reasons)]);
    if (claim.status === 'under_validation') claim = await moveClaim(ctx, claim, 'under_assessment', `Referred to a medical officer (${reasons.length} reason${reasons.length > 1 ? 's' : ''})`);
    await ctx.db.query("update insure.claims set lane = coalesce(lane, 'standard') where id = $1", [claim.id]);
    await createTask(ctx, { type: 'preauth_review', title: `${req.kind === 'discharge' ? 'Discharge' : req.kind === 'enhancement' ? 'Enhancement' : 'Pre-auth'} ${req.request_no} on ${claim.claim_no}`, recordType: 'preauth', recordId: req.id, recordRef: req.request_no, queueRole: 'medical_officer', dueAt: new Date(req.due_at), priority: 1, payload: { claimId: claim.id, suggestedPaise: approvedPaise, customerShare } });
    emit(ctx, 'preauth.referred', { claimId: claim.id, recordRef: claim.claim_no, partyId: claim.party_id, partnerIds: [req.hospital_id] }, { requestNo: req.request_no, reasons: reasons.map((r) => r.text) });
    return { status: 'referred' as const, reasons };
  });
}

async function authorise(ctx: Ctx, req: PreauthRow, claim: ClaimRow, approvedPaise: number, customerShare: number, rationale: string | null) {
  const isRule = ctx.actor.kind !== 'user';
  const lateMs = ctx.now.getTime() - Date.parse(req.due_at);
  let breach = 0;
  if (req.kind === 'discharge' && lateMs > 0) {
    // Hospital charges beyond 3 hours are borne by the insurer: one room-day per started 24 hours, minimum one hour's rent.
    const roomRent = Number((claim.draft_data as Record<string, unknown>).roomRentPerDayPaise ?? 450000);
    breach = Math.max(Math.round(roomRent / 24), Math.ceil(lateMs / 3600_000) * Math.round(roomRent / 24));
  }
  if (req.kind === 'discharge') {
    // Final authorisation: the claim decision of record. Payment to the hospital follows document verification.
    if (claim.status === 'under_validation' || claim.status === 'under_assessment') {
      const res = await recordApproval(ctx, claim, { amountPaise: approvedPaise, rationale, ruleRef: isRule ? PREAUTH_ACTOR.id : undefined, configVersions: {} });
      await ctx.db.query("update insure.preauth_requests set status = 'approved', approved_paise = $2, customer_share_paise = $3, decided_at = $4, breach_cost_paise = $5, decision_id = (select id from insure.decisions where decision_no = $6) where id = $1",
        [req.id, approvedPaise, customerShare, ctx.now.toISOString(), breach, res.decisionNo]);
    }
  } else {
    const decisionNo = shortRef('DEC');
    const d = await ctx.db.one<{ id: string }>(
      `insert into insure.decisions(decision_no, claim_id, subject, outcome, amount_paise, claimed_paise, reasons, rationale, decided_by_user, decided_by_rule, authority_level, record_ref, decided_at)
       values ($1,$2,$3,'authorised',$4,$5,'[]',$6,$7,$8,$9,$10,$11) returning id`,
      [decisionNo, claim.id, req.kind === 'enhancement' ? 'enhancement' : 'preauth', approvedPaise, req.estimate_paise, rationale, isRule ? null : ctx.actor.id, isRule ? PREAUTH_ACTOR.id : null, isRule ? 'STP' : 'MO', claim.claim_no, ctx.now.toISOString()]);
    await ctx.db.query("update insure.preauth_requests set status = 'approved', approved_paise = $2, customer_share_paise = $3, decided_at = $4, decision_id = $5 where id = $1",
      [req.id, approvedPaise, customerShare, ctx.now.toISOString(), d.id]);
    if (claim.status === 'under_validation') await moveClaim(ctx, claim, 'under_assessment', `Cashless authorised (${req.request_no}). Patient admitted`);
    await post(ctx, [{ claimId: claim.id, policyId: claim.policy_id, account: 'reserve', amountPaise: Math.max(0, approvedPaise - (claim.claimed_paise ?? 0)) , reason: `Reserve aligned to authorisation ${req.request_no}` }]);
  }
  if (breach > 0) await post(ctx, [{ claimId: claim.id, policyId: claim.policy_id, account: 'breach_cost', amountPaise: breach, reason: `Discharge authorised ${Math.ceil(lateMs / 60000)} min after the 3-hour limit` }]);
  await completeTasks(ctx, req.id, ['preauth_review']);
  for (const u of await hospitalUsers(ctx, req.hospital_id)) {
    await notifyUser(ctx, { userId: u.id, template: 'partner.preauth_decided', vars: { request_no: req.request_no, claim_no: claim.claim_no, amount: formatINR(approvedPaise), share: formatINR(customerShare) }, claimId: claim.id, recordRef: claim.claim_no });
  }
  await notifyParty(ctx, { partyId: claim.party_id, template: req.kind === 'discharge' ? 'cashless.discharge_approved' : 'cashless.approved', claimId: claim.id, recordRef: claim.claim_no,
    vars: { claim_no: claim.claim_no, amount: formatINR(approvedPaise), share: formatINR(customerShare) } });
  emit(ctx, 'preauth.approved', { claimId: claim.id, recordRef: claim.claim_no, partyId: claim.party_id, partnerIds: [req.hospital_id] }, { requestNo: req.request_no, kind: req.kind, amount: approvedPaise, by: isRule ? 'rules' : ctx.actor.name, breach });
  audit(ctx, isRule ? 'decision.preauth.rule' : 'decision.preauth', 'claim', claim.claim_no, { requestNo: req.request_no, kind: req.kind, amount: approvedPaise, customerShare, breach }, rationale);
  return { status: 'approved' as const, approvedPaise, customerShare };
}

/** O7: the medical officer decides a referred request. Denial is only ever a recommendation reviewed by a manager. */
export async function moDecide(ctx: Ctx, requestId: string, input: { action: 'approve' | 'query' | 'recommend_denial'; approvedPaise?: number; customerSharePaise?: number; note: string; clause?: string }) {
  const actor = requireRole(ctx.actor, 'medical_officer');
  if (input.note.trim().length < 10) throw new DomainError('invalid', 'Record your clinical reasoning');
  const req = await ctx.db.one<PreauthRow>('select * from insure.preauth_requests where id = $1 for update', [requestId]);
  if (!['referred', 'requested'].includes(req.status)) throw new DomainError('state', 'This request was already decided');
  const claim = await loadClaim(ctx, req.claim_id, { lock: true });
  assertNotConflicted(actor, claim.party_id);
  if (input.action === 'approve') {
    const amount = input.approvedPaise ?? req.estimate_paise;
    if (amount <= 0) throw new DomainError('invalid', 'Enter the authorised amount');
    assertWithinAuthority(actor, amount);
    return authorise(ctx, req, claim, amount, input.customerSharePaise ?? 0, input.note);
  }
  if (input.action === 'query') {
    await ctx.db.query("update insure.preauth_requests set status = 'queried', note = $2 where id = $1", [requestId, input.note]);
    for (const u of await hospitalUsers(ctx, req.hospital_id)) await notifyUser(ctx, { userId: u.id, template: 'partner.query', vars: { claim_no: claim.claim_no, items: input.note }, claimId: claim.id, recordRef: claim.claim_no });
    await completeTasks(ctx, req.id, ['preauth_review']);
    audit(ctx, 'preauth.queried', 'claim', claim.claim_no, { requestNo: req.request_no }, input.note);
    return { status: 'queried' as const };
  }
  if (!input.clause?.trim()) throw new DomainError('invalid', 'Name the policy clause behind the recommendation');
  const decisionNo = shortRef('DEC');
  await ctx.db.query(
    `insert into insure.decisions(decision_no, claim_id, subject, outcome, amount_paise, claimed_paise, reasons, rationale, decided_by_user, authority_level, record_ref, decided_at)
     values ($1,$2,'preauth','recommend_reject',0,$3,$4,$5,$6,'MO',$7,$8)`,
    [decisionNo, claim.id, req.estimate_paise, JSON.stringify([{ clause: input.clause, text: input.note }]), input.note, actor.id, claim.claim_no, ctx.now.toISOString()]);
  await ctx.db.query("update insure.preauth_requests set status = 'denial_recommended', reasons = reasons || $2::jsonb, decided_at = $3 where id = $1",
    [requestId, JSON.stringify([{ code: 'MO_RECOMMENDATION', text: `${input.clause}: ${input.note}` }]), ctx.now.toISOString()]);
  await completeTasks(ctx, req.id, ['preauth_review']);
  await createTask(ctx, { type: 'preauth_denial_review', title: `Confirm cashless denial ${req.request_no} on ${claim.claim_no}`, recordType: 'preauth', recordId: req.id, recordRef: req.request_no, queueRole: 'claims_manager', dueAt: new Date(ctx.now.getTime() + 2 * 3600_000), priority: 1, payload: { claimId: claim.id, by: actor.id } });
  audit(ctx, 'preauth.denial_recommended', 'claim', claim.claim_no, { requestNo: req.request_no, clause: input.clause }, input.note);
  return { status: 'denial_recommended' as const };
}

/**
 * Claims manager confirms a recommended cashless denial (four-eyes). Cashless denial is not a claim rejection: the
 * patient is told plainly that they can pay and claim reimbursement, which the committee would decide.
 */
export async function confirmCashlessDenial(ctx: Ctx, requestId: string, input: { confirm: boolean; note: string }) {
  const actor = requireRole(ctx.actor, 'claims_manager');
  const req = await ctx.db.one<PreauthRow>('select * from insure.preauth_requests where id = $1 for update', [requestId]);
  if (req.status !== 'denial_recommended') throw new DomainError('state', 'Nothing to confirm');
  const recommender = await ctx.db.maybe<{ decided_by_user: string }>("select decided_by_user from insure.decisions where claim_id = $1 and subject = 'preauth' and outcome = 'recommend_reject' order by decided_at desc limit 1", [req.claim_id]);
  assertMakerChecker(recommender?.decided_by_user, actor, 'recommendation');
  const claim = await loadClaim(ctx, req.claim_id);
  await completeTasks(ctx, req.id, ['preauth_denial_review']);
  if (!input.confirm) {
    await ctx.db.query("update insure.preauth_requests set status = 'referred' where id = $1", [requestId]);
    await createTask(ctx, { type: 'preauth_review', title: `Re-review ${req.request_no} (manager returned the denial)`, recordType: 'preauth', recordId: req.id, recordRef: req.request_no, queueRole: 'medical_officer', dueAt: new Date(ctx.now.getTime() + 3600_000), priority: 1 });
    audit(ctx, 'preauth.denial_returned', 'claim', claim.claim_no, { requestNo: req.request_no }, input.note);
    return;
  }
  for (const u of await hospitalUsers(ctx, req.hospital_id)) await notifyUser(ctx, { userId: u.id, template: 'partner.preauth_not_approved', vars: { request_no: req.request_no, claim_no: claim.claim_no, reason: input.note }, claimId: claim.id, recordRef: claim.claim_no });
  await notifyParty(ctx, { partyId: claim.party_id, template: 'cashless.not_approved', claimId: claim.id, recordRef: claim.claim_no, vars: { claim_no: claim.claim_no, reason: input.note } });
  await createTask(ctx, { type: 'assess_claim', title: `Cashless not approved on ${claim.claim_no}: handle as reimbursement when bills arrive`, recordType: 'claim', recordId: claim.id, recordRef: claim.claim_no, queueRole: 'claims_processor', dueAt: new Date(ctx.now.getTime() + 7 * 86400_000), priority: 3 });
  emit(ctx, 'preauth.not_approved', { claimId: claim.id, recordRef: claim.claim_no, partyId: claim.party_id, partnerIds: [req.hospital_id] }, { requestNo: req.request_no });
  audit(ctx, 'preauth.denial_confirmed', 'claim', claim.claim_no, { requestNo: req.request_no }, input.note);
}

/** Hospital answers an MO query: the request returns to review with a fresh clock from the answer. */
export async function answerPreauthQuery(ctx: Ctx, requestId: string, note: string) {
  const actor = requireRole(ctx.actor, 'hospital_desk', 'tpa');
  const req = await ctx.db.one<PreauthRow>('select * from insure.preauth_requests where id = $1 for update', [requestId]);
  if (req.hospital_id !== actor.partnerId) throw new ForbiddenError();
  if (req.status !== 'queried') throw new DomainError('state', 'No open question on this request');
  const sla = await slaMinutes(ctx, requestClock(req.kind));
  await ctx.db.query("update insure.preauth_requests set status = 'referred', note = coalesce(note,'') || $2, due_at = $3, escalate_at = $4, escalated = false where id = $1",
    [requestId, `\n[Hospital] ${note}`, new Date(ctx.now.getTime() + sla.minutes * 60_000).toISOString(), new Date(ctx.now.getTime() + (sla.escalateAt ?? sla.minutes * 0.75) * 60_000).toISOString()]);
  const claim = await loadClaim(ctx, req.claim_id);
  await createTask(ctx, { type: 'preauth_review', title: `Hospital answered on ${req.request_no}`, recordType: 'preauth', recordId: req.id, recordRef: req.request_no, queueRole: 'medical_officer', dueAt: new Date(ctx.now.getTime() + sla.minutes * 60_000), priority: 1 });
  emit(ctx, 'preauth.answered', { claimId: claim.id, recordRef: claim.claim_no, partnerIds: [req.hospital_id] }, { requestNo: req.request_no });
}

/** P2 enhancement tab: treatment changed; the same checks apply. */
export async function requestEnhancement(ctx: Ctx, claimId: string, input: { estimatePaise: number; reason: string; expectedDays?: number }) {
  const actor = requireRole(ctx.actor, 'hospital_desk', 'tpa');
  const claim = await loadClaim(ctx, claimId);
  if (claim.hospital_id !== actor.partnerId) throw new ForbiddenError();
  if (input.estimatePaise <= 0 || input.reason.trim().length < 10) throw new DomainError('invalid', 'Enter the extra amount and the clinical reason');
  const initial = await ctx.db.maybe<{ status: string; diagnosis: string; procedure_code: string | null }>("select status, diagnosis, procedure_code from insure.preauth_requests where claim_id = $1 and kind = 'initial' order by requested_at desc limit 1", [claimId]);
  if (initial?.status !== 'approved') throw new DomainError('state', 'An enhancement needs an approved initial authorisation');
  if (input.expectedDays) await ctx.db.query("update insure.claims set draft_data = draft_data || jsonb_build_object('losDays', $2::int) where id = $1", [claimId, input.expectedDays]);
  const req = await insertRequest(ctx, claimId, actor.partnerId!, 'enhancement', { diagnosis: initial.diagnosis, procedureCode: initial.procedure_code ?? undefined, estimatePaise: input.estimatePaise, expectedDays: input.expectedDays, note: input.reason, treatmentPlan: input.reason });
  const result = await autoAdjudicate(ctx, req.id);
  return { requestNo: req.requestNo, ...result };
}

/** P3: final bill at discharge. 3-hour clock; line-level adjudication; final authorisation is the claim decision. */
export async function requestDischarge(ctx: Ctx, claimId: string, input: { finalBillPaise: number; roomRentPerDayPaise: number; days: number; lines: BillLineInput[]; dischargeAt?: string; note?: string }) {
  const actor = requireRole(ctx.actor, 'hospital_desk', 'tpa');
  const claim = await loadClaim(ctx, claimId);
  if (claim.hospital_id !== actor.partnerId) throw new ForbiddenError();
  if (input.finalBillPaise <= 0 || input.days < 1) throw new DomainError('invalid', 'Enter the final bill total and the days admitted');
  const open = await ctx.db.maybe("select 1 from insure.preauth_requests where claim_id = $1 and kind = 'discharge' and status in ('requested','referred','queried')", [claimId]);
  if (open) throw new DomainError('state', 'A discharge request is already with us');
  const initial = await ctx.db.maybe<{ diagnosis: string }>("select diagnosis from insure.preauth_requests where claim_id = $1 and status = 'approved' order by requested_at limit 1", [claimId]);
  if (!initial) throw new DomainError('state', 'There is no approved authorisation on this admission');
  await saveHospitalBillLines(ctx, claim, input.lines, input.finalBillPaise);
  await ctx.db.query("update insure.claims set claimed_paise = $2, draft_data = draft_data || $3::jsonb where id = $1",
    [claimId, input.finalBillPaise, JSON.stringify({ roomRentPerDayPaise: input.roomRentPerDayPaise, losDays: input.days, dischargeDate: (input.dischargeAt ?? ctx.now.toISOString()).slice(0, 10) })]);
  const req = await insertRequest(ctx, claimId, actor.partnerId!, 'discharge', { diagnosis: initial.diagnosis, estimatePaise: input.finalBillPaise, expectedDays: input.days, note: input.note });
  const result = await autoAdjudicate(ctx, req.id);
  return { requestNo: req.requestNo, ...result };
}

/** Scheduler: escalate at 45 minutes (or the discharge equivalent) and mark breaches; managers see them on O12. */
export async function checkCashlessClocks(outer: Ctx) {
  return asActor(outer, PREAUTH_ACTOR, async (ctx) => {
    const due = await ctx.db.query<{ id: string; request_no: string; claim_id: string; kind: string; due_at: string }>(
      "select id, request_no, claim_id, kind, due_at::text from insure.preauth_requests where status in ('requested','referred') and not escalated and escalate_at <= $1", [ctx.now.toISOString()]);
    for (const r of due) {
      await ctx.db.query('update insure.preauth_requests set escalated = true where id = $1', [r.id]);
      const claim = await loadClaim(ctx, r.claim_id);
      await createTask(ctx, { type: 'preauth_escalation', title: `Escalation: ${r.kind} ${r.request_no} due ${new Date(r.due_at).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', timeStyle: 'short' })}`, recordType: 'preauth', recordId: r.id, recordRef: r.request_no, queueRole: 'claims_manager', dueAt: new Date(r.due_at), priority: 1, payload: { claimId: claim.id } });
      emit(ctx, 'preauth.escalated', { claimId: claim.id, recordRef: claim.claim_no }, { requestNo: r.request_no });
    }
    return due.length;
  });
}

export function preauthVisibleTo(ctx: Ctx, hospitalId: string) {
  const a = ctx.actor;
  return a.kind !== 'user' || hasRole(a, 'medical_officer', 'claims_manager', 'compliance_auditor', 'claims_processor', 'senior_processor') || a.partnerId === hospitalId;
}
