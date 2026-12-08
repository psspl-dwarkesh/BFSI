// Grievance centre and desk (C14, O11, §12.1): logged from any channel, acknowledged at once, information request
// within 7 days if needed, resolution letter within 14 days, auto-close 8 weeks after the final letter if the
// customer does not respond. The ladder runs GRO → Bima Bharosa (IRDAI) → Insurance Ombudsman (claims up to
// ₹50 lakh), with references pre-filled. An open complaint pauses sales messages (§8.2) and blocks STP (§6.6).

import type { Ctx } from '../db.ts';
import { DomainError, ForbiddenError, audit, emit } from '../db.ts';
import { hasRole } from '../core/types.ts';
import { requireRole } from '../policy.ts';
import { notifyParty, notifyUser } from './notify.ts';
import { completeTasks, createTask } from './tasks.ts';
import { addSignal, clearSignal } from './c2r.ts';
import { nextNumber } from './claims/common.ts';

export const GRIEVANCE_CATEGORIES = ['claim_delay', 'claim_rejection', 'deduction', 'renewal_premium', 'service', 'mis_selling', 'payment', 'privacy', 'other'] as const;
export type GrievanceCategory = (typeof GRIEVANCE_CATEGORIES)[number];
export const OMBUDSMAN_CEILING_PAISE = 50_00_000_00;

const fmtDate = (d: Date) => d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium' });

export async function raiseGrievance(ctx: Ctx, input: { partyId?: string | null; category: GrievanceCategory; description: string; linkedRef?: string | null; channel?: string }) {
  const a = ctx.actor;
  if (a.kind !== 'user') throw new ForbiddenError();
  const partyId = input.partyId ?? a.partyId;
  if (!partyId) throw new DomainError('invalid', 'Choose the customer');
  if (partyId !== a.partyId && !hasRole(a, 'contact_centre', 'grievance_officer', 'agent', 'member_delegate')) throw new ForbiddenError();
  if (!GRIEVANCE_CATEGORIES.includes(input.category)) throw new DomainError('invalid', { en: 'Choose what the complaint is about', hi: 'चुनें कि शिकायत किस बारे में है।' });
  if (input.description.trim().length < 15) throw new DomainError('invalid', { en: 'Tell us what went wrong in a sentence or two', hi: 'एक-दो वाक्यों में बताएँ कि क्या गलत हुआ।' });
  const complaintNo = await nextNumber(ctx, 'grievance_no_seq', 'GRV-');
  const due = new Date(ctx.now.getTime() + 14 * 86400_000);
  const owner = await ctx.db.maybe<{ id: string }>(
    `select u.id from insure.users u join insure.role_assignments r on r.user_id = u.id and r.role = 'grievance_officer' and r.status = 'active'
      where u.active and not exists (select 1 from insure.user_conflicts c where c.user_id = u.id and c.party_id = $1)
      order by (select count(*) from insure.grievances g where g.assigned_to = u.id and g.status not in ('resolved','closed')), u.display_name limit 1`, [partyId]);
  const row = await ctx.db.one<{ id: string }>(
    `insert into insure.grievances(complaint_no, party_id, category, linked_ref, channel, description, raised_at, acknowledged_at, due_at, status, assigned_to, created_by)
     values ($1,$2,$3,$4,$5,$6,$7,$7,$8,'acknowledged',$9,$10) returning id`,
    [complaintNo, partyId, input.category, input.linkedRef ?? null, input.channel ?? (hasRole(a, 'contact_centre') ? 'call_centre' : 'app'), input.description.trim(), ctx.now.toISOString(), due.toISOString(), owner?.id ?? null, a.id]);
  await notifyParty(ctx, { partyId, template: 'grievance.acknowledged', recordRef: complaintNo, vars: { complaint_no: complaintNo, due: fmtDate(due) } });
  if (owner) {
    await createTask(ctx, { type: 'grievance', title: `Complaint ${complaintNo} (${input.category.replace(/_/g, ' ')})`, recordType: 'grievance', recordId: row.id, recordRef: complaintNo, assigneeId: owner.id, dueAt: due, priority: 2 });
  }
  emit(ctx, 'grievance.raised', { partyId, recordRef: complaintNo }, { category: input.category, linkedRef: input.linkedRef ?? null });
  audit(ctx, 'grievance.raised', 'grievance', complaintNo, { category: input.category, linkedRef: input.linkedRef ?? null });
  await addSignal(ctx, { partyId, code: 'complaint_open', sourceRef: complaintNo, detail: input.category });
  return { complaintNo, dueAt: due.toISOString() };
}

