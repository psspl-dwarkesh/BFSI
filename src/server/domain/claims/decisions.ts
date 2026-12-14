// Decisions (§6.13, §5.4, §10): automation may approve within caps; a person approves within authority; anything
// above authority goes to an approver; reductions and rejections go processor → manager → committee (three members,
// minutes). Decisions are immutable; appeals and disputes create new decisions.

import type { Ctx } from '../../db.ts';
import { DomainError, ForbiddenError, audit, emit } from '../../db.ts';
import { hasRole, type Actor, type UserActor } from '../../core/types.ts';
import { formatINR } from '../../core/money.ts';
import { assertMakerChecker, assertNotConflicted, assertWithinAuthority, requireRole } from '../../policy.ts';
import { notifyParty, notifyUser } from '../notify.ts';
import { completeTasks, createTask } from '../tasks.ts';
import { addSignal } from '../c2r.ts';
import { balances, loadClaim, moveClaim, post, shortRef, type ClaimRow } from './common.ts';
import { createSettlementPayment } from './settlement.ts';
import { assignBlock, managerCovers, type AssignTarget } from './assignment.ts';

function levelFor(actor: Actor): string {
  if (actor.kind !== 'user') return 'STP';
  if (actor.roles.includes('review_committee')) return 'Committee';
  if (actor.roles.includes('claims_manager')) return 'L3';
  if (actor.roles.includes('senior_processor')) return 'L2';
  return 'L1';
}

async function currentAssessment(ctx: Ctx, claimId: string) {
  return ctx.db.maybe<{ id: string; total_claimed_paise: number; total_payable_paise: number; kind: string }>(
    "select id, total_claimed_paise, total_payable_paise, kind from insure.assessments where claim_id = $1 and status <> 'superseded' and kind in ('bill','settlement','surveyor','assessor','garage_estimate','garage_supplementary') order by version desc limit 1", [claimId]);
}

/**
 * Records an approval decision and moves the claim to Approved. Used by STP (rule actor), by staff within
 * authority and by approvers on the approval desk. Contractual deductions are part of the computed payable.
 */
export async function recordApproval(ctx: Ctx, claim: ClaimRow, input: {
  amountPaise: number; rationale: string | null; ruleRef?: string; configVersions?: Record<string, string>; sampled?: boolean; aiRecommendation?: unknown; subject?: 'claim' | 'appeal';
}) {
  const assessment = await currentAssessment(ctx, claim.id);
  const decisionNo = shortRef('DEC');
  const isRule = ctx.actor.kind !== 'user';
  if (!isRule) {
    assertWithinAuthority(ctx.actor, input.amountPaise);
    assertNotConflicted(ctx.actor, claim.party_id);
    if (!input.rationale || input.rationale.trim().length < 10) throw new DomainError('invalid', 'Record your rationale (at least a sentence). Reviewers must not rubber-stamp.');
  }
  const claimed = assessment?.total_claimed_paise ?? claim.claimed_paise ?? input.amountPaise;
  const reasons = assessment ? await ctx.db.query<{ line_no: number; description: string; deduction_paise: number; reason_code: string; clause: string }>(
    'select line_no, description, deduction_paise, reason_code, clause from insure.assessment_lines where assessment_id = $1 and deduction_paise > 0 order by line_no', [assessment.id]) : [];
  const d = await ctx.db.one<{ id: string }>(
    `insert into insure.decisions(decision_no, claim_id, subject, outcome, amount_paise, claimed_paise, reasons, rationale, decided_by_user, decided_by_rule, authority_level, config_versions, assessment_id, ai_recommendation, record_ref, decided_at)
     values ($1,$2,$3,'approved',$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) returning id`,
    [decisionNo, claim.id, input.subject ?? 'claim', input.amountPaise, claimed, JSON.stringify(reasons), input.rationale, isRule ? null : ctx.actor.id,
      isRule ? (input.ruleRef ?? ctx.actor.id) : null, levelFor(ctx.actor), JSON.stringify(input.configVersions ?? {}), assessment?.id ?? null,
      input.aiRecommendation ? JSON.stringify(input.aiRecommendation) : null, claim.claim_no, ctx.now.toISOString()],
  );
  if (assessment) await ctx.db.query("update insure.assessments set status = 'accepted' where id = $1", [assessment.id]);
  const updated = await moveClaim(ctx, claim, 'approved', isRule ? `Approved straight-through by ${input.ruleRef}` : `Approved by ${ctx.actor.name}`, {
    processed_by: claim.processed_by ?? (isRule ? null : ctx.actor.id), stp_audit_sampled: Boolean(input.sampled),
  });
  const bal = await balances(ctx, claim.id);
  await post(ctx, [
    { claimId: claim.id, policyId: claim.policy_id, account: 'reserve', amountPaise: -(bal.reserve ?? 0), reason: `Reserve released on decision ${decisionNo}` },
    { claimId: claim.id, policyId: claim.policy_id, account: 'payable', amountPaise: input.amountPaise, reason: `Approved under ${decisionNo}` },
  ]);
  emit(ctx, 'claim.decision.made', { claimId: claim.id, recordRef: claim.claim_no, partyId: claim.party_id, policyId: claim.policy_id, partnerIds: [claim.hospital_id, claim.garage_id] },
    { decisionNo, outcome: 'approved', amount: input.amountPaise, by: isRule ? input.ruleRef : ctx.actor.name });
  audit(ctx, 'decision.claim', 'claim', claim.claim_no, { decisionNo, outcome: 'approved', amount: input.amountPaise, ruleRef: input.ruleRef ?? null, configVersions: input.configVersions ?? {} }, input.rationale);
  if (input.sampled) {
    await createTask(ctx, { type: 'stp_audit', title: `Audit sample: straight-through approval ${claim.claim_no}`, recordType: 'claim', recordId: claim.id, recordRef: claim.claim_no, queueRole: 'claims_manager', dueAt: new Date(ctx.now.getTime() + 3 * 86400_000), priority: 3 });
  }
  const deducted = claimed - input.amountPaise;
  await notifyParty(ctx, {
    partyId: claim.party_id, template: 'claim.approved', claimId: claim.id, recordRef: claim.claim_no,
    vars: { claim_no: claim.claim_no, approved: formatINR(input.amountPaise), claimed: formatINR(claimed), deducted: formatINR(deducted) },
  });
  await completeTasks(ctx, claim.id, ['assess_claim', 'approve_above_limit']);
  await createSettlementPayment(ctx, { ...updated, status: 'approved' }, input.amountPaise, decisionNo);
  return { decisionNo, decisionId: d.id };
}

