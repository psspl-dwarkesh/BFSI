// Surveyor assignments (§6.8 step 7, §12.1, P9): allocation within 24 hours of report, accept/decline with a
// conflict declaration, inspection scheduling, report within 15 days, insurer decision within 7 days of the report.

import type { Ctx } from '../../db.ts';
import { DomainError, ForbiddenError, audit, emit } from '../../db.ts';
import { requireRole } from '../../policy.ts';
import { formatINR } from '../../core/money.ts';
import { notifyParty, notifyUser } from '../notify.ts';
import { completeTasks, createTask } from '../tasks.ts';
import { loadClaim } from './common.ts';
import type { MotorEstimateLine } from '../../engines/index.ts';

const IST_OFFSET_MS = 330 * 60_000;

/**
 * Reads a `datetime-local` value ('YYYY-MM-DDTHH:mm', optional ':ss') as India time and returns the UTC ISO instant,
 * or null when it is not a real calendar date and time. The server's own timezone plays no part.
 */
export function parseIstDateTime(value: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value.trim());
  if (!m) return null;
  const [y, mo, d, h, mi, s] = [m[1], m[2], m[3], m[4], m[5], m[6] ?? '0'].map(Number);
  const utc = Date.UTC(y, mo - 1, d, h, mi, s);
  const back = new Date(utc);
  // Reject values Date.UTC silently rolls over (31 February, 24:00, minute 60).
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d || back.getUTCHours() !== h || back.getUTCMinutes() !== mi || back.getUTCSeconds() !== s) return null;
  return new Date(utc - IST_OFFSET_MS).toISOString();
}

async function surveyorUsers(ctx: Ctx, partnerId: string) {
  return ctx.db.query<{ id: string }>('select id from insure.users where partner_id = $1 and active', [partnerId]);
}

/** Picks a surveyor in the claim's region with the lightest open load, skipping any who declined this claim. */
export async function allocateSurvey(ctx: Ctx, claimId: string) {
  const claim = await loadClaim(ctx, claimId);
  const surveyor = await ctx.db.maybe<{ id: string; name: string }>(
    `select p.id, p.name from insure.partners p where p.type = 'surveyor' and p.empanelment_status = 'active'
       and not exists (select 1 from insure.surveys s where s.claim_id = $1 and s.surveyor_id = p.id)
     order by (p.region = $2) desc, (select count(*) from insure.surveys s2 where s2.surveyor_id = p.id and s2.status in ('offered','accepted','inspection_scheduled')), p.name limit 1`,
    [claimId, claim.region ?? '']);
  if (!surveyor) {
    await createTask(ctx, { type: 'survey_unallocated', title: `No surveyor available for ${claim.claim_no}`, recordType: 'claim', recordId: claimId, recordRef: claim.claim_no, queueRole: 'claims_manager', dueAt: new Date(ctx.now.getTime() + 4 * 3600_000), priority: 1 });
    return null;
  }
  const reportedAt = Date.parse(claim.reported_at ?? claim.created_at);
  const row = await ctx.db.one<{ id: string }>(
    `insert into insure.surveys(claim_id, surveyor_id, allocated_at, allocation_due_at, report_due_at) values ($1,$2,$3,$4,$5) returning id`,
    [claimId, surveyor.id, ctx.now.toISOString(), new Date(reportedAt + 24 * 3600_000).toISOString(), new Date(ctx.now.getTime() + 15 * 86400_000).toISOString()]);
  await ctx.db.query('update insure.claims set surveyor_id = $2 where id = $1', [claimId, surveyor.id]);
  for (const u of await surveyorUsers(ctx, surveyor.id)) await notifyUser(ctx, { userId: u.id, template: 'partner.survey_offered', vars: { claim_no: claim.claim_no }, claimId, recordRef: claim.claim_no });
  emit(ctx, 'survey.allocated', { claimId, recordRef: claim.claim_no, partyId: claim.party_id, partnerIds: [surveyor.id] }, { surveyor: surveyor.name });
  audit(ctx, 'survey.allocated', 'claim', claim.claim_no, { surveyor: surveyor.name });
  return row.id;
}

