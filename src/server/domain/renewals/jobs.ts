// Time-driven renewal jobs (§6.3 reminders, §7.9 follow-ups, §8.3 grace/lapse, §9.4 mandates). The scheduler runs
// each in its own transaction as the system actor; a per-row savepoint isolates one bad renewal from the rest, so a
// single failure never blocks the batch. Every move goes through the renewal rules, which the DB trigger validates.
import type { Ctx } from '../../db.ts';
import { isPaused } from '../kill-switches.ts';
import { notifyParty } from '../notify.ts';
import {
  loadRenewal, moveAsRules, patchJourney, customerName, iso,
  type RenewalRow, type JourneyState, trySavepoint,
} from './common.ts';
import { istDay, addDays, daysFrom, firstName, fmtDateTime, fmtDay, graceDaysFor } from './rules.ts';
import { debitMandate, retryIssuance } from './checkout.ts';
import { mandateDebitDue } from './checkout-rules.ts';
import { rescoreDue } from './scoring.ts';
import { money } from './support.ts';
import { bonusVars, atRiskVars, graceCoverVars } from './support.ts';
import { TPL } from './templates.ts';

type Job = { name: string; run: (ctx: Ctx) => Promise<unknown> };

const REMINDER_OFFSETS = [15, 7, 3, 1, 0]; // days before the due date the customer is reminded (§6.3)

function commonVars(r: RenewalRow) {
  return {
    name: customerName(r), renewal_no: r.renewal_no, policy_no: r.policy_no,
    due: fmtDay(r.due_date), due_hi: fmtDay(r.due_date, 'hi'),
    ...bonusVars(r), ...atRiskVars(r), ...graceCoverVars(r),
  };
}

/** §6.3 step 1: thirty days out, the statutory renewal notice goes to every upcoming renewal, then it becomes notified. */
async function statutoryNotice(ctx: Ctx) {
  const today = istDay(ctx.now);
  const rows = await ctx.db.query<{ id: string }>(
    `select r.id from insure.renewals r
      where r.status = 'upcoming' and r.due_date <= $1::date + 30 and r.due_date >= $1::date
      order by r.due_date limit 200`, [today]);
  let sent = 0;
  for (const row of rows) {
    const res = await trySavepoint(ctx, async () => {
      const r = await loadRenewal(ctx, row.id, { lock: true });
      const moved = await moveAsRules(ctx, r, 'notified', 'Statutory renewal notice sent 30 days before expiry');
      await patchJourney(ctx, moved, { statutorySentAt: ctx.now.toISOString() });
      await notifyParty(ctx, { partyId: moved.party_id, template: TPL.statutoryNotice, renewalId: moved.id, recordRef: moved.renewal_no, vars: commonVars(moved) });
    });
    if (res.ok) sent += 1;
  }
  return { sent };
}

/** §6.3 step 2: reminders at fixed offsets, each sent once. Consent, quiet hours and suppression are enforced downstream. */
async function reminders(ctx: Ctx) {
  const today = istDay(ctx.now);
  const rows = await ctx.db.query<{ id: string; due_date: string }>(
    `select r.id, r.due_date::text as due_date from insure.renewals r
      where r.status in ('notified', 'quote_viewed', 'in_progress') and not r.reminders_suppressed
        and r.due_date >= $1::date and r.due_date <= $1::date + 15
      order by r.due_date limit 300`, [today]);
  let sent = 0;
  for (const row of rows) {
    const daysToDue = daysFrom(today, row.due_date);
    const offset = REMINDER_OFFSETS.find((o) => o === daysToDue);
    if (offset === undefined) continue;
    const res = await trySavepoint(ctx, async () => {
      const r = await loadRenewal(ctx, row.id, { lock: true });
      const prior = r.journey_state.reminders ?? { sent: [], log: [] };
      if (prior.sent.includes(offset)) return;
      const variant = r.journey_state.nextReminderVariant === 'premium_explainer' ? TPL.reminderExplainer : TPL.reminder;
      const result = await notifyParty(ctx, { partyId: r.party_id, template: variant, renewalId: r.id, recordRef: r.renewal_no,
        vars: { ...commonVars(r), days: daysToDue } });
      const reminders: JourneyState['reminders'] = {
        sent: [...prior.sent, offset],
        log: [...prior.log, { offset, template: variant, status: result.status, channel: result.channel, at: ctx.now.toISOString() }],
      };
      await patchJourney(ctx, r, { reminders, nextReminderVariant: null });
    });
    if (res.ok) sent += 1;
  }
  return { candidates: rows.length, sent };
}