/** A person approves the current payable. Above their authority the claim is sent to the approval desk instead. */
export async function approveClaim(ctx: Ctx, claimId: string, input: { rationale: string; amountPaise?: number; expectedVersion?: number }) {
  const actor = requireRole(ctx.actor, 'claims_processor', 'senior_processor', 'claims_manager', 'review_committee', 'medical_officer', 'motor_assessor');
  const claim = await loadClaim(ctx, claimId, { lock: true });
  if (input.expectedVersion && claim.version !== input.expectedVersion) throw new DomainError('conflict', 'This claim changed while you were working. Reload to see the latest version.', 409);
  if (!['under_assessment', 'under_validation', 'under_appeal'].includes(claim.status)) throw new DomainError('state', 'This claim is not awaiting a decision');
  assertNotConflicted(actor, claim.party_id);
  if (claim.status === 'under_appeal') await assertIndependentReviewer(ctx, claim, actor);
  const openAlert = await ctx.db.maybe("select 1 from insure.fraud_alerts where claim_id = $1 and status = 'open'", [claimId]);
  if (openAlert && !hasRole(actor, 'claims_manager', 'review_committee')) throw new DomainError('fraud_hold', 'An open fraud alert must be dispositioned before a decision. Only a claims manager may override it, with a reason.');
  const assessment = await currentAssessment(ctx, claimId);
  const amount = input.amountPaise ?? assessment?.total_payable_paise ?? claim.claimed_paise ?? 0;
  const discretionary = assessment ? await ctx.db.maybe<{ n: number }>(
    `select count(*)::int as n from insure.assessment_lines where assessment_id = $1 and reason_code = any($2::text[])`,
    [assessment.id, ['NOT_MEDICALLY_NECESSARY', 'EXCESSIVE_VS_BENCHMARK', 'UNRELATED_TO_DIAGNOSIS', 'DAMAGE_NOT_RELATED_TO_LOSS', 'OLD_DAMAGE', 'NON_APPROVED_GARAGE_RATE']]) : null;
  if ((discretionary?.n ?? 0) > 0 && !hasRole(actor, 'review_committee')) {
    throw new DomainError('reduction', 'This payable includes a discretionary deduction. Reductions are decided by the review committee. Send it as a reduction recommendation.');
  }
  if (claim.processed_by && claim.processed_by === actor.id && hasRole(actor, 'claims_manager') && !hasRole(actor, 'claims_processor')) {
    throw new ForbiddenError('Four-eyes rule: a manager cannot approve a claim they processed');
  }
  if (claim.registered_by === actor.id) throw new ForbiddenError('You registered this claim, so you cannot approve it');
  if (amount > actor.authorityLimitPaise && !hasRole(actor, 'review_committee')) {
    return sendAboveLimit(ctx, claim, actor, amount, input.rationale);
  }
  return recordApproval(ctx, claim, { amountPaise: amount, rationale: input.rationale, subject: claim.status === 'under_appeal' ? 'appeal' : 'claim' });
}