export async function respondToSurvey(ctx: Ctx, surveyId: string, input: { accept: boolean; conflict: boolean; note?: string }) {
  const actor = requireRole(ctx.actor, 'surveyor');
  const s = await ctx.db.one<{ claim_id: string; surveyor_id: string; status: string }>('select claim_id, surveyor_id, status from insure.surveys where id = $1 for update', [surveyId]);
  if (s.surveyor_id !== actor.partnerId) throw new ForbiddenError();
  if (s.status !== 'offered') throw new DomainError('state', 'Already answered');
  const claim = await loadClaim(ctx, s.claim_id);
  if (!input.accept || input.conflict) {
    if (input.conflict && !input.note?.trim()) throw new DomainError('invalid', 'Describe the conflict briefly');
    await ctx.db.query("update insure.surveys set status = 'declined', conflict_declared = $2, conflict_note = $3 where id = $1", [surveyId, input.conflict, input.note ?? null]);
    await ctx.db.query('update insure.claims set surveyor_id = null where id = $1', [s.claim_id]);
    audit(ctx, 'survey.declined', 'claim', claim.claim_no, { conflict: input.conflict }, input.note ?? null);
    await allocateSurvey(ctx, s.claim_id);
    return { declined: true };
  }
  await ctx.db.query("update insure.surveys set status = 'accepted', conflict_declared = false, accepted_at = $2 where id = $1", [surveyId, ctx.now.toISOString()]);
  emit(ctx, 'survey.accepted', { claimId: s.claim_id, recordRef: claim.claim_no, partyId: claim.party_id, partnerIds: [s.surveyor_id] }, {});
  await notifyParty(ctx, { partyId: claim.party_id, template: 'motor.surveyor_assigned', claimId: claim.id, recordRef: claim.claim_no, vars: { claim_no: claim.claim_no } });
  return { accepted: true };
}

export async function scheduleInspection(ctx: Ctx, surveyId: string, input: { at: string; mode: 'in_person' | 'video' }) {
  const actor = requireRole(ctx.actor, 'surveyor');
  const s = await ctx.db.one<{ claim_id: string; surveyor_id: string; status: string }>('select claim_id, surveyor_id, status from insure.surveys where id = $1 for update', [surveyId]);
  if (s.surveyor_id !== actor.partnerId) throw new ForbiddenError();
  if (!['accepted', 'inspection_scheduled'].includes(s.status)) throw new DomainError('state', 'Accept the assignment first');
  if (!Number.isFinite(Date.parse(input.at))) throw new DomainError('invalid', 'Choose the inspection date and time');
  if (Date.parse(input.at) < ctx.now.getTime() - 3600_000) throw new DomainError('invalid', 'Choose a time in the future');
  await ctx.db.query("update insure.surveys set status = 'inspection_scheduled', inspection_at = $2, inspection_mode = $3 where id = $1", [surveyId, input.at, input.mode]);
  const claim = await loadClaim(ctx, s.claim_id);
  await notifyParty(ctx, { partyId: claim.party_id, template: 'motor.inspection_scheduled', claimId: claim.id, recordRef: claim.claim_no,
    vars: { claim_no: claim.claim_no, when: new Date(input.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }), mode: input.mode === 'video' ? 'by video call' : 'in person' } });
  emit(ctx, 'survey.scheduled', { claimId: s.claim_id, recordRef: claim.claim_no, partyId: claim.party_id, partnerIds: [s.surveyor_id] }, { at: input.at, mode: input.mode });
}