/** §7.9: a scheduled follow-up (e.g. after a quote was viewed but not paid) nudges the customer and is marked done once. */
async function followUps(ctx: Ctx) {
  const nowIso = ctx.now.toISOString();
  const rows = await ctx.db.query<{ id: string }>(
    `select r.id from insure.renewals r
      where r.status in ('notified', 'quote_viewed', 'in_progress', 'referred', 'grace')
        and jsonb_array_length(coalesce(r.journey_state->'followUps', '[]'::jsonb)) > 0
      order by r.status_changed_at limit 200`);
  let fired = 0;
  for (const row of rows) {
    const res = await trySavepoint(ctx, async () => {
      const r = await loadRenewal(ctx, row.id, { lock: true });
      const entries = r.journey_state.followUps ?? [];
      const due = entries.filter((f) => !f.done && Date.parse(f.dueAt) <= ctx.now.getTime());
      if (!due.length) return;
      await notifyParty(ctx, { partyId: r.party_id, template: TPL.resumeJourney, renewalId: r.id, recordRef: r.renewal_no, vars: commonVars(r) });
      const next = entries.map((f) => (due.includes(f) ? { ...f, done: true, outcome: 'nudged' } : f));
      await patchJourney(ctx, r, { followUps: next, lastActivityAt: nowIso });
      fired += due.length;
    });
    if (!res.ok) continue;
  }
  return { fired };
}

/** §8.3: a renewal not paid by the due date moves into the grace window, with the cover position stated as fact. */
async function grace(ctx: Ctx) {
  const today = istDay(ctx.now);
  const rows = await ctx.db.query<{ id: string }>(
    `select r.id from insure.renewals r
      where r.status in ('notified', 'quote_viewed', 'in_progress', 'payment_failed') and r.due_date < $1::date
      order by r.due_date limit 200`, [today]);
  let moved = 0;
  for (const row of rows) {
    const res = await trySavepoint(ctx, async () => {
      const r = await loadRenewal(ctx, row.id, { lock: true });
      const graceDays = graceDaysFor(r.line, r.premium_mode, r.product_rules);
      const endsOn = addDays(r.due_date, graceDays);
      const g = await moveAsRules(ctx, r, 'grace', `Not renewed by ${fmtDay(r.due_date)}. Grace period of ${graceDays} days`);
      await patchJourney(ctx, g, { grace: { startedAt: ctx.now.toISOString(), endsOn, graceDays } });
      await notifyParty(ctx, { partyId: g.party_id, template: TPL.graceStarted, renewalId: g.id, recordRef: g.renewal_no,
        vars: { ...commonVars(g), grace_ends: fmtDay(endsOn), grace_days: graceDays } });
    });
    if (res.ok) moved += 1;
  }
  return { moved };
}

/** §8.3: when the grace window closes without payment, the renewal lapses; continuity and win-back facts are sent. */
async function lapse(ctx: Ctx) {
  const today = istDay(ctx.now);
  const rows = await ctx.db.query<{ id: string }>(
    `select r.id from insure.renewals r
      where r.status = 'grace' and (r.journey_state->'grace'->>'endsOn') is not null
        and (r.journey_state->'grace'->>'endsOn') < $1
      order by (r.journey_state->'grace'->>'endsOn') limit 200`, [today]);
  let lapsed = 0;
  for (const row of rows) {
    const res = await trySavepoint(ctx, async () => {
      const r = await loadRenewal(ctx, row.id, { lock: true });
      const lastDate = (r.journey_state.grace?.endsOn) ?? r.due_date;
      const l = await moveAsRules(ctx, r, 'lapsed', 'Grace period ended without renewal');
      await patchJourney(ctx, l, { lapse: { lapsedOn: ctx.now.toISOString(), lastDate } });
      await notifyParty(ctx, { partyId: l.party_id, template: TPL.lapsed, renewalId: l.id, recordRef: l.renewal_no, vars: commonVars(l) });
    });
    if (res.ok) lapsed += 1;
  }
  return { lapsed };
}