async function sendAboveLimit(ctx: Ctx, claim: ClaimRow, actor: UserActor, amount: number, rationale: string) {
  const existing = await ctx.db.maybe("select 1 from insure.recommendations where claim_id = $1 and kind = 'approve_above_limit' and status in ('pending_manager','pending_committee')", [claim.id]);
  if (existing) throw new DomainError('state', 'This claim is already waiting on the approval desk');
  await ctx.db.query(
    `insert into insure.recommendations(claim_id, kind, amount_paise, rationale, recommended_by, recommended_at, status) values ($1,'approve_above_limit',$2,$3,$4,$5,'pending_manager')`,
    [claim.id, amount, rationale, actor.id, ctx.now.toISOString()]);
  await ctx.db.query('update insure.claims set processed_by = $2 where id = $1', [claim.id, actor.id]);
  await createTask(ctx, { type: 'approve_above_limit', title: `Approve ${formatINR(amount)} on ${claim.claim_no} (above ${actor.name}'s limit)`, recordType: 'claim', recordId: claim.id, recordRef: claim.claim_no, queueRole: 'claims_manager', dueAt: new Date(ctx.now.getTime() + 86400_000), priority: 2 });
  emit(ctx, 'claim.approval.requested', { claimId: claim.id, recordRef: claim.claim_no }, { amount, by: actor.name });
  audit(ctx, 'claim.approval.requested', 'claim', claim.claim_no, { amount, limit: actor.authorityLimitPaise }, rationale);
  return { sentForApproval: true as const };
}

/** Approval desk (O5): an approver with enough authority decides a pending above-limit recommendation. */
export async function decideAboveLimit(ctx: Ctx, recommendationId: string, input: { approve: boolean; rationale: string }) {
  const actor = requireRole(ctx.actor, 'senior_processor', 'claims_manager', 'review_committee');
  const rec = await ctx.db.one<{ claim_id: string; amount_paise: number; recommended_by: string; status: string; kind: string }>(
    'select claim_id, amount_paise, recommended_by, status, kind from insure.recommendations where id = $1 for update', [recommendationId]);
  if (rec.kind !== 'approve_above_limit' || rec.status !== 'pending_manager') throw new DomainError('state', 'This approval was already decided');
  assertMakerChecker(rec.recommended_by, actor, 'approval');
  const claim = await loadClaim(ctx, rec.claim_id, { lock: true });
  if (!input.approve) {
    await ctx.db.query("update insure.recommendations set status = 'returned', manager_id = $2, manager_note = $3, manager_reviewed_at = $4 where id = $1", [recommendationId, actor.id, input.rationale, ctx.now.toISOString()]);
    await completeTasks(ctx, claim.id, ['approve_above_limit']);
    await notifyUser(ctx, { userId: rec.recommended_by, template: 'staff.returned', vars: { claim_no: claim.claim_no, note: input.rationale }, claimId: claim.id, recordRef: claim.claim_no });
    audit(ctx, 'claim.approval.returned', 'claim', claim.claim_no, {}, input.rationale);
    return { returned: true };
  }
  if (rec.amount_paise > actor.authorityLimitPaise && !hasRole(actor, 'review_committee')) {
    await ctx.db.query("update insure.recommendations set status = 'pending_committee', manager_id = $2, manager_note = $3, manager_reviewed_at = $4 where id = $1", [recommendationId, actor.id, input.rationale, ctx.now.toISOString()]);
    await createTask(ctx, { type: 'committee_review', title: `Committee: approve ${formatINR(rec.amount_paise)} on ${claim.claim_no}`, recordType: 'claim', recordId: claim.id, recordRef: claim.claim_no, queueRole: 'review_committee', dueAt: new Date(ctx.now.getTime() + 2 * 86400_000), priority: 2 });
    return { escalated: true };
  }
  const result = await recordApproval(ctx, claim, { amountPaise: rec.amount_paise, rationale: input.rationale });
  await ctx.db.query("update insure.recommendations set status = 'decided', manager_id = $2, manager_note = $3, manager_reviewed_at = $4, decision_id = $5 where id = $1",
    [recommendationId, actor.id, input.rationale, ctx.now.toISOString(), result.decisionId]);
  return result;
}

/** Processor/assessor/MO recommends a rejection or a discretionary reduction with clause and evidence (§6.13). */
export async function recommendAdverse(ctx: Ctx, claimId: string, input: { kind: 'reject' | 'reduce'; clause: string; reasonCode: string; rationale: string; evidence: string[]; amountPaise?: number; aiRecommendation?: unknown }) {
  const actor = requireRole(ctx.actor, 'claims_processor', 'senior_processor', 'medical_officer', 'motor_assessor', 'claims_manager');
  if (input.rationale.trim().length < 20) throw new DomainError('invalid', 'Explain the recommendation in at least a couple of sentences. The committee and the customer will read it.');
  if (!input.clause.trim()) throw new DomainError('invalid', 'Name the policy clause');
  if (input.reasonCode === 'MISSING_DOCUMENTS') throw new DomainError('invalid', 'Missing documents can never be the reason for a rejection. Raise a query instead.');
  const claim = await loadClaim(ctx, claimId, { lock: true });
  assertNotConflicted(actor, claim.party_id);
  if (claim.status !== 'under_assessment') throw new DomainError('state', 'Only a claim under assessment can be recommended for an adverse outcome');
  await ctx.db.query(
    `insert into insure.recommendations(claim_id, kind, amount_paise, clause, reason_code, evidence, rationale, recommended_by, recommended_at, status)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,'pending_manager')`,
    [claimId, input.kind, input.amountPaise ?? 0, input.clause, input.reasonCode, JSON.stringify(input.evidence), input.rationale, actor.id, ctx.now.toISOString()]);
  await ctx.db.query('update insure.claims set processed_by = $2 where id = $1', [claimId, actor.id]);
  if (input.kind === 'reject') await moveClaim(ctx, claim, 'rejection_recommended', `Rejection recommended by ${actor.name}: ${input.clause}`);
  await createTask(ctx, { type: 'manager_review', title: `Review ${input.kind === 'reject' ? 'rejection' : 'reduction'} recommendation on ${claim.claim_no}`, recordType: 'claim', recordId: claim.id, recordRef: claim.claim_no, queueRole: 'claims_manager', dueAt: new Date(ctx.now.getTime() + 86400_000), priority: 2 });
  emit(ctx, 'claim.recommendation.made', { claimId, recordRef: claim.claim_no }, { kind: input.kind, by: actor.name });
  audit(ctx, 'claim.recommendation', 'claim', claim.claim_no, { kind: input.kind, clause: input.clause, reasonCode: input.reasonCode, ai: input.aiRecommendation ?? null }, input.rationale);
}

