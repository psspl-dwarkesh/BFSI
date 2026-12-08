// Shared claim helpers: loading, status transitions through the DB-enforced state machine, SLA clocks, ledger.
import { randomUUID } from 'node:crypto';
import type { Ctx } from '../../db.ts';
import { ConflictError, DomainError, NotFoundError, audit, emit } from '../../db.ts';
import type { ClaimStatus, Line, ClaimType } from '../../core/types.ts';
import { liveConfig, minutesOf, type SlaConfig } from '../../config.ts';

export type ClaimRow = {
  id: string; claim_no: string | null; policy_id: string; member_id: string | null; line: Line; claim_type: ClaimType; status: ClaimStatus;
  registered_by: string | null; lane: string | null; incident_at: string | null; reported_at: string | null; place: string | null; description: string | null; cause: string | null;
  channel: string; filed_by: string | null; emergency: boolean; catastrophe_event_id: string | null; late_intimation_reason: string | null;
  hospital_id: string | null; garage_id: string | null; surveyor_id: string | null; investigator_id: string | null;
  assigned_to: string | null; processed_by: string | null; claimed_paise: number | null; draft_data: Record<string, unknown>;
  sla_code: string | null; sla_started_at: string | null; sla_due_at: string | null; sla_paused_at: string | null; sla_pause_reason: string | null;
  fraud_score: number | null; fraud_band: string | null; repair_stage: string | null; version: number; created_at: string; closed_at: string | null;
  linked_claim_id: string | null; duplicate_of: string | null; priority_flag: boolean;
  // joined
  party_id: string; policy_no: string; product_code: string; period_start: string; period_end: string; policy_status: string; region: string | null;
};

export const CLAIM_SELECT = `
  select c.*, p.party_id, p.policy_no, p.product_code, p.period_start::text, p.period_end::text, p.status as policy_status, py.region
    from insure.claims c join insure.policies p on p.id = c.policy_id join insure.parties py on py.id = p.party_id`;

export async function loadClaim(ctx: Ctx, claimId: string, opts: { lock?: boolean } = {}): Promise<ClaimRow> {
  const row = await ctx.db.maybe<ClaimRow>(`${CLAIM_SELECT} where c.id = $1 ${opts.lock ? 'for update of c' : ''}`, [claimId]);
  if (!row) throw new NotFoundError({ en: 'Claim not found', hi: 'क्लेम नहीं मिला।' });
  return row;
}

export async function loadClaimByNo(ctx: Ctx, claimNo: string): Promise<ClaimRow> {
  const row = await ctx.db.maybe<ClaimRow>(`${CLAIM_SELECT} where c.claim_no = $1`, [claimNo]);
  if (!row) throw new NotFoundError({ en: 'Claim not found', hi: 'क्लेम नहीं मिला।' });
  return row;
}

export function assertVersion(claim: { version: number }, expected?: number | null) {
  if (expected !== undefined && expected !== null && claim.version !== expected) throw new ConflictError();
}

/** The only way application code changes a claim status: the DB trigger enforces the transition table and roles. */
export async function moveClaim(ctx: Ctx, claim: ClaimRow, to: ClaimStatus, reason: string, extra: Record<string, unknown> = {}): Promise<ClaimRow> {
  const sets = ['status = $2', 'status_reason = $3'];
  const params: unknown[] = [claim.id, to, reason];
  for (const [k, v] of Object.entries(extra)) {
    if (!/^[a-z_]+$/.test(k)) throw new DomainError('invalid', 'Bad column');
    params.push(v);
    sets.push(`${k} = $${params.length}`);
  }
  const updated = await ctx.db.one<{ version: number; status: ClaimStatus }>(
    `update insure.claims set ${sets.join(', ')} where id = $1 returning version, status`, params,
  );
  emit(ctx, `claim.status.${to}`, { claimId: claim.id, recordRef: claim.claim_no, policyId: claim.policy_id, partyId: claim.party_id, partnerIds: [claim.hospital_id, claim.garage_id, claim.surveyor_id] }, { from: claim.status, to, reason });
  audit(ctx, 'claim.status', 'claim', claim.claim_no, { from: claim.status, to }, reason);
  // C2R: an open claim stops counting as "open near renewal" once it reaches an end state (§8.1).
  if (['paid', 'closed', 'rejected', 'withdrawn', 'closed_awaiting_documents'].includes(to) && claim.claim_no) {
    await ctx.db.query("update insure.c2r_signals set active = false where code = 'claim_open_near_renewal' and source_ref = $1 and active", [claim.claim_no]);
  }
  return { ...claim, status: updated.status, version: updated.version };
}

