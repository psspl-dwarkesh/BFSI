// Retention cases (O9, §8.4): the named retention specialist logs each save contact against the case and closes it as
// saved or lost. A save call is outbound work by us, so it is stored apart from the customer's own service contacts and
// never counts toward the "3 contacts in 30 days" renewal-risk signal (that signal is about customers chasing us).

import type { Ctx } from '../db.ts';
import { DomainError, audit, emit } from '../db.ts';
import { requireRole } from '../policy.ts';
import { completeTasks } from './tasks.ts';

type CaseRow = { id: string; party_id: string; renewal_id: string | null; status: string; class: string; playbook: string; first_contact_at: string | null };

async function loadOpenCase(ctx: Ctx, caseId: string): Promise<CaseRow> {
  const row = await ctx.db.maybe<CaseRow>(
    'select id, party_id, renewal_id, status, class, playbook, first_contact_at::text as first_contact_at from insure.retention_cases where id = $1 for update', [caseId]);
  if (!row) throw new DomainError('not_found', 'Retention case not found.');
  if (row.status === 'closed') throw new DomainError('state', 'This retention case is already closed.');
  return row;
}

export const RETENTION_CHANNELS = ['call', 'app', 'whatsapp', 'email'] as const;
export type RetentionChannel = (typeof RETENTION_CHANNELS)[number];

/** Logs a save contact: sets the first contact time once, moves the case to in progress and closes the first-contact task. */
export async function logRetentionContact(ctx: Ctx, caseId: string, input: { channel: RetentionChannel; topic: string; note?: string; resolved: boolean }) {
  const actor = requireRole(ctx.actor, 'retention_specialist');
  if (input.topic.trim().length < 2) throw new DomainError('invalid', 'Give the topic of the contact.');
  const c = await loadOpenCase(ctx, caseId);
  const at = ctx.now.toISOString();
  await ctx.db.query(
    `insert into insure.communications(party_id, template_key, channel, language, subject, body, record_ref, renewal_id, category, status, sent_at)
     values ($1,'retention.contact',$2,'en',$3,$4,$5,$6,'service','delivered',$7)`,
    [c.party_id, input.channel === 'call' ? 'voice' : input.channel, `Retention contact: ${input.topic.trim()}`, input.note?.trim() || input.topic.trim(), caseId, c.renewal_id, at]);
  const note = { at, by: actor.id, byName: actor.name, channel: input.channel, topic: input.topic.trim(), note: input.note?.trim() || null, resolved: input.resolved };
  await ctx.db.query(
    `update insure.retention_cases set first_contact_at = coalesce(first_contact_at, $2::timestamptz),
            status = case when status = 'open' then 'in_progress' else status end, notes = notes || $3::jsonb
      where id = $1`, [caseId, at, JSON.stringify([note])]);
  await completeTasks(ctx, caseId, ['retention_contact', 'retention_overdue']);
  emit(ctx, 'retention.contact.logged', { partyId: c.party_id, renewalId: c.renewal_id }, { caseId, channel: input.channel, resolved: input.resolved, first: !c.first_contact_at });
  audit(ctx, 'retention.contact', 'retention_case', caseId, { channel: input.channel, topic: input.topic.trim(), resolved: input.resolved, first: !c.first_contact_at }, input.note ?? null);
}

export type RetentionCloseOutcome = 'renewed' | 'lapsed' | 'ported_out';

/** Closes a case as saved (the customer is renewing) or lost (lapsing or porting out), with the reason on record. */
export async function closeRetentionCase(ctx: Ctx, caseId: string, input: { outcome: RetentionCloseOutcome; reason: string }) {
  requireRole(ctx.actor, 'retention_specialist', 'claims_manager');
  if (input.reason.trim().length < 10) throw new DomainError('invalid', 'Say why the case is closing (at least a sentence).');
  const c = await loadOpenCase(ctx, caseId);
  await ctx.db.query(
    "update insure.retention_cases set status = 'closed', outcome = $2, outcome_reason = $3, closed_at = $4 where id = $1",
    [caseId, input.outcome, input.reason.trim(), ctx.now.toISOString()]);
  await ctx.db.query("update insure.tasks set status = 'cancelled', completed_at = $2 where record_id = $1 and status in ('open','in_progress')", [caseId, ctx.now.toISOString()]);
  emit(ctx, 'retention.outcome', { partyId: c.party_id, renewalId: c.renewal_id }, { caseId, class: c.class, playbook: c.playbook, outcome: input.outcome, closed: true, by: ctx.actor.name });
  audit(ctx, 'retention.closed', 'retention_case', caseId, { outcome: input.outcome, class: c.class, playbook: c.playbook }, input.reason.trim());
}
