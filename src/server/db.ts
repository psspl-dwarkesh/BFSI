// PostgreSQL access for the domain services. One pool per process; every command runs in a transaction
// that stamps the actor and the (possibly time-travelled) clock into session settings the triggers read.

import pg from 'pg';
import { randomUUID } from 'node:crypto';
import { SUPABASE_CA } from './db-ca.ts';
import type { Actor } from './core/types.ts';

pg.types.setTypeParser(20, (v: string) => Number(v));    // int8 -> number (paise fit safely)
pg.types.setTypeParser(1700, (v: string) => Number(v));  // numeric -> number

export type Row = Record<string, unknown>;

export interface Db {
  query<T = Row>(sql: string, params?: unknown[]): Promise<T[]>;
  one<T = Row>(sql: string, params?: unknown[]): Promise<T>;
  maybe<T = Row>(sql: string, params?: unknown[]): Promise<T | null>;
}

type PendingEvent = {
  type: string;
  actor: string;
  record_ref: string | null;
  claim_id: string | null;
  renewal_id: string | null;
  policy_id: string | null;
  party_id: string | null;
  partner_ids: string[];
  payload: unknown;
};

type PendingAudit = {
  actor: string;
  actor_label: string;
  action: string;
  record_type: string;
  record_ref: string | null;
  reason: string | null;
  detail: unknown;
};

export type Ctx = {
  db: Db;
  actor: Actor;
  now: Date;
  /** Domain events flushed in one statement at commit (the outbox, BUILD_GUIDE §7). */
  events: PendingEvent[];
  audits: PendingAudit[];
  /** Work to run after commit (e.g. follow-on automation in a new transaction). */
  after: Array<() => Promise<void>>;
};

// One pool per process. Kept on globalThis so dev-server module reloads reuse warm connections: a fresh TLS
// connection to the remote pooler costs about a second, so idle connections are kept rather than reaped quickly.
const holder = globalThis as typeof globalThis & { __insurePool?: pg.Pool | null };

export function databaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export function getPool(): pg.Pool {
  if (holder.__insurePool) return holder.__insurePool;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not configured');
  const host = new URL(url).hostname;
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(host);
  const pool = new pg.Pool({
    connectionString: url,
    ssl: local ? false : { ca: SUPABASE_CA, rejectUnauthorized: true },
    max: Number(process.env.DATABASE_POOL_MAX ?? 10),
    min: Number(process.env.DATABASE_POOL_MIN ?? 2),
    idleTimeoutMillis: 300_000,
    keepAlive: true,
    allowExitOnIdle: true,
    connectionTimeoutMillis: 15_000,
    query_timeout: 30_000,
  });
  pool.on('error', () => { /* idle client errors are retried on next checkout */ });
  holder.__insurePool = pool;
  return pool;
}

export async function closePool(): Promise<void> {
  const p = holder.__insurePool;
  if (p) { holder.__insurePool = null; await p.end(); }
}

function wrap(client: pg.Pool | pg.PoolClient): Db {
  return {
    async query<T>(sql: string, params: unknown[] = []) {
      const result = await client.query(sql, params as unknown[]);
      return result.rows as T[];
    },
    async one<T>(sql: string, params: unknown[] = []) {
      const result = await client.query(sql, params as unknown[]);
      if (result.rowCount === 0) throw new NotFoundError({ en: 'Record not found', hi: 'रिकॉर्ड नहीं मिला।' });
      return result.rows[0] as T;
    },
    async maybe<T>(sql: string, params: unknown[] = []) {
      const result = await client.query(sql, params as unknown[]);
      return (result.rows[0] as T) ?? null;
    },
  };
}

/** Read-only access outside a transaction (projections for pages). */
export function readDb(): Db {
  return wrap(getPool());
}

// ---------------------------------------------------------------- errors
/** An error message in English, or in English and Hindi. Errors a customer can meet carry both. */
export type ErrorText = string | { en: string; hi: string };

export class DomainError extends Error {
  code: string;
  status: number;
  /** The Hindi message, shown to visitors who chose Hindi (see command()). Null for staff-only errors. */
  hi: string | null;
  constructor(code: string, message: ErrorText, status = 422) {
    super(typeof message === 'string' ? message : message.en);
    this.code = code;
    this.status = status;
    this.hi = typeof message === 'string' ? null : message.hi;
  }
}
export class NotFoundError extends DomainError {
  constructor(message: ErrorText = { en: 'Not found', hi: 'यह नहीं मिला।' }) { super('not_found', message, 404); }
}
export class ForbiddenError extends DomainError {
  constructor(message: ErrorText = { en: 'You do not have access to this action', hi: 'आपको यह करने की अनुमति नहीं है।' }) { super('forbidden', message, 403); }
}
export class ConflictError extends DomainError {
  constructor(message: ErrorText = { en: 'Someone else changed this record. Reload to see the latest version.', hi: 'किसी और ने यह रिकॉर्ड बदल दिया है। नया रूप देखने के लिए पेज फिर से लोड करें।' }) {
    super('conflict', message, 409);
  }
}

/** Maps database guard failures (raised by triggers and checks) to domain errors with a readable message. */
export function translateDbError(error: unknown): unknown {
  if (error instanceof DomainError) return error;
  const e = error as { code?: string; message?: string; constraint?: string };
  if (e?.code === 'P0001') return new DomainError('rule', { en: e.message ?? 'Blocked by a system rule', hi: 'सिस्टम के एक नियम ने यह बदलाव रोक दिया।' }, 422);
  if (e?.code === '23514') {
    return new DomainError('rule', { en: `Blocked by a data rule (${e.constraint ?? 'check'})`, hi: 'दी गई जानकारी एक नियम पर खरी नहीं उतरी। विवरण जाँचकर फिर कोशिश करें।' }, 422);
  }
  if (e?.code === '23505') return new ConflictError({ en: 'This was already recorded.', hi: 'यह पहले ही दर्ज हो चुका है।' });
  return error;
}