export async function nextNumber(ctx: Ctx, seq: string, prefix: string): Promise<string> {
  const row = await ctx.db.one<{ n: number }>(`select nextval('insure.${seq}')::bigint as n`);
  return `${prefix}${row.n}`;
}

export function shortRef(prefix: string): string {
  return `${prefix}-${randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`;
}

// ---------------------------------------------------------------- promise clocks (§12.1, differentiator 1)
export async function slaMinutes(ctx: Ctx, code: string): Promise<{ minutes: number; escalateAt?: number; label: string }> {
  const cfg = await liveConfig<SlaConfig>('sla', 'regulatory', ctx.db);
  const entry = cfg.body[code];
  if (!entry) throw new DomainError('config', `SLA ${code} is not configured`);
  return { minutes: minutesOf(entry), escalateAt: entry.escalateAtMinutes, label: entry.label };
}

export async function startClock(ctx: Ctx, claimId: string, code: string, from: Date = ctx.now) {
  const sla = await slaMinutes(ctx, code);
  await ctx.db.query(
    `update insure.claims set sla_code = $2, sla_started_at = $3, sla_due_at = $4, sla_paused_at = null, sla_pause_reason = null, sla_paused_seconds = 0 where id = $1`,
    [claimId, code, from.toISOString(), new Date(from.getTime() + sla.minutes * 60_000).toISOString()],
  );
}

export async function pauseClock(ctx: Ctx, claimId: string, reason: string) {
  await ctx.db.query(
    `update insure.claims set sla_paused_at = coalesce(sla_paused_at, $2), sla_pause_reason = $3 where id = $1 and sla_due_at is not null`,
    [claimId, ctx.now.toISOString(), reason],
  );
}

export async function resumeClock(ctx: Ctx, claimId: string) {
  await ctx.db.query(
    `update insure.claims
        set sla_due_at = sla_due_at + ($2::timestamptz - sla_paused_at),
            sla_paused_seconds = sla_paused_seconds + extract(epoch from ($2::timestamptz - sla_paused_at))::int,
            sla_paused_at = null, sla_pause_reason = null
      where id = $1 and sla_paused_at is not null`,
    [claimId, ctx.now.toISOString()],
  );
}

// ---------------------------------------------------------------- ledger (§9.1: money changes only by posting)
export async function post(ctx: Ctx, entries: Array<{ claimId?: string | null; policyId?: string | null; account: string; amountPaise: number; reason: string }>) {
  const txn = randomUUID();
  for (const e of entries) {
    if (!e.amountPaise) continue;
    await ctx.db.query(
      `insert into insure.ledger_entries(txn_id, claim_id, policy_id, account, amount_paise, reason, posted_by, posted_at) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [txn, e.claimId ?? null, e.policyId ?? null, e.account, Math.round(e.amountPaise), e.reason, ctx.actor.id, ctx.now.toISOString()],
    );
  }
  return txn;
}

export async function balances(ctx: Ctx, claimId: string): Promise<Record<string, number>> {
  const rows = await ctx.db.query<{ account: string; total: number }>(
    'select account, sum(amount_paise)::bigint as total from insure.ledger_entries where claim_id = $1 group by account', [claimId]);
  return Object.fromEntries(rows.map((r) => [r.account, r.total]));
}

export function describeActor(ref: string, names: Record<string, string>): string {
  if (ref.startsWith('rule:')) return `rule ${ref.slice(5)}`;
  if (ref.startsWith('model:')) return `model ${ref.slice(6)}`;
  if (ref.startsWith('system:')) return `system (${ref.slice(7)})`;
  return names[ref] ?? 'staff member';
}
