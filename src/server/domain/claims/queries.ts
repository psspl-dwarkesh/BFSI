// CLM-03 query management (§6.3): every gap goes out once, consolidated, with a plain reason and a sample; replies
// land in the same thread; reminders on days 1, 3 and 7 while the promise clock is shown paused; a second query
// needs supervisor approval and counts as a quality defect; silence past the deadline closes the claim as
// "awaiting documents" with notice, and it reopens automatically when documents arrive. Missing documents are
// never a reason for rejection.

import type { Ctx } from '../../db.ts';
import { DomainError, ForbiddenError, asActor, audit, emit } from '../../db.ts';
import { hasRole, systemActor } from '../../core/types.ts';
import { liveConfig, type ChecklistItem, type ClaimThresholds } from '../../config.ts';
import { requireRole, assertMakerChecker } from '../../policy.ts';
import { notifyParty, notifyUser } from '../notify.ts';
import { completeTasks, createTask } from '../tasks.ts';
import { addSignal } from '../c2r.ts';
import { balances, loadClaim, moveClaim, pauseClock, post, resumeClock, type ClaimRow } from './common.ts';
import { checklistStatus } from './documents.ts';
import { checklistFor } from './intake.ts';
import { retriage, runValidation } from './pipeline.ts';

export const QUERY_ACTOR = systemActor('rule:QUERY@2026.11', 'Query rules');

export type QueryItem = { code: string; label: string; why: string; sample?: string; kind: 'document' | 'clarification' | 'field'; documentId?: string };

/** O4 auto-draft: everything missing or unreadable, plus low-confidence fields, as one list. */
export async function draftQueryItems(ctx: Ctx, claim: ClaimRow): Promise<QueryItem[]> {
  const status = await checklistStatus(ctx, claim);
  const thresholds = await liveConfig<ClaimThresholds>('threshold', 'claims', ctx.db);
  const items: QueryItem[] = [];
  for (const s of status) {
    if (s.heldOnFile) continue; // never ask for what we already hold (§6.2)
    if (s.mandatory && s.state === 'missing') items.push({ code: s.code, label: s.label.en, why: s.why?.en ?? 'Needed to assess the claim', sample: s.sample, kind: 'document' });
    else if (s.state === 'unreadable') items.push({ code: s.code, label: `${s.label.en} (clearer copy)`, why: 'We could not read it clearly. Please photograph it flat, in good light, with all four corners visible.', sample: s.sample, kind: 'document' });
    else if (s.minConfidence !== null && s.minConfidence < thresholds.body.amountConfidenceThreshold - 0.15) {
      items.push({ code: s.code, label: `${s.label.en} (a clearer copy)`, why: 'Some amounts are hard to read. A sharper copy avoids us guessing.', sample: s.sample, kind: 'document' });
    }
  }
  return items;
}