export async function managerReview(ctx: Ctx, recommendationId: string, input: { forward: boolean; note: string }) {
  const actor = requireRole(ctx.actor, 'claims_manager');
  if (input.note.trim().length < 10) throw new DomainError('invalid', 'Add a review note');
  const rec = await ctx.db.one<{ claim_id: string; recommended_by: string; status: string; kind: string }>('select claim_id, recommended_by, status, kind from insure.recommendations where id = $1 for update', [recommendationId]);
  if (rec.status !== 'pending_manager' || !['reject', 'reduce'].includes(rec.kind)) throw new DomainError('state', 'Nothing to review');
  assertMakerChecker(rec.recommended_by, actor, 'recommendation');
  const claim = await loadClaim(ctx, rec.claim_id, { lock: true });
  if (input.forward) {
    await ctx.db.query("update insure.recommendations set status = 'pending_committee', manager_id = $2, manager_note = $3, manager_reviewed_at = $4 where id = $1", [recommendationId, actor.id, input.note, ctx.now.toISOString()]);
    await createTask(ctx, { type: 'committee_review', title: `Committee decision on ${claim.claim_no}`, recordType: 'claim', recordId: claim.id, recordRef: claim.claim_no, queueRole: 'review_committee', dueAt: new Date(ctx.now.getTime() + 2 * 86400_000), priority: 2 });
  } else {
    await ctx.db.query("update insure.recommendations set status = 'returned', manager_id = $2, manager_note = $3, manager_reviewed_at = $4 where id = $1", [recommendationId, actor.id, input.note, ctx.now.toISOString()]);
    if (claim.status === 'rejection_recommended') await moveClaim(ctx, claim, 'under_assessment', `Returned by manager: ${input.note}`);
  }
  await completeTasks(ctx, claim.id, ['manager_review']);
  audit(ctx, 'claim.recommendation.reviewed', 'claim', claim.claim_no, { forward: input.forward }, input.note);
}

/**
 * The claims review committee decides a forwarded recommendation. A rejection needs three distinct committee
 * members and minutes (DB-enforced) and the letter names the human decision-maker, the clause and the appeal route.
 */
