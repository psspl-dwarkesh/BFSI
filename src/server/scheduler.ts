// Scheduler (§12.1 clocks, §6.3 reminders, §7.9 follow-ups): one tick runs every time-driven job, each in its own
// transaction so one failure does not block the rest. Triggered by Vercel Cron (/api/cron/tick), after demo time
// travel, and lazily by page reads (at most once a minute, after the response is sent) so clocks never go stale.

import { asActor, readDb, withTx, type Ctx } from './db.ts';
import { systemActor } from './core/types.ts';
import { now } from './clock.ts';
import { createTask } from './domain/tasks.ts';
import { dispatchOutbox, notifyParty } from './domain/notify.ts';
import { activateDueConfigs } from './domain/admin.ts';
import { autoCloseGrievances } from './domain/grievances.ts';
import { closeOverdueQueries, sendQueryReminders } from './domain/claims/queries.ts';
import { checkCashlessClocks } from './domain/claims/cashless.ts';
import { runReconciliation } from './domain/claims/settlement.ts';
import { loadClaim, moveClaim } from './domain/claims/common.ts';
import { renewalJobs } from './domain/renewals/jobs.ts';

export const SCHEDULER = systemActor('system:scheduler', 'Scheduler');

type Job = { name: string; run: (ctx: Ctx) => Promise<unknown> };

async function claimClocks(ctx: Ctx) {
  // Promise clocks at risk (80% elapsed) and breached: a named queue gets the item before the breach (§12.1).
  const rows = await ctx.db.query<{ id: string; claim_no: string; sla_code: string; sla_due_at: string; sla_started_at: string; assigned_to: string | null }>(
    `select id, claim_no, sla_code, sla_due_at::text, sla_started_at::text, assigned_to from insure.claims
      where sla_due_at is not null and sla_paused_at is null and status not in ('paid','closed','rejected','withdrawn','closed_awaiting_documents','draft')
        and $1::timestamptz > sla_started_at + (sla_due_at - sla_started_at) * 0.8`, [ctx.now.toISOString()]);
  for (const r of rows) {
    const breached = Date.parse(r.sla_due_at) < ctx.now.getTime();
    await createTask(ctx, {
      type: breached ? 'sla_breach' : 'sla_risk', title: `${breached ? 'Promise missed' : 'Promise at risk'}: ${r.claim_no} (${r.sla_code.replace(/_/g, ' ')})`,
      recordType: 'claim', recordId: r.id, recordRef: r.claim_no, queueRole: 'claims_manager', dueAt: new Date(r.sla_due_at), priority: breached ? 1 : 2,
    });
  }
  return rows.length;
}

async function closePaidClaims(ctx: Ctx) {
  const rows = await ctx.db.query<{ id: string }>(
    `select c.id from insure.claims c where c.status = 'paid' and c.status_changed_at < $1::timestamptz - interval '7 days'
       and not exists (select 1 from insure.disputes d where d.claim_id = c.id and d.status = 'open')`, [ctx.now.toISOString()]);
  for (const r of rows) {
    const claim = await loadClaim(ctx, r.id, { lock: true });
    await moveClaim(ctx, claim, 'closed', 'Closed 7 days after payment with nothing open');
    await notifyParty(ctx, { partyId: claim.party_id, template: 'claim.feedback', claimId: claim.id, recordRef: claim.claim_no, vars: { claim_no: claim.claim_no } });
  }
  return rows.length;
}

async function partnerDeadlines(ctx: Ctx) {
  const surveys = await ctx.db.query<{ id: string; claim_id: string; claim_no: string }>(
    `select s.id, s.claim_id, c.claim_no from insure.surveys s join insure.claims c on c.id = s.claim_id
      where s.status in ('accepted','inspection_scheduled','offered') and s.report_due_at < $1`, [ctx.now.toISOString()]);
  for (const s of surveys) await createTask(ctx, { type: 'survey_overdue', title: `Survey report overdue on ${s.claim_no}`, recordType: 'claim', recordId: s.claim_id, recordRef: s.claim_no, queueRole: 'claims_manager', priority: 1 });
  const cases = await ctx.db.query<{ id: string; case_no: string }>("select id, case_no from insure.investigations where closed_at is null and deadline_at < $1", [ctx.now.toISOString()]);
  for (const c of cases) await createTask(ctx, { type: 'investigation_overdue', title: `Investigation ${c.case_no} past its deadline: extend with reason or close`, recordType: 'investigation', recordId: c.id, recordRef: c.case_no, queueRole: 'claims_manager', priority: 1 });
  const retention = await ctx.db.query<{ id: string; owner_id: string | null }>("select id, owner_id from insure.retention_cases where status = 'open' and first_contact_at is null and first_contact_due_at < $1", [ctx.now.toISOString()]);
  for (const r of retention) await createTask(ctx, { type: 'retention_overdue', title: 'Retention first contact overdue', recordType: 'retention_case', recordId: r.id, queueRole: 'claims_manager', priority: 1 });
  return surveys.length + cases.length + retention.length;
}

export const JOBS: Job[] = [
  { name: 'config.activate', run: activateDueConfigs },
  { name: 'claims.clocks', run: claimClocks },
  { name: 'claims.query_reminders', run: sendQueryReminders },
  { name: 'claims.close_overdue_queries', run: closeOverdueQueries },
  { name: 'claims.cashless_clocks', run: checkCashlessClocks },
  { name: 'claims.close_paid', run: closePaidClaims },
  { name: 'finance.reconciliation', run: runReconciliation },
  { name: 'partners.deadlines', run: partnerDeadlines },
  { name: 'grievances.auto_close', run: autoCloseGrievances },
  ...renewalJobs,
  // Outbound WhatsApp, SMS and email: sends what earlier jobs and commands queued (own connections, not this transaction).
  { name: 'messaging.dispatch', run: () => dispatchOutbox({ limit: 100 }) },
];

export async function tick(at?: Date): Promise<Array<{ job: string; ok: boolean; result?: unknown; error?: string }>> {
  const when = at ?? (await now());
  const out: Array<{ job: string; ok: boolean; result?: unknown; error?: string }> = [];
  for (const job of JOBS) {
    try {
      const result = await withTx(SCHEDULER, when, (ctx) => asActor(ctx, SCHEDULER, job.run));
      out.push({ job: job.name, ok: true, result });
    } catch (error) {
      out.push({ job: job.name, ok: false, error: error instanceof Error ? error.message : String(error) });
      console.error(`Scheduler job ${job.name} failed`, error);
    }
  }
  return out;
}

let lastLocal = 0;
/** Lazy tick: at most once a minute per instance, and only one instance wins via the settings row. */
export async function maybeTick(): Promise<void> {
  if (Date.now() - lastLocal < 60_000) return;
  lastLocal = Date.now();
  try {
    const won = await readDb().maybe<{ key: string }>(
      `insert into insure.settings(key, value, updated_at) values ('last_tick', to_jsonb(now()), now())
       on conflict (key) do update set value = to_jsonb(now()), updated_at = now() where insure.settings.updated_at < now() - interval '60 seconds'
       returning key`);
    if (won) await tick();
  } catch (error) {
    console.error('Lazy tick skipped', error);
  }
}