async function loadGrievance(ctx: Ctx, id: string) {
  return ctx.db.one<{ id: string; complaint_no: string; party_id: string; status: string; level: string; assigned_to: string | null; decision_owner: string | null; linked_ref: string | null; due_at: string; resolved_at: string | null }>(
    'select id, complaint_no, party_id, status, level, assigned_to, decision_owner, linked_ref, due_at::text, resolved_at::text from insure.grievances where id = $1 for update', [id]);
}

/** Within 7 days the officer may ask for information once; the 14-day clock keeps running. */
export async function requestGrievanceInfo(ctx: Ctx, id: string, question: string) {
  requireRole(ctx.actor, 'grievance_officer');
  const g = await loadGrievance(ctx, id);
  if (!['acknowledged', 'investigating'].includes(g.status)) throw new DomainError('state', 'Not open for questions');
  if (question.trim().length < 10) throw new DomainError('invalid', 'Write the question in plain words');
  await ctx.db.query("update insure.grievances set status = 'awaiting_customer', info_requested_at = $2 where id = $1", [id, ctx.now.toISOString()]);
  await notifyParty(ctx, { partyId: g.party_id, template: 'grievance.info_requested', recordRef: g.complaint_no, vars: { complaint_no: g.complaint_no, question } });
  audit(ctx, 'grievance.info_requested', 'grievance', g.complaint_no, {}, question);
}

export async function answerGrievance(ctx: Ctx, id: string, answer: string) {
  const g = await loadGrievance(ctx, id);
  if (ctx.actor.kind !== 'user' || (ctx.actor.partyId !== g.party_id && !hasRole(ctx.actor, 'contact_centre'))) throw new ForbiddenError();
  if (g.status !== 'awaiting_customer') throw new DomainError('state', 'We are not waiting for anything from you');
  await ctx.db.query("update insure.grievances set status = 'investigating', description = description || $2 where id = $1", [id, `\n\n[Customer reply ${fmtDate(ctx.now)}] ${answer.trim()}`]);
  if (g.assigned_to) await notifyUser(ctx, { userId: g.assigned_to, template: 'staff.grievance_reply', vars: { complaint_no: g.complaint_no } });
  emit(ctx, 'grievance.answered', { partyId: g.party_id, recordRef: g.complaint_no }, {});
}

/** The officer resolves with a plain-language letter and a root-cause tag. A different person owns the decision (four-eyes). */
export async function resolveGrievance(ctx: Ctx, id: string, input: { resolution: string; rootCause: string; upheld: boolean }) {
  const actor = requireRole(ctx.actor, 'grievance_officer');
  const g = await loadGrievance(ctx, id);
  if (['resolved', 'closed'].includes(g.status)) throw new DomainError('state', 'Already resolved');
  if (input.resolution.trim().length < 30) throw new DomainError('invalid', 'The letter must explain the outcome and the reasons in plain words');
  if (!input.rootCause.trim()) throw new DomainError('invalid', 'Tag the root cause');
  if (g.decision_owner && g.decision_owner === actor.id) throw new ForbiddenError('The decision owner cannot also write the resolution');
  await ctx.db.query("update insure.grievances set status = 'resolved', resolution = $2, root_cause = $3, resolved_at = $4 where id = $1",
    [id, input.resolution.trim(), input.rootCause.trim(), ctx.now.toISOString()]);
  await completeTasks(ctx, id, ['grievance']);
  const late = ctx.now.getTime() > Date.parse(g.due_at);
  await notifyParty(ctx, { partyId: g.party_id, template: 'grievance.resolved', recordRef: g.complaint_no,
    vars: { complaint_no: g.complaint_no, resolution: input.resolution.trim(), outcome: input.upheld ? 'We agree with your complaint' : 'We have reviewed your complaint',
      next: 'If you are not satisfied, reply within 8 weeks to escalate to Bima Bharosa (IRDAI), or approach the Insurance Ombudsman for claims up to ₹50 lakh.' } });
  emit(ctx, 'grievance.resolved', { partyId: g.party_id, recordRef: g.complaint_no }, { upheld: input.upheld, rootCause: input.rootCause, late });
  audit(ctx, 'grievance.resolved', 'grievance', g.complaint_no, { upheld: input.upheld, rootCause: input.rootCause, late }, input.resolution);
  await clearSignal(ctx, g.party_id, 'complaint_open', g.complaint_no);
  await addSignal(ctx, { partyId: g.party_id, code: 'complaint_12m', sourceRef: g.complaint_no, detail: 'Complaint in the last 12 months' });
}