export async function committeeDecide(ctx: Ctx, recommendationId: string, input: { outcome: 'rejected' | 'partly_approved' | 'approved' | 'returned'; memberIds: string[]; minutes: string; amountPaise?: number }) {
  const actor = requireRole(ctx.actor, 'review_committee');
  const rec = await ctx.db.one<{ id: string; claim_id: string; kind: string; status: string; clause: string | null; reason_code: string | null; rationale: string; recommended_by: string; amount_paise: number }>(
    'select * from insure.recommendations where id = $1 for update', [recommendationId]);
  if (rec.status !== 'pending_committee') throw new DomainError('state', 'This recommendation is not with the committee');
  assertMakerChecker(rec.recommended_by, actor, 'recommendation');
  const members = Array.from(new Set([actor.id, ...input.memberIds]));
  const valid = await ctx.db.one<{ n: number }>(
    "select count(distinct r.user_id)::int as n from insure.role_assignments r where r.role = 'review_committee' and r.status = 'active' and r.user_id = any($1::uuid[])", [members]);
  if (input.outcome !== 'approved' && valid.n < 3) throw new DomainError('quorum', 'A committee decision needs at least three committee members present.');
  if (members.includes(rec.recommended_by)) throw new DomainError('independence', 'The person who recommended this cannot sit on its committee');
  if (input.minutes.trim().length < 20) throw new DomainError('invalid', 'Record the minutes of the discussion');
  const claim = await loadClaim(ctx, rec.claim_id, { lock: true });
  if (input.outcome === 'returned') {
    await ctx.db.query("update insure.recommendations set status = 'returned' where id = $1", [rec.id]);
    if (claim.status === 'rejection_recommended') await moveClaim(ctx, claim, 'under_assessment', 'Returned by the committee for more work');
    await completeTasks(ctx, claim.id, ['committee_review']);
    return { returned: true };
  }
  if (input.outcome === 'approved') {
    const amount = input.amountPaise ?? rec.amount_paise ?? claim.claimed_paise ?? 0;
    let current = claim;
    if (claim.status === 'rejection_recommended') current = await moveClaim(ctx, claim, 'under_assessment', 'Committee did not uphold the rejection recommendation');
    const res = await recordApproval(ctx, current, { amountPaise: amount, rationale: input.minutes });
    await ctx.db.query("update insure.recommendations set status = 'decided', decision_id = $2 where id = $1", [rec.id, res.decisionId]);
    await completeTasks(ctx, claim.id, ['committee_review']);
    return res;
  }
  if (input.outcome === 'rejected' && claim.status !== 'rejection_recommended') {
    throw new DomainError('state', 'Only a rejection recommendation can end in a rejection. Return this one so the processor can recommend rejection with the clause.');
  }
  const assessment = await currentAssessment(ctx, claim.id);
  const amount = input.outcome === 'rejected' ? 0 : (input.amountPaise ?? assessment?.total_payable_paise ?? 0);
  const decisionNo = shortRef('DEC');
  const d = await ctx.db.one<{ id: string }>(
    `insert into insure.decisions(decision_no, claim_id, subject, outcome, amount_paise, claimed_paise, reasons, rationale, decided_by_user, authority_level, committee_members, minutes, assessment_id, record_ref, decided_at)
     values ($1,$2,'claim',$3,$4,$5,$6,$7,$8,'Committee',$9,$10,$11,$12,$13) returning id`,
    [decisionNo, claim.id, input.outcome, amount, assessment?.total_claimed_paise ?? claim.claimed_paise ?? 0,
      JSON.stringify([{ reasonCode: rec.reason_code, clause: rec.clause, text: rec.rationale }]), rec.rationale, actor.id, members, input.minutes, assessment?.id ?? null, claim.claim_no, ctx.now.toISOString()]);
  await ctx.db.query("update insure.recommendations set status = 'decided', decision_id = $2 where id = $1", [rec.id, d.id]);
  const next = input.outcome === 'rejected' ? 'rejected' : 'partly_approved';
  const updated = await moveClaim(ctx, claim, next, `Committee decision ${decisionNo}`);
  const bal = await balances(ctx, claim.id);
  await post(ctx, [
    { claimId: claim.id, policyId: claim.policy_id, account: 'reserve', amountPaise: -(bal.reserve ?? 0), reason: `Reserve released on ${decisionNo}` },
    ...(amount > 0 ? [{ claimId: claim.id, policyId: claim.policy_id, account: 'payable', amountPaise: amount, reason: `Partly approved under ${decisionNo}` }] : []),
  ]);
  await notifyParty(ctx, {
    partyId: claim.party_id, template: input.outcome === 'rejected' ? 'claim.rejected' : 'claim.partly_approved', claimId: claim.id, recordRef: claim.claim_no,
    vars: { claim_no: claim.claim_no, clause: rec.clause ?? '', decided_by: `${actor.name} for the Claims Review Committee`, amount: formatINR(amount) },
  });
  await addSignal(ctx, { partyId: claim.party_id, policyId: claim.policy_id, code: input.outcome === 'rejected' ? 'claim_rejected' : 'claim_reduced_heavily', sourceRef: claim.claim_no, detail: `Decision ${decisionNo}` });
  emit(ctx, 'claim.decision.made', { claimId: claim.id, recordRef: claim.claim_no, partyId: claim.party_id, partnerIds: [claim.hospital_id, claim.garage_id] }, { decisionNo, outcome: input.outcome, amount, by: 'Claims Review Committee' });
  audit(ctx, 'decision.committee', 'claim', claim.claim_no, { decisionNo, outcome: input.outcome, members, amount }, input.minutes);
  await completeTasks(ctx, claim.id, ['committee_review']);
  if (next === 'partly_approved' && amount > 0) await createSettlementPayment(ctx, updated, amount, decisionNo);
  return { decisionNo };
}

async function assertIndependentReviewer(ctx: Ctx, claim: ClaimRow, actor: UserActor) {
  const involved = await ctx.db.query<{ u: string }>(
    `select decided_by_user::text as u from insure.decisions where claim_id = $1 and decided_by_user is not null
     union select unnest(committee_members)::text from insure.decisions where claim_id = $1
     union select recommended_by::text from insure.recommendations where claim_id = $1`, [claim.id]);
  if (involved.some((r) => r.u === actor.id) || claim.processed_by === actor.id) {
    throw new ForbiddenError('Appeals are handled by a reviewer who was not involved in the original decision');
  }
}