/** Report with assessed amount: becomes an assessment; the insurer then has 7 days to decide. */
export async function submitSurveyReport(ctx: Ctx, surveyId: string, input: { assessedPaise: number; findings: string; cause: string; lines?: MotorEstimateLine[]; recommendation: 'repair' | 'total_loss' }) {
  const actor = requireRole(ctx.actor, 'surveyor');
  const s = await ctx.db.one<{ claim_id: string; surveyor_id: string; status: string }>('select claim_id, surveyor_id, status from insure.surveys where id = $1 for update', [surveyId]);
  if (s.surveyor_id !== actor.partnerId) throw new ForbiddenError();
  if (!['accepted', 'inspection_scheduled'].includes(s.status)) throw new DomainError('state', 'This survey is not open');
  if (input.assessedPaise <= 0 || input.findings.trim().length < 20) throw new DomainError('invalid', 'Enter the assessed amount and your findings');
  const claim = await loadClaim(ctx, s.claim_id);
  const decisionDue = new Date(ctx.now.getTime() + 7 * 86400_000);
  await ctx.db.query("update insure.surveys set status = 'reported', reported_at = $2, decision_due_at = $3, assessed_paise = $4, report = $5 where id = $1",
    [surveyId, ctx.now.toISOString(), decisionDue.toISOString(), input.assessedPaise, JSON.stringify({ findings: input.findings, cause: input.cause, recommendation: input.recommendation })]);
  const v = await ctx.db.maybe<{ v: number }>('select max(version) as v from insure.assessments where claim_id = $1', [claim.id]);
  await ctx.db.query("update insure.assessments set status = 'superseded' where claim_id = $1 and kind = 'surveyor' and status <> 'superseded'", [claim.id]);
  const lines = input.lines?.length ? input.lines : [{ lineNo: 1, category: 'part' as const, description: 'Assessed loss (surveyor)', quantity: 1, claimedPaise: input.assessedPaise }];
  const a = await ctx.db.one<{ id: string }>(
    `insert into insure.assessments(claim_id, version, kind, author, author_label, status, total_claimed_paise, total_payable_paise, meta, created_at)
     values ($1,$2,'surveyor',$3,$4,'submitted',$5,$6,$7,$8) returning id`,
    [claim.id, (v?.v ?? 0) + 1, actor.id, `${actor.name} (licensed surveyor)`, claim.claimed_paise ?? input.assessedPaise, input.assessedPaise, JSON.stringify({ findings: input.findings, cause: input.cause, recommendation: input.recommendation }), ctx.now.toISOString()]);
  for (const l of lines) {
    await ctx.db.query('insert into insure.assessment_lines(assessment_id, line_no, category, description, part_material, action, quantity, claimed_paise, payable_paise) values ($1,$2,$3,$4,$5,$6,$7,$8,$8)',
      [a.id, l.lineNo, l.category, l.description, l.material ?? null, l.action ?? null, l.quantity, l.claimedPaise]);
  }
  if (input.recommendation === 'total_loss') await ctx.db.query("update insure.claims set draft_data = draft_data || '{\"totalLoss\":true}'::jsonb where id = $1", [claim.id]);
  await createTask(ctx, { type: 'post_survey_decision', title: `Decide ${claim.claim_no} on the survey report (${formatINR(input.assessedPaise)})`, recordType: 'claim', recordId: claim.id, recordRef: claim.claim_no, queueRole: 'motor_assessor', dueAt: decisionDue, priority: 2, payload: { assessmentId: a.id } });
  await completeTasks(ctx, claim.id, ['estimate_review']);
  emit(ctx, 'survey.reported', { claimId: claim.id, recordRef: claim.claim_no, partyId: claim.party_id, partnerIds: [s.surveyor_id, claim.garage_id] }, { assessed: input.assessedPaise, recommendation: input.recommendation });
  audit(ctx, 'survey.reported', 'claim', claim.claim_no, { assessed: input.assessedPaise, recommendation: input.recommendation }, input.findings);
  return { assessmentId: a.id };
}