/** Customer escalates up the ladder with references pre-filled (C14). */
export async function escalateGrievance(ctx: Ctx, id: string, reason: string) {
  const g = await loadGrievance(ctx, id);
  if (ctx.actor.kind !== 'user' || (ctx.actor.partyId !== g.party_id && !hasRole(ctx.actor, 'grievance_officer', 'contact_centre'))) throw new ForbiddenError();
  const ladder: Record<string, 'bima_bharosa' | 'ombudsman' | null> = { gro: 'bima_bharosa', bima_bharosa: 'ombudsman', ombudsman: null };
  const next = ladder[g.level];
  if (!next) throw new DomainError('state', 'This complaint is already with the Insurance Ombudsman');
  const unresolvedLate = !g.resolved_at && ctx.now.getTime() > Date.parse(g.due_at);
  if (!['resolved', 'closed'].includes(g.status) && !unresolvedLate && g.level === 'gro') {
    throw new DomainError('too_early', 'You can escalate once we reply, or if we have not replied within 14 days.');
  }
  await ctx.db.query("update insure.grievances set level = $2, status = 'escalated' where id = $1", [id, next]);
  const ref = next === 'bima_bharosa' ? `BB-${g.complaint_no}` : `OMB-${g.complaint_no}`;
  await notifyParty(ctx, { partyId: g.party_id, template: 'grievance.escalated', recordRef: g.complaint_no, vars: { complaint_no: g.complaint_no, level: next === 'bima_bharosa' ? 'Bima Bharosa (IRDAI)' : 'Insurance Ombudsman', reference: ref } });
  await createTask(ctx, { type: 'grievance_escalation', title: `${g.complaint_no} escalated to ${next.replace('_', ' ')}: prepare notes`, recordType: 'grievance', recordId: id, recordRef: g.complaint_no, queueRole: 'grievance_officer', dueAt: new Date(ctx.now.getTime() + 7 * 86400_000), priority: 1 });
  await addSignal(ctx, { partyId: g.party_id, code: 'complaint_open', sourceRef: `${g.complaint_no}:${next}`, detail: `Escalated to ${next}` });
  emit(ctx, 'grievance.escalated', { partyId: g.party_id, recordRef: g.complaint_no }, { level: next, reference: ref });
  audit(ctx, 'grievance.escalated', 'grievance', g.complaint_no, { level: next, reference: ref }, reason);
  return { level: next, reference: ref };
}

/** Scheduler: resolved complaints with no response for 8 weeks close automatically. */
export async function autoCloseGrievances(ctx: Ctx) {
  const rows = await ctx.db.query<{ id: string; complaint_no: string; party_id: string }>(
    "select id, complaint_no, party_id from insure.grievances where status = 'resolved' and resolved_at < $1::timestamptz - interval '56 days'", [ctx.now.toISOString()]);
  for (const r of rows) {
    await ctx.db.query("update insure.grievances set status = 'closed' where id = $1", [r.id]);
    audit(ctx, 'grievance.auto_closed', 'grievance', r.complaint_no, {}, 'No response within 8 weeks of the final letter');
  }
  return rows.length;
}

// ---------------------------------------------------------------- service contacts (C2R signal: 3+ in 30 days)
export async function logServiceContact(ctx: Ctx, input: { partyId: string; channel: string; topic: string; note?: string; resolved: boolean }) {
  requireRole(ctx.actor, 'contact_centre', 'agent', 'retention_specialist', 'grievance_officer');
  await ctx.db.query(
    `insert into insure.communications(party_id, template_key, channel, language, subject, body, category, status, sent_at)
     values ($1,'contact.logged',$2,'en',$3,$4,'service','delivered',$5)`,
    [input.partyId, input.channel === 'call' ? 'voice' : 'app', `Contact: ${input.topic}`, input.note ?? input.topic, ctx.now.toISOString()]);
  const n = await ctx.db.one<{ n: number }>(
    "select count(*)::int as n from insure.communications where party_id = $1 and template_key = 'contact.logged' and sent_at > $2::timestamptz - interval '30 days'", [input.partyId, ctx.now.toISOString()]);
  if (n.n >= 3) await addSignal(ctx, { partyId: input.partyId, code: 'contacts_3_in_30d', sourceRef: `contacts:${ctx.now.toISOString().slice(0, 7)}`, detail: `${n.n} contacts in 30 days` });
  emit(ctx, 'contact.logged', { partyId: input.partyId }, { topic: input.topic, resolved: input.resolved });
}