/** Customer appeal after a decision is issued (§6.13). */
export async function appealDecision(ctx: Ctx, claimId: string, input: { grounds: string }) {
  if (input.grounds.trim().length < 20) throw new DomainError('invalid', 'Tell us what new information or reason supports your appeal');
  const claim = await loadClaim(ctx, claimId, { lock: true });
  await moveClaim(ctx, claim, 'under_appeal', `Appeal: ${input.grounds.slice(0, 200)}`);
  const reviewer = await ctx.db.maybe<{ id: string }>(
    `select u.id from insure.users u join insure.role_assignments r on r.user_id = u.id and r.role in ('senior_processor','claims_manager') and r.status = 'active'
      where u.id is distinct from $2 and not exists (select 1 from insure.decisions d where d.claim_id = $1 and (d.decided_by_user = u.id or u.id = any(d.committee_members)))
        and not exists (select 1 from insure.recommendations rc where rc.claim_id = $1 and rc.recommended_by = u.id)
      order by u.display_name limit 1`, [claimId, claim.processed_by]);
  if (reviewer) await ctx.db.query('update insure.claims set assigned_to = $2 where id = $1', [claimId, reviewer.id]);
  await createTask(ctx, { type: 'appeal_review', title: `Appeal on ${claim.claim_no}`, recordType: 'claim', recordId: claimId, recordRef: claim.claim_no, assigneeId: reviewer?.id ?? null, queueRole: reviewer ? null : 'claims_manager', dueAt: new Date(ctx.now.getTime() + 7 * 86400_000), priority: 2 });
  await notifyParty(ctx, { partyId: claim.party_id, template: 'claim.appeal_received', claimId, recordRef: claim.claim_no, vars: { claim_no: claim.claim_no } });
  audit(ctx, 'claim.appealed', 'claim', claim.claim_no, {}, input.grounds);
}

/** The committee upholds the original rejection on appeal; the letter repeats the escalation route (GRO → Bima Bharosa → Ombudsman). */
export async function upholdAppeal(ctx: Ctx, claimId: string, input: { memberIds: string[]; minutes: string }) {
  const actor = requireRole(ctx.actor, 'review_committee');
  const claim = await loadClaim(ctx, claimId, { lock: true });
  if (claim.status !== 'under_appeal') throw new DomainError('state', 'This claim is not under appeal');
  await assertIndependentReviewer(ctx, claim, actor);
  const members = Array.from(new Set([actor.id, ...input.memberIds]));
  const valid = await ctx.db.one<{ n: number }>(
    "select count(distinct r.user_id)::int as n from insure.role_assignments r where r.role = 'review_committee' and r.status = 'active' and r.user_id = any($1::uuid[])", [members]);
  if (valid.n < 3) throw new DomainError('quorum', 'An appeal decision needs at least three committee members present.');
  if (input.minutes.trim().length < 20) throw new DomainError('invalid', 'Record the minutes of the discussion');
  const previous = await ctx.db.maybe<{ reasons: unknown; id: string }>("select id, reasons from insure.decisions where claim_id = $1 and outcome = 'rejected' order by decided_at desc limit 1", [claimId]);
  const decisionNo = shortRef('DEC');
  await ctx.db.query(
    `insert into insure.decisions(decision_no, claim_id, subject, outcome, amount_paise, claimed_paise, reasons, rationale, decided_by_user, authority_level, committee_members, minutes, supersedes, record_ref, decided_at)
     values ($1,$2,'appeal','rejected',0,$3,$4,$5,$6,'Committee',$7,$8,$9,$10,$11)`,
    [decisionNo, claimId, claim.claimed_paise ?? 0, JSON.stringify(previous?.reasons ?? []), input.minutes, actor.id, members, input.minutes, previous?.id ?? null, claim.claim_no, ctx.now.toISOString()]);
  await moveClaim(ctx, claim, 'rejected', `Appeal decided: original decision upheld (${decisionNo})`);
  await completeTasks(ctx, claimId, ['appeal_review']);
  await notifyParty(ctx, { partyId: claim.party_id, template: 'claim.appeal_upheld', claimId, recordRef: claim.claim_no, vars: { claim_no: claim.claim_no, decided_by: `${actor.name} for the Claims Review Committee` } });
  audit(ctx, 'decision.appeal', 'claim', claim.claim_no, { decisionNo, outcome: 'upheld', members }, input.minutes);
  return { decisionNo };
}