/** §9.4: an active auto-debit mandate warns the customer before each debit (a day ahead), once per debit. */
async function mandateNotice(ctx: Ctx) {
  const rows = await ctx.db.query<{ id: string; party_id: string; policy_id: string; mandate_ref: string; next_debit_paise: number; next_debit_at: string; party_name: string; party_type: string; group_name: string | null; policy_no: string }>(
    `select m.id, m.party_id, m.policy_id, m.mandate_ref, m.next_debit_paise, ${iso('m.next_debit_at')} as next_debit_at,
            py.name as party_name, py.type as party_type, p.group_name, p.policy_no
       from insure.mandates m join insure.parties py on py.id = m.party_id join insure.policies p on p.id = m.policy_id
      where m.status = 'active' and m.next_debit_at is not null and m.next_debit_paise is not null
        and m.next_debit_at <= $1::timestamptz + interval '24 hours' and m.next_debit_at > $1::timestamptz
        and m.pre_debit_notified_at is null
      order by m.next_debit_at limit 200`, [ctx.now.toISOString()]);
  let notified = 0;
  for (const m of rows) {
    const res = await trySavepoint(ctx, async () => {
      await ctx.db.query('update insure.mandates set pre_debit_notified_at = $2, updated_at = $2 where id = $1', [m.id, ctx.now.toISOString()]);
      const debitAt = new Date(m.next_debit_at);
      await notifyParty(ctx, { partyId: m.party_id, template: TPL.mandatePreDebit, recordRef: m.mandate_ref,
        vars: {
          name: m.party_type === 'org' ? (m.group_name ?? m.party_name) : firstName(m.party_name), policy_no: m.policy_no,
          mandate_ref: m.mandate_ref, amount: money(m.next_debit_paise), debit_at: fmtDateTime(debitAt), debit_on: fmtDay(istDay(debitAt)),
        } });
    });
    if (res.ok) notified += 1;
  }
  return { notified };
}

/**
 * §9.4: an active mandate whose debit time has passed, whose pre-debit notice went at least 24 hours earlier, and
 * whose policy has an open renewal is charged through the same pay + issue path as the checkout (method "mandate").
 * A premium above the mandate's ceiling is not debited; the customer is asked to approve it instead.
 */
async function mandateDebits(ctx: Ctx) {
  // A paused auto-debit charges nobody; due debits wait and run on the first tick after it is resumed.
  if (await isPaused(ctx.db, ['renewal_auto_debit'])) return { charged: 0, failed: 0, needsApproval: 0, skipped: 0, paused: true };
  const rows = await ctx.db.query<{ id: string; mandate_ref: string; party_id: string; max_amount_paise: number; status: string; next_debit_at: string; notified_at: string | null; renewal_id: string }>(
    `select m.id, m.mandate_ref, m.party_id, m.max_amount_paise, m.status, ${iso('m.next_debit_at')} as next_debit_at,
            ${iso('m.pre_debit_notified_at')} as notified_at, r.id as renewal_id
       from insure.mandates m
       join insure.renewals r on r.policy_id = m.policy_id
        and r.status in ('upcoming','notified','quote_viewed','in_progress','payment_failed','payment_pending','grace')
      where m.status = 'active' and m.next_debit_at is not null and m.next_debit_at <= $1::timestamptz and m.pre_debit_notified_at is not null
      order by m.next_debit_at limit 100`, [ctx.now.toISOString()]);
  const out = { charged: 0, failed: 0, needsApproval: 0, skipped: 0 };
  for (const m of rows) {
    if (!mandateDebitDue({ status: m.status, nextDebitAt: m.next_debit_at, preDebitNotifiedAt: m.notified_at }, ctx.now)) continue;
    const res = await trySavepoint(ctx, () => debitMandate(ctx, { id: m.id, mandate_ref: m.mandate_ref, party_id: m.party_id, max_amount_paise: m.max_amount_paise, next_debit_at: m.next_debit_at, renewal_id: m.renewal_id }));
    if (!res.ok) { out.skipped += 1; continue; }
    if (res.value === 'charged') out.charged += 1;
    else if (res.value === 'failed') out.failed += 1;
    else if (res.value === 'needs_approval') out.needsApproval += 1;
    else out.skipped += 1;
  }
  return out;
}

/** A paid renewal whose policy could not be issued is retried once the issuance rail is back. */
async function issuanceRetry(ctx: Ctx) {
  const rows = await ctx.db.query<{ id: string }>("select id from insure.renewals where status = 'paid' order by status_changed_at limit 50");
  let issued = 0;
  for (const row of rows) {
    const res = await trySavepoint(ctx, () => retryIssuance(ctx, row.id));
    if (res.ok && res.value) issued += 1;
  }
  return { candidates: rows.length, issued };
}

export const renewalJobs: Job[] = [
  { name: 'renewal.rescore', run: rescoreDue },
  { name: 'renewal.statutory_notice', run: statutoryNotice },
  { name: 'renewal.reminders', run: reminders },
  { name: 'renewal.follow_ups', run: followUps },
  { name: 'renewal.grace', run: grace },
  { name: 'renewal.lapse', run: lapse },
  { name: 'renewal.mandate_notice', run: mandateNotice },
  { name: 'renewal.mandate_debit', run: mandateDebits },
  { name: 'renewal.issuance_retry', run: issuanceRetry },
];