/** Processor raises a query (O4). Round 1 goes out at once; any later round waits for a supervisor. */
export async function raiseQuery(ctx: Ctx, claimId: string, input: { items: QueryItem[]; addressedTo?: 'customer' | 'hospital' | 'garage'; note?: string }) {
  const actor = requireRole(ctx.actor, 'claims_processor', 'senior_processor', 'medical_officer', 'motor_assessor', 'claims_manager');
  if (!input.items.length) throw new DomainError('invalid', 'Add at least one item');
  for (const i of input.items) if (!i.why?.trim()) throw new DomainError('invalid', `Say why you need "${i.label}" in plain words`);
  const claim = await loadClaim(ctx, claimId, { lock: true });
  const checklist = await checklistFor(ctx, claim);
  const held = input.items.filter((i) => checklist.find((c) => c.code === i.code)?.heldOnFile);
  if (held.length) throw new DomainError('held_on_file', `We already hold ${held.map((h) => h.label).join(', ')}. Do not ask the customer for it.`);
  if (!['registered', 'documents_pending', 'under_validation', 'under_assessment', 'reopened'].includes(claim.status)) throw new DomainError('state', 'A query can only be raised while the claim is being processed');
  // Cashless documents come from the hospital, not the patient (§12.1).
  const addressedTo = claim.claim_type === 'cashless' ? 'hospital' : input.addressedTo ?? 'customer';
  const open = await ctx.db.maybe("select 1 from insure.claim_queries where claim_id = $1 and status in ('open','pending_approval')", [claimId]);
  if (open) throw new DomainError('state', 'There is already an open query on this claim. Add to it by replying in the thread.');
  const round = (await ctx.db.one<{ n: number }>('select count(*)::int as n from insure.claim_queries where claim_id = $1 and status <> $2', [claimId, 'cancelled'])).n + 1;
  const q = await ctx.db.one<{ id: string }>(
    `insert into insure.claim_queries(claim_id, round, items, status, raised_by, raised_at, addressed_to, quality_defect) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
    [claimId, round, JSON.stringify(input.items), round === 1 ? 'open' : 'pending_approval', actor.id, ctx.now.toISOString(), addressedTo, round > 1]);
  if (input.note) await ctx.db.query('insert into insure.query_messages(query_id, author, author_label, body, at) values ($1,$2,$3,$4,$5)', [q.id, actor.id, actor.name, input.note, ctx.now.toISOString()]);
  audit(ctx, 'claim.query.raised', 'claim', claim.claim_no, { round, items: input.items.map((i) => i.code), addressedTo });
  if (round === 1) {
    await sendQuery(ctx, claim, q.id, input.items, addressedTo);
    return { queryId: q.id, sent: true };
  }
  await createTask(ctx, { type: 'query_approval', title: `Approve second query on ${claim.claim_no} (quality defect)`, recordType: 'claim', recordId: claim.id, recordRef: claim.claim_no, queueRole: 'senior_processor', dueAt: new Date(ctx.now.getTime() + 4 * 3600_000), priority: 2, payload: { queryId: q.id } });
  emit(ctx, 'claim.query.pending_approval', { claimId, recordRef: claim.claim_no }, { round });
  return { queryId: q.id, sent: false };
}

async function sendQuery(ctx: Ctx, claim: ClaimRow, queryId: string, items: QueryItem[], addressedTo: string) {
  const t = await liveConfig<ClaimThresholds>('threshold', 'claims', ctx.db);
  const deadline = new Date(ctx.now.getTime() + t.body.queryDeadlineDays * 86400_000);
  await ctx.db.query("update insure.claim_queries set status = 'open', sent_at = $2, deadline_at = $3 where id = $1", [queryId, ctx.now.toISOString(), deadline.toISOString()]);
  let current = claim;
  if (items.some((i) => i.kind === 'document') && ['under_validation', 'under_assessment', 'registered'].includes(current.status)) {
    current = await moveClaim(ctx, current, 'documents_pending', `Query sent: ${items.map((i) => i.label).join(', ')}`);
  }
  await pauseClock(ctx, claim.id, addressedTo === 'customer' ? 'Waiting for your documents' : `Waiting for the ${addressedTo}`);
  const list = items.map((i, n) => `${n + 1}. ${i.label}: ${i.why}`).join('\n');
  if (addressedTo === 'customer') {
    await notifyParty(ctx, { partyId: claim.party_id, template: 'claim.query', claimId: claim.id, recordRef: claim.claim_no, vars: { claim_no: claim.claim_no, items: list, count: items.length, deadline: deadline.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium' }) } });
  } else {
    const partnerId = addressedTo === 'hospital' ? claim.hospital_id : claim.garage_id;
    const users = partnerId ? await ctx.db.query<{ id: string }>('select id from insure.users where partner_id = $1 and active', [partnerId]) : [];
    for (const u of users) await notifyUser(ctx, { userId: u.id, template: 'partner.query', vars: { claim_no: claim.claim_no, items: list }, claimId: claim.id, recordRef: claim.claim_no });
    await notifyParty(ctx, { partyId: claim.party_id, template: 'claim.status', claimId: claim.id, recordRef: claim.claim_no, vars: { claim_no: claim.claim_no, status: `waiting for the ${addressedTo} to send ${items.length} document(s). Nothing is needed from you` } });
  }
  emit(ctx, 'claim.query.sent', { claimId: claim.id, recordRef: claim.claim_no, partyId: claim.party_id, partnerIds: [claim.hospital_id, claim.garage_id] }, { items: items.length, deadline: deadline.toISOString(), addressedTo });
}

/** Supervisor approves or cancels a second-round query (four-eyes). */
export async function decideQuery(ctx: Ctx, queryId: string, approve: boolean, note: string) {
  const actor = requireRole(ctx.actor, 'senior_processor', 'claims_manager');
  const q = await ctx.db.one<{ claim_id: string; raised_by: string; status: string; items: QueryItem[]; addressed_to: string; round: number }>(
    'select claim_id, raised_by, status, items, addressed_to, round from insure.claim_queries where id = $1 for update', [queryId]);
  if (q.status !== 'pending_approval') throw new DomainError('state', 'Already decided');
  assertMakerChecker(q.raised_by, actor, 'query');
  const claim = await loadClaim(ctx, q.claim_id, { lock: true });
  await completeTasks(ctx, claim.id, ['query_approval']);
  if (!approve) {
    await ctx.db.query("update insure.claim_queries set status = 'cancelled' where id = $1", [queryId]);
    await notifyUser(ctx, { userId: q.raised_by, template: 'staff.returned', vars: { claim_no: claim.claim_no, note }, claimId: claim.id, recordRef: claim.claim_no });
    audit(ctx, 'claim.query.cancelled', 'claim', claim.claim_no, { round: q.round }, note);
    return;
  }
  await ctx.db.query('update insure.claim_queries set approved_by = $2 where id = $1', [queryId, actor.id]);
  await sendQuery(ctx, claim, queryId, q.items, q.addressed_to);
  await addSignal(ctx, { partyId: claim.party_id, policyId: claim.policy_id, code: 'multiple_queries', sourceRef: claim.claim_no, detail: `Query round ${q.round}` });
  audit(ctx, 'claim.query.approved', 'claim', claim.claim_no, { round: q.round }, note);
}

/** Reply in the same thread (C6, P2/P3/P5). Each reply re-checks completeness immediately. */
export async function replyToQuery(ctx: Ctx, queryId: string, input: { body: string; documentId?: string | null }) {
  const q = await ctx.db.one<{ claim_id: string; status: string }>('select claim_id, status from insure.claim_queries where id = $1', [queryId]);
  const claim = await loadClaim(ctx, q.claim_id);
  const a = ctx.actor;
  const allowed = a.kind === 'user' && ((a.partyId === claim.party_id) || hasRole(a, 'member_delegate', 'contact_centre', 'claims_processor', 'senior_processor', 'medical_officer', 'motor_assessor')
    || (hasRole(a, 'hospital_desk', 'tpa') && a.partnerId === claim.hospital_id) || (hasRole(a, 'garage') && a.partnerId === claim.garage_id));
  if (!allowed) throw new ForbiddenError();
  if (!input.body.trim() && !input.documentId) throw new DomainError('invalid', 'Write a reply or attach a document');
  await ctx.db.query('insert into insure.query_messages(query_id, author, author_label, body, document_id, at) values ($1,$2,$3,$4,$5,$6)',
    [queryId, a.id, a.name, input.body.trim() || 'Document attached', input.documentId ?? null, ctx.now.toISOString()]);
  emit(ctx, 'claim.query.reply', { claimId: claim.id, recordRef: claim.claim_no, partyId: claim.party_id }, { by: a.name });
  if (q.status === 'open') await afterDocumentArrived(ctx, claim.id);
}

/**
 * Advances a claim after documents arrive: closes satisfied queries, resumes the clock, reopens a claim closed as
 * awaiting documents, and re-runs validation or re-triage.
 */
export async function afterDocumentArrived(outer: Ctx, claimId: string) {
  return asActor(outer, QUERY_ACTOR, async (ctx) => {
    let claim = await loadClaim(ctx, claimId, { lock: true });
    if (claim.status === 'closed_awaiting_documents') {
      claim = await moveClaim(ctx, claim, 'reopened', 'Documents arrived after closure: reopened automatically');
      if (claim.claimed_paise) await post(ctx, [{ claimId: claim.id, policyId: claim.policy_id, account: 'reserve', amountPaise: claim.claimed_paise, reason: 'Reserve re-opened on reopen' }]);
    }
    const open = await ctx.db.maybe<{ id: string; items: QueryItem[] }>("select id, items from insure.claim_queries where claim_id = $1 and status = 'open' order by round desc limit 1", [claimId]);
    if (open) {
      const status = await checklistStatus(ctx, claim);
      const docsDone = open.items.filter((i) => i.kind === 'document').every((i) => {
        const s = status.find((x) => x.code === i.code);
        return !s || ['readable', 'verified', 'on_file'].includes(s.state);
      });
      const replied = await ctx.db.maybe("select 1 from insure.query_messages m where m.query_id = $1 and m.author <> (select raised_by from insure.claim_queries where id = $1)", [open.id]);
      const clarDone = open.items.every((i) => i.kind === 'document' || Boolean(replied));
      if (docsDone && clarDone) {
        await ctx.db.query("update insure.claim_queries set status = 'answered', answered_at = $2 where id = $1", [open.id, ctx.now.toISOString()]);
        await resumeClock(ctx, claimId);
        emit(ctx, 'claim.query.answered', { claimId, recordRef: claim.claim_no, partyId: claim.party_id }, {});
      }
    }
    if (['registered', 'documents_pending', 'reopened'].includes(claim.status)) {
      const stillOpen = await ctx.db.maybe("select 1 from insure.claim_queries where claim_id = $1 and status = 'open'", [claimId]);
      if (!stillOpen) {
        await resumeClock(ctx, claimId);
        return runValidation(ctx, claimId);
      }
    } else if (['under_assessment', 'under_validation'].includes(claim.status)) {
      await retriage(ctx, claimId, 'New document received');
    }
    return { status: claim.status };
  });
}

/** Scheduler: reminders on days 1, 3 and 7 after sending (configurable). */
export async function sendQueryReminders(outer: Ctx) {
  return asActor(outer, QUERY_ACTOR, async (ctx) => {
    const t = await liveConfig<ClaimThresholds>('threshold', 'claims', ctx.db);
    const open = await ctx.db.query<{ id: string; claim_id: string; sent_at: string; reminders_sent: number[]; addressed_to: string; items: QueryItem[]; deadline_at: string }>(
      "select id, claim_id, sent_at::text, reminders_sent, addressed_to, items, deadline_at::text from insure.claim_queries where status = 'open' and sent_at is not null");
    let sent = 0;
    for (const q of open) {
      const day = Math.floor((ctx.now.getTime() - Date.parse(q.sent_at)) / 86400_000);
      const due = t.body.queryReminderDays.filter((d) => d <= day && !q.reminders_sent.includes(d));
      if (!due.length) continue;
      const claim = await loadClaim(ctx, q.claim_id);
      if (q.addressed_to === 'customer') {
        await notifyParty(ctx, { partyId: claim.party_id, template: 'claim.query_reminder', claimId: claim.id, recordRef: claim.claim_no,
          vars: { claim_no: claim.claim_no, count: q.items.length, deadline: new Date(q.deadline_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium' }) } });
      }
      await ctx.db.query('update insure.claim_queries set reminders_sent = $2 where id = $1', [q.id, [...q.reminders_sent, ...due]]);
      sent += 1;
    }
    return sent;
  });
}

/** Scheduler: past the deadline, close as awaiting documents with notice; the reserve is released and re-opened on reopen. */
export async function closeOverdueQueries(outer: Ctx) {
  return asActor(outer, QUERY_ACTOR, async (ctx) => {
    const overdue = await ctx.db.query<{ id: string; claim_id: string }>(
      "select q.id, q.claim_id from insure.claim_queries q join insure.claims c on c.id = q.claim_id where q.status = 'open' and q.deadline_at < $1 and c.status = 'documents_pending'", [ctx.now.toISOString()]);
    for (const q of overdue) {
      const claim = await loadClaim(ctx, q.claim_id, { lock: true });
      await ctx.db.query("update insure.claim_queries set status = 'closed' where id = $1", [q.id]);
      await moveClaim(ctx, claim, 'closed_awaiting_documents', 'No reply by the query deadline. The claim reopens automatically when documents arrive.');
      const bal = await balances(ctx, claim.id);
      await post(ctx, [{ claimId: claim.id, policyId: claim.policy_id, account: 'reserve', amountPaise: -(bal.reserve ?? 0), reason: 'Closed awaiting documents' }]);
      await notifyParty(ctx, { partyId: claim.party_id, template: 'claim.closed_awaiting_documents', claimId: claim.id, recordRef: claim.claim_no, vars: { claim_no: claim.claim_no } });
    }
    return overdue.length;
  });
}

export type { ChecklistItem };