/** Per-deduction dispute (C8): a reviewer who did not decide the claim answers within 48 hours (§15.1). */
export async function disputeLine(ctx: Ctx, claimId: string, lineId: string, reason: string) {
  if (reason.trim().length < 10) throw new DomainError('invalid', 'Tell us why you think this deduction is wrong');
  const claim = await loadClaim(ctx, claimId);
  const a = ctx.actor;
  const kind = a.kind === 'user' && hasRole(a, 'hospital_desk', 'tpa') ? 'hospital' : a.kind === 'user' && hasRole(a, 'garage') ? 'garage' : 'customer';
  if (kind === 'customer' && !(a.kind === 'user' && (a.partyId === claim.party_id || hasRole(a, 'member_delegate', 'contact_centre')))) throw new ForbiddenError();
  const line = await ctx.db.maybe<{ deduction_paise: number }>(
    `select l.deduction_paise from insure.assessment_lines l join insure.assessments s on s.id = l.assessment_id where l.id = $1 and s.claim_id = $2`, [lineId, claimId]);
  if (!line || line.deduction_paise <= 0) throw new DomainError('invalid', 'Only a deducted line can be disputed');
  const open = await ctx.db.maybe("select 1 from insure.disputes where line_id = $1 and status = 'open'", [lineId]);
  if (open) throw new DomainError('state', 'This line is already under review');
  const deciders = await ctx.db.query<{ u: string }>("select decided_by_user::text as u from insure.decisions where claim_id = $1 and decided_by_user is not null", [claimId]);
  const reviewer = await ctx.db.maybe<{ id: string }>(
    `select u.id from insure.users u join insure.role_assignments r on r.user_id = u.id and r.role = 'senior_processor' and r.status = 'active'
      where not (u.id::text = any($1::text[])) and u.id is distinct from $2 order by u.display_name limit 1`, [deciders.map((d) => d.u), claim.processed_by]);
  const due = new Date(ctx.now.getTime() + 48 * 3600_000);
  await ctx.db.query(
    `insert into insure.disputes(claim_id, line_id, raised_by, raised_by_kind, reason, raised_at, due_at, reviewer_id) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [claimId, lineId, a.id, kind, reason, ctx.now.toISOString(), due.toISOString(), reviewer?.id ?? null]);
  await createTask(ctx, { type: 'dispute_review', title: `Deduction dispute on ${claim.claim_no}`, recordType: 'claim', recordId: claimId, recordRef: claim.claim_no, assigneeId: reviewer?.id ?? null, queueRole: reviewer ? null : 'senior_processor', dueAt: due, priority: 2 });
  if (kind === 'customer') await addSignal(ctx, { partyId: claim.party_id, policyId: claim.policy_id, code: 'claim_reduced_heavily', sourceRef: claim.claim_no, detail: 'Customer disputed a deduction' });
  emit(ctx, 'claim.dispute.raised', { claimId, recordRef: claim.claim_no, partyId: claim.party_id }, { lineId, kind });
  audit(ctx, 'claim.dispute.raised', 'claim', claim.claim_no, { lineId }, reason);
}

export async function resolveDispute(ctx: Ctx, disputeId: string, input: { outcome: 'upheld' | 'overturned' | 'partly_overturned'; response: string; revisedPaise?: number }) {
  const actor = requireRole(ctx.actor, 'senior_processor', 'claims_manager', 'review_committee');
  const d = await ctx.db.one<{ claim_id: string; line_id: string; status: string; reviewer_id: string | null }>('select claim_id, line_id, status, reviewer_id from insure.disputes where id = $1 for update', [disputeId]);
  if (d.status !== 'open') throw new DomainError('state', 'Already resolved');
  const deciders = await ctx.db.query<{ u: string }>("select decided_by_user::text as u from insure.decisions where claim_id = $1 and decided_by_user is not null", [d.claim_id]);
  if (deciders.some((x) => x.u === actor.id)) throw new ForbiddenError('A reviewer who was not involved in the decision must answer this dispute');
  if (input.response.trim().length < 20) throw new DomainError('invalid', 'Write a plain-language answer for the customer');
  const claim = await loadClaim(ctx, d.claim_id);
  const line = await ctx.db.one<{ deduction_paise: number; description: string }>('select deduction_paise, description from insure.assessment_lines where id = $1', [d.line_id]);
  const refund = input.outcome === 'overturned' ? line.deduction_paise : input.outcome === 'partly_overturned' ? Math.min(line.deduction_paise, input.revisedPaise ?? 0) : 0;
  await ctx.db.query('update insure.disputes set status = $2, response = $3, revised_paise = $4, resolved_at = $5, reviewer_id = $6 where id = $1',
    [disputeId, input.outcome, input.response, refund, ctx.now.toISOString(), actor.id]);
  if (refund > 0) {
    const decisionNo = shortRef('DEC');
    await ctx.db.query(
      `insert into insure.decisions(decision_no, claim_id, subject, outcome, amount_paise, claimed_paise, reasons, rationale, decided_by_user, authority_level, record_ref, decided_at)
       values ($1,$2,'dispute','overturned',$3,$4,'[]',$5,$6,$7,$8,$9)`,
      [decisionNo, claim.id, refund, line.deduction_paise, input.response, actor.id, levelFor(actor), claim.claim_no, ctx.now.toISOString()]);
    await post(ctx, [{ claimId: claim.id, policyId: claim.policy_id, account: 'payable', amountPaise: refund, reason: `Dispute overturned (${line.description})` }]);
    await createSettlementPayment(ctx, claim, refund, decisionNo, { supplementary: true });
  }
  await completeTasks(ctx, claim.id, ['dispute_review']);
  await notifyParty(ctx, { partyId: claim.party_id, template: 'claim.dispute_answered', claimId: claim.id, recordRef: claim.claim_no, vars: { claim_no: claim.claim_no, line: line.description, answer: input.response, refund: formatINR(refund) } });
  audit(ctx, 'claim.dispute.resolved', 'claim', claim.claim_no, { outcome: input.outcome, refund }, input.response);
}

export async function reopenClaim(ctx: Ctx, claimId: string, reason: string) {
  requireRole(ctx.actor, 'claims_manager', 'review_committee', 'claims_processor', 'senior_processor');
  if (reason.trim().length < 10) throw new DomainError('invalid', 'Give the reason for reopening (documents arrived, appeal, ombudsman order, supplementary bill)');
  const claim = await loadClaim(ctx, claimId, { lock: true });
  await moveClaim(ctx, claim, 'reopened', reason);
  audit(ctx, 'claim.reopened', 'claim', claim.claim_no, {}, reason);
}

/** Manager moves a claim between lanes with a recorded reason; overrides are reviewed monthly (§6.5). */
export async function moveLane(ctx: Ctx, claimId: string, lane: 'fast' | 'standard' | 'complex' | 'suspicious', reason: string) {
  const actor = requireRole(ctx.actor, 'claims_manager');
  if (reason.trim().length < 10) throw new DomainError('invalid', 'Record why the lane is being changed');
  const claim = await loadClaim(ctx, claimId, { lock: true });
  await ctx.db.query('update insure.claims set lane = $2, lane_set_by = $3, lane_reasons = $4 where id = $1',
    [claimId, lane, actor.id, JSON.stringify([`Moved by ${actor.name}: ${reason}`])]);
  emit(ctx, 'claim.lane.overridden', { claimId, recordRef: claim.claim_no }, { from: claim.lane, to: lane, reason });
  audit(ctx, 'claim.lane.override', 'claim', claim.claim_no, { from: claim.lane, to: lane }, reason);
}

/** Retention specialist can expedite, never decide (§8.4). */
export async function flagPriority(ctx: Ctx, claimId: string, reason: string) {
  requireRole(ctx.actor, 'retention_specialist', 'claims_manager', 'grievance_officer');
  const claim = await loadClaim(ctx, claimId);
  await ctx.db.query('update insure.claims set priority_flag = true, priority_reason = $2 where id = $1', [claimId, reason]);
  emit(ctx, 'claim.priority.flagged', { claimId, recordRef: claim.claim_no }, { reason });
  audit(ctx, 'claim.priority', 'claim', claim.claim_no, {}, reason);
}

export async function reassignClaim(ctx: Ctx, claimId: string, userId: string, reason: string) {
  const manager = requireRole(ctx.actor, 'claims_manager');
  const claim = await loadClaim(ctx, claimId);
  if (!managerCovers(manager, claim)) throw new ForbiddenError('This claim is outside your lines or regions');
  if (claim.assigned_to === userId) throw new DomainError('no_change', 'The claim is already with that person');
  const person = await ctx.db.maybe<AssignTarget>(
    `select u.kind, u.active, u.lines, u.regions,
            coalesce(array_agg(r.role) filter (where r.status = 'active'), '{}') as roles
       from insure.users u left join insure.role_assignments r on r.user_id = u.id
      where u.id = $1::uuid group by u.id`, [userId]);
  if (!person) throw new DomainError('not_found', 'That person was not found');
  const block = assignBlock(person, claim);
  if (block) throw new DomainError('not_assignable', block);
  const conflict = await ctx.db.maybe('select 1 from insure.user_conflicts where user_id = $1 and party_id = $2', [userId, claim.party_id]);
  if (conflict) throw new DomainError('conflict_of_interest', 'That person has a declared conflict with this customer');
  await ctx.db.query('update insure.claims set assigned_to = $2 where id = $1', [claimId, userId]);
  await ctx.db.query("update insure.tasks set assignee_id = $2 where record_id = $1 and type = 'assess_claim' and status in ('open','in_progress')", [claimId, userId]);
  emit(ctx, 'claim.assigned', { claimId, recordRef: claim.claim_no }, { to: userId, reason });
  audit(ctx, 'claim.reassigned', 'claim', claim.claim_no, { to: userId }, reason);
}

export async function recordSatisfaction(ctx: Ctx, claimId: string, score: number, comment?: string) {
  const claim = await loadClaim(ctx, claimId);
  if (ctx.actor.kind !== 'user' || ctx.actor.partyId !== claim.party_id) throw new ForbiddenError();
  if (score < 1 || score > 5) throw new DomainError('invalid', 'Choose 1 to 5');
  await ctx.db.query('update insure.claims set satisfaction = $2, satisfaction_comment = $3 where id = $1', [claimId, score, comment ?? null]);
  if (score !== 3) await addSignal(ctx, { partyId: claim.party_id, policyId: claim.policy_id, code: score <= 2 ? 'low_csat' : 'high_csat', sourceRef: claim.claim_no, detail: `Satisfaction ${score}/5` });
  emit(ctx, 'claim.satisfaction', { claimId, recordRef: claim.claim_no, partyId: claim.party_id }, { score });
}