// ---------------------------------------------------------------- transactions
export async function withTx<T>(actor: Actor, now: Date, fn: (ctx: Ctx) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  const ctx: Ctx = { db: wrap(client), actor, now, events: [], audits: [], after: [] };
  let result: T;
  try {
    // BEGIN and the session stamps travel in one round trip (simple protocol; values escaped by the driver).
    await client.query(
      `begin; select set_config('insure.actor', ${client.escapeLiteral(actor.id)}, true), set_config('insure.at', ${client.escapeLiteral(now.toISOString())}, true)`,
    );
    result = await fn(ctx);
    // Events, audits and COMMIT in one round trip: if any insert fails, the commit never runs and we roll back.
    await client.query([...flushStatements(ctx, client), 'commit'].join(';\n'));
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw translateDbError(error);
  } finally {
    client.release();
  }
  for (const task of ctx.after) {
    try { await task(); } catch (error) { console.error('Post-commit task failed', error); }
  }
  return result;
}

/** Runs a nested step as a different actor (e.g. `rule:STP@…`) inside the same transaction. */
export async function asActor<T>(ctx: Ctx, actor: Actor, fn: (inner: Ctx) => Promise<T>): Promise<T> {
  // Already stamped as this actor (e.g. the scheduler's own transactions): nothing to switch.
  if (actor.id === ctx.actor.id) return fn({ ...ctx, actor });
  await ctx.db.query("select set_config('insure.actor', $1, true)", [actor.id]);
  try {
    return await fn({ ...ctx, actor });
  } finally {
    await ctx.db.query("select set_config('insure.actor', $1, true)", [ctx.actor.id]);
  }
}

/** The outbox and audit inserts for a commit, in the order they were recorded (events first, then audits). */
function flushStatements(ctx: Ctx, client: pg.PoolClient): string[] {
  const at = client.escapeLiteral(ctx.now.toISOString());
  const out: string[] = [];
  if (ctx.events.length) {
    out.push(
      `insert into insure.domain_events(type, occurred_at, actor, record_ref, claim_id, renewal_id, policy_id, party_id, partner_ids, payload)
       select e.type, ${at}::timestamptz, e.actor, e.record_ref, e.claim_id, e.renewal_id, e.policy_id, e.party_id, coalesce(e.partner_ids, '{}'), coalesce(e.payload, '{}')
       from rows from (jsonb_to_recordset(${client.escapeLiteral(JSON.stringify(ctx.events))}::jsonb) as (type text, actor text, record_ref text, claim_id uuid, renewal_id uuid, policy_id uuid, party_id uuid, partner_ids uuid[], payload jsonb)) with ordinality as e
       order by e.ordinality`,
    );
    ctx.events.length = 0;
  }
  if (ctx.audits.length) {
    out.push(
      `insert into insure.audit_events(at, actor, actor_label, action, record_type, record_ref, reason, detail)
       select ${at}::timestamptz, a.actor, a.actor_label, a.action, a.record_type, a.record_ref, a.reason, coalesce(a.detail, '{}')
       from rows from (jsonb_to_recordset(${client.escapeLiteral(JSON.stringify(ctx.audits))}::jsonb) as (actor text, actor_label text, action text, record_type text, record_ref text, reason text, detail jsonb)) with ordinality as a
       order by a.ordinality`,
    );
    ctx.audits.length = 0;
  }
  return out;
}

export function emit(ctx: Ctx, type: string, refs: { recordRef?: string | null; claimId?: string | null; renewalId?: string | null; policyId?: string | null; partyId?: string | null; partnerIds?: Array<string | null | undefined> }, payload: unknown = {}) {
  ctx.events.push({
    type,
    actor: ctx.actor.id,
    record_ref: refs.recordRef ?? null,
    claim_id: refs.claimId ?? null,
    renewal_id: refs.renewalId ?? null,
    policy_id: refs.policyId ?? null,
    party_id: refs.partyId ?? null,
    partner_ids: (refs.partnerIds ?? []).filter((x): x is string => Boolean(x)),
    payload,
  });
}

export function audit(ctx: Ctx, action: string, recordType: string, recordRef: string | null, detail: unknown = {}, reason: string | null = null) {
  ctx.audits.push({ actor: ctx.actor.id, actor_label: ctx.actor.name, action, record_type: recordType, record_ref: recordRef, reason, detail });
}

export function newId(): string {
  return randomUUID();
}

/** Idempotent command wrapper (CLAUDE.md: every mutating endpoint takes an Idempotency-Key). */
export async function idempotent<T>(ctx: Ctx, command: string, key: string | null | undefined, request: unknown, fn: () => Promise<T>): Promise<T> {
  if (!key) return fn();
  const hash = JSON.stringify(request ?? null);
  const existing = await ctx.db.maybe<{ request_hash: string; response: T }>(
    'select request_hash, response from insure.idempotency_receipts where actor = $1 and command = $2 and key = $3',
    [ctx.actor.id, command, key],
  );
  if (existing) {
    if (existing.request_hash !== hash) throw new DomainError('idempotency', { en: 'This request key was already used for a different request.', hi: 'यह अनुरोध पहले किसी दूसरे काम के लिए भेजा जा चुका है। पेज फिर से लोड करके कोशिश करें।' }, 409);
    return existing.response;
  }
  const response = await fn();
  await ctx.db.query(
    'insert into insure.idempotency_receipts(key, actor, command, request_hash, response) values ($1, $2, $3, $4, $5)',
    [key, ctx.actor.id, command, hash, JSON.stringify(response ?? null)],
  );
  return response;
}
