// Fraud detection and investigation (§6.7, O6, P10): an alert shows a score and its top reasons — never a verdict.
// The investigator accepts, dismisses with a reason, or opens a time-boxed case. Outcome is genuine, suspected or
// proven; a manager approves it (four-eyes) and the claims manager or committee then decides the claim. Every
// outcome is a training label. Customers only ever hear "additional verification in progress" with a date.

import type { Ctx } from '../../db.ts';
import { DomainError, ForbiddenError, audit, emit } from '../../db.ts';
import { liveConfig, type ClaimThresholds } from '../../config.ts';
import { assertMakerChecker, requireRole } from '../../policy.ts';
import { notifyParty, notifyUser } from '../notify.ts';
import { completeTasks, createTask } from '../tasks.ts';
import { loadClaim, moveClaim, nextNumber, pauseClock, resumeClock } from './common.ts';

export async function dispositionAlert(ctx: Ctx, alertId: string, input: { action: 'accept' | 'dismiss' | 'open_case'; reason: string; brief?: string }) {
  const actor = requireRole(ctx.actor, 'fraud_investigator', 'claims_manager');
  if (input.reason.trim().length < 10) throw new DomainError('invalid', 'Every disposition needs a recorded reason');
  const alert = await ctx.db.one<{ alert_no: string; claim_id: string; status: string; score: number }>('select alert_no, claim_id, status, score from insure.fraud_alerts where id = $1 for update', [alertId]);
  if (alert.status !== 'open') throw new DomainError('state', 'This alert was already dispositioned');
  const claim = await loadClaim(ctx, alert.claim_id, { lock: true });
  const status = input.action === 'accept' ? 'accepted' : input.action === 'dismiss' ? 'dismissed' : 'case_opened';
  await ctx.db.query('update insure.fraud_alerts set status = $2, disposition = $3, disposition_reason = $4, dispositioned_by = $5, dispositioned_at = $6 where id = $1',
    [alertId, status, input.action, input.reason, actor.id, ctx.now.toISOString()]);
  await completeTasks(ctx, claim.id, ['fraud_alert']);
  audit(ctx, 'fraud.alert.dispositioned', 'claim', claim.claim_no, { alertNo: alert.alert_no, action: input.action, score: alert.score, label: input.action === 'dismiss' ? 'false_positive' : 'flagged' }, input.reason);
  emit(ctx, 'fraud.alert.dispositioned', { claimId: claim.id, recordRef: claim.claim_no }, { alertNo: alert.alert_no, action: input.action });
  if (input.action === 'dismiss' && claim.lane === 'suspicious') {
    await ctx.db.query("update insure.claims set lane = 'standard', lane_reasons = lane_reasons || $2::jsonb, lane_set_by = $3 where id = $1", [claim.id, JSON.stringify([`Fraud alert dismissed: ${input.reason}`]), actor.id]);
  }
  if (input.action !== 'open_case') return { status };
  if (!input.brief || input.brief.trim().length < 20) throw new DomainError('invalid', 'Write a brief for the case: what to verify and why');
  const t = await liveConfig<ClaimThresholds>('threshold', 'claims', ctx.db);
  const caseNo = await nextNumber(ctx, 'investigation_no_seq', 'SIU-');
  const deadline = new Date(ctx.now.getTime() + (t.body.investigationDays ?? 21) * 86400_000);
  const inv = await ctx.db.one<{ id: string }>(
    `insert into insure.investigations(case_no, alert_id, claim_id, investigator_id, brief, tasks, opened_at, deadline_at) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
    [caseNo, alertId, claim.id, actor.id, input.brief, JSON.stringify([
      { id: 't1', text: 'Verify the incident with an independent source', done: false },
      { id: 't2', text: 'Check documents with the issuer (hospital / garage / police)', done: false },
      { id: 't3', text: 'Interview the claimant (recorded, with consent)', done: false },
    ]), ctx.now.toISOString(), deadline.toISOString()]);
  if (['under_assessment', 'under_validation'].includes(claim.status)) await moveClaim(ctx, claim, 'under_investigation', `Investigation ${caseNo} opened`);
  await pauseClock(ctx, claim.id, 'Additional verification in progress');
  await notifyParty(ctx, { partyId: claim.party_id, template: 'claim.verification', claimId: claim.id, recordRef: claim.claim_no,
    vars: { claim_no: claim.claim_no, expected: deadline.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium' }) } });
  emit(ctx, 'fraud.case.opened', { claimId: claim.id, recordRef: claim.claim_no }, { caseNo, deadline: deadline.toISOString() });
  return { status, caseId: inv.id, caseNo };
}

export async function assignFieldPartner(ctx: Ctx, caseId: string, partnerId: string) {
  requireRole(ctx.actor, 'fraud_investigator');
  const p = await ctx.db.maybe<{ type: string }>("select type from insure.partners where id = $1 and empanelment_status = 'active'", [partnerId]);
  if (p?.type !== 'investigator') throw new DomainError('invalid', 'Choose an empanelled investigation agency');
  const inv = await ctx.db.one<{ case_no: string; claim_id: string }>('update insure.investigations set field_partner_id = $2 where id = $1 and closed_at is null returning case_no, claim_id', [caseId, partnerId]);
  await ctx.db.query('update insure.claims set investigator_id = $2 where id = $1', [inv.claim_id, partnerId]);
  for (const u of await ctx.db.query<{ id: string }>('select id from insure.users where partner_id = $1', [partnerId])) {
    await notifyUser(ctx, { userId: u.id, template: 'partner.case_assigned', vars: { case_no: inv.case_no }, recordRef: inv.case_no });
  }
  audit(ctx, 'fraud.case.partner_assigned', 'investigation', inv.case_no, { partnerId });
}

async function loadCase(ctx: Ctx, caseId: string) {
  const inv = await ctx.db.one<{ id: string; case_no: string; claim_id: string; investigator_id: string; field_partner_id: string | null; tasks: Array<{ id: string; text: string; done: boolean }>; findings: unknown[]; deadline_at: string; closed_at: string | null; outcome: string | null; outcome_by: string | null; outcome_approved_by: string | null; extension_count: number }>(
    'select * from insure.investigations where id = $1 for update', [caseId]);
  const a = ctx.actor;
  const allowed = a.kind === 'user' && (a.roles.includes('fraud_investigator') || a.roles.includes('claims_manager') || a.roles.includes('compliance_auditor') || (a.roles.includes('investigator') && a.partnerId === inv.field_partner_id));
  if (!allowed) throw new ForbiddenError();
  return inv;
}

/** P10 / O6: a finding with optional evidence (geo-tagged upload is a claim document linked to the case). */
export async function addFinding(ctx: Ctx, caseId: string, input: { text: string; documentId?: string | null; taskId?: string | null; costPaise?: number; geo?: { lat: number; lng: number } | null }) {
  const inv = await loadCase(ctx, caseId);
  if (inv.closed_at) throw new DomainError('state', 'This case is closed');
  if (input.text.trim().length < 10) throw new DomainError('invalid', 'Describe the finding');
  const finding = { at: ctx.now.toISOString(), by: ctx.actor.id, byName: ctx.actor.name, text: input.text, documentId: input.documentId ?? null, geo: input.geo ?? null };
  const tasks = inv.tasks.map((t) => (t.id === input.taskId ? { ...t, done: true } : t));
  await ctx.db.query('update insure.investigations set findings = findings || $2::jsonb, tasks = $3, costs_paise = costs_paise + $4 where id = $1',
    [caseId, JSON.stringify([finding]), JSON.stringify(tasks), Math.max(0, input.costPaise ?? 0)]);
  emit(ctx, 'fraud.case.finding', { claimId: inv.claim_id, recordRef: inv.case_no }, { by: ctx.actor.name });
  audit(ctx, 'fraud.case.finding', 'investigation', inv.case_no, { documentId: input.documentId ?? null, cost: input.costPaise ?? 0 });
}

/** Holds are time-boxed: an extension needs a claims manager and a reason (§6.7). */
export async function extendCase(ctx: Ctx, caseId: string, input: { days: number; reason: string }) {
  const actor = requireRole(ctx.actor, 'claims_manager');
  const inv = await loadCase(ctx, caseId);
  if (input.reason.trim().length < 10 || input.days < 1 || input.days > 30) throw new DomainError('invalid', 'Give a reason and up to 30 days');
  assertMakerChecker(inv.investigator_id, actor, 'investigation');
  const deadline = new Date(Date.parse(inv.deadline_at) + input.days * 86400_000);
  await ctx.db.query('update insure.investigations set deadline_at = $2, extension_count = extension_count + 1 where id = $1', [caseId, deadline.toISOString()]);
  const claim = await loadClaim(ctx, inv.claim_id);
  await notifyParty(ctx, { partyId: claim.party_id, template: 'claim.verification', claimId: claim.id, recordRef: claim.claim_no,
    vars: { claim_no: claim.claim_no, expected: deadline.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium' }) } });
  audit(ctx, 'fraud.case.extended', 'investigation', inv.case_no, { days: input.days, deadline: deadline.toISOString() }, input.reason);
}

export async function recordOutcome(ctx: Ctx, caseId: string, input: { outcome: 'genuine' | 'suspected' | 'proven'; category?: string; note: string }) {
  const actor = requireRole(ctx.actor, 'fraud_investigator');
  const inv = await loadCase(ctx, caseId);
  if (inv.closed_at) throw new DomainError('state', 'Closed');
  if (inv.outcome) throw new DomainError('state', 'An outcome is already recorded and waits for a claims manager');
  if (input.note.trim().length < 20) throw new DomainError('invalid', 'Summarise the evidence behind the outcome');
  if (input.outcome !== 'genuine' && !input.category) throw new DomainError('invalid', 'Choose the fraud category (for FMR-1 reporting)');
  await ctx.db.query('update insure.investigations set outcome = $2, fraud_category = $3, outcome_note = $4, outcome_by = $5 where id = $1',
    [caseId, input.outcome, input.outcome === 'genuine' ? null : input.category, input.note, actor.id]);
  await createTask(ctx, { type: 'case_outcome_approval', title: `Approve investigation outcome ${inv.case_no}: ${input.outcome}`, recordType: 'investigation', recordId: caseId, recordRef: inv.case_no, queueRole: 'claims_manager', dueAt: new Date(ctx.now.getTime() + 2 * 86400_000), priority: 2 });
  audit(ctx, 'fraud.case.outcome', 'investigation', inv.case_no, { outcome: input.outcome, category: input.category ?? null }, input.note);
}

/** Manager approves the outcome (four-eyes); the claim returns to assessment for a decision by the right people. */
export async function approveOutcome(ctx: Ctx, caseId: string, note: string) {
  const actor = requireRole(ctx.actor, 'claims_manager');
  const inv = await loadCase(ctx, caseId);
  if (!inv.outcome || inv.closed_at) throw new DomainError('state', 'No outcome to approve');
  if (inv.outcome_by === actor.id) throw new DomainError('four_eyes', 'The person who recorded the outcome cannot approve it', 403);
  await ctx.db.query('update insure.investigations set outcome_approved_by = $2, closed_at = $3 where id = $1', [caseId, actor.id, ctx.now.toISOString()]);
  await completeTasks(ctx, caseId, ['case_outcome_approval']);
  let claim = await loadClaim(ctx, inv.claim_id, { lock: true });
  if (claim.status === 'under_investigation') claim = await moveClaim(ctx, claim, 'under_assessment', `Investigation ${inv.case_no} closed: ${inv.outcome}`);
  await resumeClock(ctx, claim.id);
  await ctx.db.query("update insure.claims set lane = $2, lane_reasons = lane_reasons || $3::jsonb where id = $1",
    [claim.id, inv.outcome === 'genuine' ? 'standard' : 'complex', JSON.stringify([`Investigation ${inv.case_no}: ${inv.outcome}`])]);
  if (inv.outcome === 'proven') {
    await createTask(ctx, { type: 'assess_claim', title: `Proven fraud on ${claim.claim_no}: recommend the outcome to the committee. Consider recovery and registry reporting`, recordType: 'claim', recordId: claim.id, recordRef: claim.claim_no, queueRole: 'claims_manager', dueAt: new Date(ctx.now.getTime() + 2 * 86400_000), priority: 1 });
    const providerId = claim.hospital_id ?? claim.garage_id;
    if (providerId) {
      await ctx.db.query('update insure.partners set risk_score = least(100, risk_score + 30) where id = $1', [providerId]);
      await createTask(ctx, { type: 'network_review', title: `Review provider after proven fraud on ${claim.claim_no}`, recordType: 'partner', recordId: providerId, queueRole: 'network_admin', dueAt: new Date(ctx.now.getTime() + 7 * 86400_000), priority: 2 });
    }
  } else if (claim.assigned_to) {
    await createTask(ctx, { type: 'assess_claim', title: `Resume ${claim.claim_no} after verification (${inv.outcome})`, recordType: 'claim', recordId: claim.id, recordRef: claim.claim_no, assigneeId: claim.assigned_to, dueAt: claim.sla_due_at ? new Date(claim.sla_due_at) : null, priority: 2 });
  }
  emit(ctx, 'fraud.case.closed', { claimId: claim.id, recordRef: claim.claim_no }, { caseNo: inv.case_no, outcome: inv.outcome });
  audit(ctx, 'fraud.case.closed', 'investigation', inv.case_no, { outcome: inv.outcome, label: inv.outcome }, note);
}
