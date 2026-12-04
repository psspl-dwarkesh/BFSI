// Claims-to-renewal intelligence (§8): every claim, payment, complaint and contact event is a renewal signal. The
// customer's class (red/amber/green) is recalculated on each relevant event, and red/amber classes open a
// retention case with one named owner. Only service signals are used — never diagnosis or medical content — and
// claim decisions never read these fields (§8.4 independence).

import type { Ctx } from '../db.ts';
import { audit, emit } from '../db.ts';
import { SIGNAL_CATALOGUE, classifyRetention, type SignalCode } from '../engines/c2r.ts';
import type { C2RSignal } from '../engines/types.ts';
import { createTask } from './tasks.ts';
import { notifyUser } from './notify.ts';

const OPEN_CLAIM = ['registered', 'documents_pending', 'under_validation', 'under_assessment', 'under_investigation', 'rejection_recommended', 'approved', 'partly_approved', 'payment_in_progress', 'payment_failed', 'under_appeal', 'reopened'];
const LIVE_RENEWAL = ['upcoming', 'notified', 'quote_viewed', 'in_progress', 'referred', 'payment_pending', 'payment_failed', 'grace', 'reinstatement_in_progress'];

export async function addSignal(ctx: Ctx, input: { partyId: string; policyId?: string | null; code: SignalCode | string; sourceRef?: string | null; detail?: string | null }) {
  const def = SIGNAL_CATALOGUE[input.code as SignalCode];
  if (!def) return;
  const dup = await ctx.db.maybe(
    'select 1 from insure.c2r_signals where party_id = $1 and code = $2 and source_ref is not distinct from $3 and active', [input.partyId, input.code, input.sourceRef ?? null]);
  if (dup) return;
  // Opposite signals for the same claim cancel: a later high satisfaction supersedes an earlier low one and vice versa.
  if (input.code === 'high_csat' || input.code === 'low_csat') {
    await ctx.db.query("update insure.c2r_signals set active = false where party_id = $1 and source_ref is not distinct from $2 and code in ('high_csat','low_csat')", [input.partyId, input.sourceRef ?? null]);
  }
  await ctx.db.query(
    `insert into insure.c2r_signals(party_id, policy_id, code, effect, weight, source_ref, detail, at) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [input.partyId, input.policyId ?? null, input.code, def.effect, Math.round(def.weight * 100), input.sourceRef ?? null, input.detail ?? null, ctx.now.toISOString()]);
  emit(ctx, 'c2r.signal.added', { partyId: input.partyId, policyId: input.policyId, recordRef: input.sourceRef }, { code: input.code, effect: def.effect });
  await reclassify(ctx, input.partyId);
}

/** Clears a signal whose cause has ended (claim closed, complaint resolved). */
export async function clearSignal(ctx: Ctx, partyId: string, code: SignalCode, sourceRef?: string | null) {
  await ctx.db.query('update insure.c2r_signals set active = false where party_id = $1 and code = $2 and ($3::text is null or source_ref = $3)', [partyId, code, sourceRef ?? null]);
  await reclassify(ctx, partyId);
}

export async function reclassify(ctx: Ctx, partyId: string) {
  const renewals = await ctx.db.query<{ id: string; renewal_no: string; due_date: string; risk_class: string | null; policy_id: string; owner_id: string | null }>(
    `select r.id, r.renewal_no, r.due_date::text, r.risk_class, r.policy_id, r.owner_id from insure.renewals r join insure.policies p on p.id = r.policy_id
      where p.party_id = $1 and r.status = any($2::text[])`, [partyId, LIVE_RENEWAL]);
  if (!renewals.length) return null;
  const signals = await ctx.db.query<{ code: string; effect: C2RSignal['effect']; weight: number; at: string; source_ref: string | null }>(
    `select code, effect, weight, at::text, source_ref from insure.c2r_signals where party_id = $1 and active and at > $2::timestamptz - interval '365 days' order by at`,
    [partyId, ctx.now.toISOString()]);
  const facts = await ctx.db.one<{ open_claims: number; open_complaints: number; claims_in_term: number; failures: number }>(
    `select (select count(*)::int from insure.claims c join insure.policies p on p.id = c.policy_id where p.party_id = $1 and c.status = any($2::text[])) as open_claims,
            (select count(*)::int from insure.grievances g where g.party_id = $1 and g.status not in ('resolved','closed')) as open_complaints,
            (select count(*)::int from insure.claims c join insure.policies p on p.id = c.policy_id where p.party_id = $1 and c.status <> 'draft' and c.created_at >= p.period_start) as claims_in_term,
            (select count(*)::int from insure.premium_payments pp join insure.policies p on p.id = pp.policy_id where p.party_id = $1 and pp.status = 'failed') as failures`,
    [partyId, OPEN_CLAIM]);
  const has = (...codes: string[]) => signals.some((s) => codes.includes(s.code));
  const results = [];
  for (const r of renewals) {
    const daysToExpiry = Math.round((Date.parse(`${r.due_date}T00:00:00+05:30`) - ctx.now.getTime()) / 86400_000);
    const out = classifyRetention({
      signals: signals.map((s) => ({ code: s.code, effect: s.effect, weight: s.weight / 100, at: s.at })),
      daysToExpiry,
      claimOpen: facts.open_claims > 0,
      claimRejectedOrReduced: has('claim_rejected', 'claim_reduced_heavily'),
      repeatedContacts: has('contacts_3_in_30d', 'assistant_unresolved'),
      slowOrManyQueries: has('multiple_queries', 'settlement_late'),
      premiumRisingAfterClaim: has('premium_up_after_claim'),
      openComplaint: facts.open_complaints > 0,
      fastCleanClaim: has('fast_clean_claim', 'high_csat') && !has('low_csat'),
      noClaimsOnTime: facts.claims_in_term === 0 && facts.failures === 0,
    });
    const suppress = out.suppressGenericReminders || out.pauseSalesMessages;
    const reason = !suppress ? null : facts.open_complaints > 0 ? 'Open complaint: sales messages paused until it is closed' : `Playbook ${out.playbook}: generic reminders paused`;
    await ctx.db.query(
      `update insure.renewals set risk_class = $2, risk_reasons = $3, reminders_suppressed = $4, suppress_reason = $5 where id = $1`,
      [r.id, out.riskClass, JSON.stringify({ playbook: out.playbook, reasons: out.reasons, actions: out.actions, riskDelta: out.riskDelta }), suppress, reason]);
    if (r.risk_class !== out.riskClass) {
      emit(ctx, 'c2r.reclassified', { partyId, renewalId: r.id, recordRef: r.renewal_no }, { from: r.risk_class, to: out.riskClass, playbook: out.playbook });
      audit(ctx, 'decision.c2r', 'renewal', r.renewal_no, { from: r.risk_class, to: out.riskClass, playbook: out.playbook, reasons: out.reasons });
    }
    if (out.riskClass !== 'green') await ensureRetentionCase(ctx, partyId, r, out.riskClass, out.playbook, out.needsSpecialistSameDay);
    results.push({ renewalId: r.id, ...out });
  }
  return results;
}

async function ensureRetentionCase(ctx: Ctx, partyId: string, renewal: { id: string; renewal_no: string; owner_id: string | null }, cls: 'red' | 'amber', playbook: string, sameDay: boolean) {
  const open = await ctx.db.maybe<{ id: string; class: string; owner_id: string | null }>(
    "select id, class, owner_id from insure.retention_cases where party_id = $1 and status <> 'closed' order by opened_at desc limit 1", [partyId]);
  if (open) {
    await ctx.db.query('update insure.retention_cases set class = $2, playbook = $3, renewal_id = coalesce(renewal_id, $4) where id = $1', [open.id, cls, playbook, renewal.id]);
    return open.id;
  }
  // One named owner (§8.4): the retention specialist with the fewest open cases.
  const owner = await ctx.db.maybe<{ id: string }>(
    `select u.id from insure.users u join insure.role_assignments r on r.user_id = u.id and r.role = 'retention_specialist' and r.status = 'active'
      where u.active and not exists (select 1 from insure.user_conflicts uc where uc.user_id = u.id and uc.party_id = $1)
      order by (select count(*) from insure.retention_cases rc where rc.owner_id = u.id and rc.status <> 'closed'), u.display_name limit 1`, [partyId]);
  // "Same day" for an unresolved claim; two working days otherwise.
  const due = sameDay ? endOfIstDay(ctx.now) : new Date(ctx.now.getTime() + 2 * 86400_000);
  const row = await ctx.db.one<{ id: string }>(
    `insert into insure.retention_cases(party_id, renewal_id, class, playbook, owner_id, opened_at, first_contact_due_at) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
    [partyId, renewal.id, cls, playbook, owner?.id ?? null, ctx.now.toISOString(), due.toISOString()]);
  if (owner) {
    await ctx.db.query('update insure.renewals set owner_id = $2 where id = $1 and owner_id is null', [renewal.id, owner.id]);
    await createTask(ctx, { type: 'retention_contact', title: `${cls === 'red' ? 'Red' : 'Amber'} retention: first contact on ${renewal.renewal_no}`, recordType: 'retention_case', recordId: row.id, recordRef: renewal.renewal_no, assigneeId: owner.id, dueAt: due, priority: cls === 'red' ? 1 : 3, payload: { playbook } });
    await notifyUser(ctx, { userId: owner.id, template: 'staff.retention_assigned', vars: { renewal_no: renewal.renewal_no, class: cls, playbook } });
  }
  emit(ctx, 'retention.case.opened', { partyId, renewalId: renewal.id, recordRef: renewal.renewal_no }, { class: cls, playbook, owner: owner?.id ?? null });
  return row.id;
}

function endOfIstDay(d: Date): Date {
  const ist = new Date(d.getTime() + 330 * 60_000);
  const end = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate(), 23, 59, 0) - 330 * 60_000;
  return new Date(Math.max(end, d.getTime() + 2 * 3600_000));
}
