// People (A1, §5.2, §5.3, §22.1): adding staff and console users on the role ladder, and importing policyholders
// who already hold cover so they can sign in to the customer portal.
//
// Accounts are created the way every existing account is: an insure.users row, the Supabase Auth user that backs
// it (password derived from the server secret, see auth/derive.ts) and the insure.user_passwords hash the sign-in
// page checks. Roles never become active from here: a new staff or console user gets a pending role request
// (requestRole, decided by a second person in Access reviews), and a policyholder import is approved as a batch by
// someone other than the person who staged it (assertMakerChecker here, and a check constraint in the database).
// Every step is audited.

import { createHash, randomUUID } from 'node:crypto';
import type { Ctx, Db } from '../db.ts';
import { DomainError, ForbiddenError, NotFoundError, audit, emit } from '../db.ts';
import { ROLE_LABELS, type Line, type Role, type UserActor } from '../core/types.ts';
import { formatINR } from '../core/money.ts';
import { assertMakerChecker, requireRole, requireUser } from '../policy.ts';
import { derivedPassword, ensureAuthUser } from '../auth/derive.ts';
import { ROLE_PASSWORD } from '../auth/sign-in-password.ts';
import { maybeLiveConfig, type AuthorityMatrix } from '../config.ts';
import { corePolicyConfig, fetchCorePolicy, type CoreConfig } from '../adapters/core-policy.ts';
import { messagingConfig } from '../adapters/messaging.ts';
import { DEFAULT_AUTHORITY_MATRIX } from './claims/checklists.ts';
import { notifyParty } from './notify.ts';
import { completeTasks, createTask } from './tasks.ts';
import { logReveal, requestRole } from './admin.ts';
import { accountKindFor, assertCanPropose, authorityCap } from './role-ladder.ts';
import {
  planRows, readEmail, readMobile, reconcileWithCore,
  type CheckedRow, type CoreDifference, type ImportRowData, type OnFile, type PlannedRow, type RowPlan,
} from '../import/policyholders.ts';

export const IMPORT_ROLES: Role[] = ['user_admin', 'security_admin'];
/** Who may approve or reject a batch: an admin other than the uploader, or the operations manager (the admin's checker). */
export const IMPORT_DECIDER_ROLES: Role[] = [...IMPORT_ROLES, 'claims_manager'];
const LINES: Line[] = ['health', 'motor'];

// ================================================================================================ add a user

export type NewPersonInput = {
  displayName: string;
  email: string;
  mobile: string;
  title: string | null;
  role: Role;
  lines: Line[];
  regions: string[];
  authorityLimitPaise: number;
  reason: string;
  expiresAt?: string | null;
};

export type NewPersonResult = { userId: string; assignmentId: string; kind: 'staff' | 'admin'; roleLabel: string };

async function authorityMatrix(db: Db): Promise<AuthorityMatrix> {
  const live = await maybeLiveConfig<AuthorityMatrix>('authority_matrix', 'default', db).catch(() => null);
  return live?.body ?? DEFAULT_AUTHORITY_MATRIX;
}

/** The authority cap a proposer may give for each role they can propose (paise; 0 when the role carries none). */
export async function authorityCaps(db: Db, actor: UserActor, roles: Role[]): Promise<Record<string, number>> {
  const matrix = await authorityMatrix(db);
  return Object.fromEntries(roles.map((r) => [r, authorityCap(r, matrix, actor)]));
}

/**
 * Adds a staff or console user and requests their first role. The proposer must sit above the role on the ladder;
 * an operations proposer can only add people within their own lines and regions, with authority no higher than
 * their own and the delegation matrix. The account exists at once but carries no role until a second person
 * approves the request.
 */
export async function addPerson(ctx: Ctx, input: NewPersonInput): Promise<NewPersonResult> {
  const actor = requireUser(ctx.actor);
  assertCanPropose(actor, input.role);
  const kind = accountKindFor(input.role);
  if (kind !== 'staff' && kind !== 'admin') throw new ForbiddenError('Customers join through the policyholder import, partners through partner onboarding.');

  const displayName = input.displayName.trim().replace(/\s+/g, ' ');
  if (displayName.length < 2 || displayName.length > 120) throw new DomainError('invalid', 'Enter the person\'s full name.');
  const email = readEmail(input.email);
  if (!email) throw new DomainError('invalid', 'Enter a valid work email.');
  const mobile = readMobile(input.mobile);
  if (!mobile) throw new DomainError('invalid', 'Enter a 10-digit mobile number.');
  const reason = input.reason.trim();
  if (reason.length < 5) throw new DomainError('invalid', 'Record why this person needs access (at least 5 characters).');

  // Role plus attributes (§5.3): an operations proposer passes on only the scope they hold themselves.
  const lines = [...new Set(input.lines)].filter((l) => LINES.includes(l));
  if (!lines.length) throw new DomainError('invalid', 'Choose at least one line of business.');
  let regions = [...new Set(input.regions.map((r) => r.trim().toLowerCase()).filter(Boolean))];
  if (actor.userKind === 'staff') {
    if (lines.some((l) => !actor.lines.includes(l))) throw new ForbiddenError('You can only add people for the lines you work on.');
    if (actor.regions.length) {
      if (!regions.length) regions = [...actor.regions];
      if (regions.some((r) => !actor.regions.includes(r))) throw new ForbiddenError('You can only add people for the regions you cover.');
    }
  }

  const authority = Math.max(0, Math.round(input.authorityLimitPaise || 0));
  if (authority > 0) {
    const cap = authorityCap(input.role, await authorityMatrix(ctx.db), actor);
    if (authority > cap) {
      throw new DomainError('authority', cap > 0
        ? `A ${ROLE_LABELS[input.role]} can be given at most ${formatINR(cap)} of approval authority by you.`
        : `A ${ROLE_LABELS[input.role]} does not carry approval authority.`, 403);
    }
  }

  const clash = await ctx.db.maybe<{ what: string | null }>(
    `select case
              when exists (select 1 from insure.users where lower(email) = $1) then 'email'
              when exists (select 1 from auth.users where lower(email) = $1) then 'identity'
              when exists (select 1 from insure.users u where u.kind = $3 and right(regexp_replace(coalesce(u.mobile, ''), '\\D', '', 'g'), 10) = $2) then 'mobile'
            end as what`,
    [email, mobile, kind]);
  if (clash?.what === 'email') throw new DomainError('duplicate', 'Someone on the portal already uses this email. Manage their access from Users & roles instead.', 409);
  if (clash?.what === 'identity') throw new DomainError('duplicate', 'This email already has a sign-in identity the portal did not create. Use another email.', 409);
  if (clash?.what === 'mobile') throw new DomainError('duplicate', 'Another account on this front door already signs in with this mobile.', 409);

  const id = randomUUID();
  await ctx.db.query(
    `insert into insure.users(id, email, display_name, title, mobile, kind, lines, regions, authority_limit_paise, language, active, mfa_enrolled, onboarded_at, created_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,'en',true,false,$10,$10)`,
    [id, email, displayName, input.title?.trim() || ROLE_LABELS[input.role], mobile, kind, lines, regions, authority, ctx.now.toISOString()]);
  // Sign-in, exactly as for every existing account: the auth user (derived password) and the password hash.
  await ensureAuthUser(ctx.db, { id, email });
  await ctx.db.query("insert into insure.user_passwords(user_id, hash) values ($1, extensions.crypt($2, extensions.gen_salt('bf')))", [id, ROLE_PASSWORD]);

  // The role goes through the same request and second-person approval as every other grant.
  const assignmentId = await requestRole(ctx, id, input.role, { reason, expiresAt: input.expiresAt || null });
  audit(ctx, 'user.created', 'user', id, { kind, role: input.role, lines, regions, authorityLimitPaise: authority, addedAs: actor.roles }, reason);
  emit(ctx, 'access.user_created', { recordRef: id }, { kind, role: input.role });
  return { userId: id, assignmentId, kind, roleLabel: ROLE_LABELS[input.role] };
}

// ================================================================================================ policyholder import

export type CoreCheck =
  | { source: 'portal' }
  | { source: 'core'; system: string; fetchedAt: string; differences: CoreDifference[] }
  | { source: 'core_unavailable'; system: string; reason: string }
  | { source: 'not_checked' };

export type CoreCheckedRow = CheckedRow & { core: CoreCheck };

const CORE_REASON: Record<string, string> = {
  timeout: 'did not answer in time', network: 'could not be reached', unauthorised: 'refused the portal\'s key',
  server_error: 'reported an error', invalid_response: 'sent an answer the portal could not read', skipped: 'was not asked after repeated failures',
};

/**
 * Asks the core policy system about every row that passed the file checks, before any transaction opens. Where it
 * answers, its values replace the file's; an unknown policy number is an error; when it cannot answer the row keeps
 * the file's values with a warning for the approver (rule 9). Without a configured core system nothing is asked.
 */
export async function checkRowsWithCore(rows: CheckedRow[], today: string, opts: { config?: CoreConfig | null; fetchImpl?: typeof fetch } = {}):
  Promise<{ source: 'core' | 'portal'; system: string | null; rows: CoreCheckedRow[] }> {
  const config = opts.config === undefined ? corePolicyConfig() : opts.config;
  if (!config) return { source: 'portal', system: null, rows: rows.map((r) => ({ ...r, core: r.data ? { source: 'portal' } : { source: 'not_checked' } })) };
  const system = new URL(config.baseUrl).host;
  const out: CoreCheckedRow[] = rows.map((r) => ({ ...r, core: { source: 'not_checked' } }));
  const todo = out.filter((r) => r.data);
  let failures = 0;
  let cursor = 0;
  const worker = async () => {
    while (cursor < todo.length) {
      const row = todo[cursor++];
      const data = row.data!;
      if (failures >= 3) {
        row.core = { source: 'core_unavailable', system, reason: 'skipped' };
        row.warnings.push(`The core policy system ${CORE_REASON.skipped}. The file's values are used. Check this row before approving.`);
        continue;
      }
      const lookup = await fetchCorePolicy(data.policyNo, { config, fetchImpl: opts.fetchImpl });
      if (lookup.source === 'core') {
        failures = 0;
        const r = reconcileWithCore(data, lookup.policy, today);
        row.core = { source: 'core', system, fetchedAt: lookup.fetchedAt, differences: r.differences };
        if (r.errors.length) { row.errors.push(...r.errors); row.data = null; continue; }
        row.data = r.data;
        if (r.differences.length) row.warnings.push(`The core policy system differs from the file on ${r.differences.map((d) => d.field.toLowerCase()).join(', ')}. Its values are used.`);
      } else if (lookup.source === 'core_unavailable' && lookup.reason === 'not_found') {
        failures = 0;
        row.core = { source: 'core', system, fetchedAt: new Date().toISOString(), differences: [] };
        row.errors.push(`The core policy system has no policy ${data.policyNo}.`);
        row.data = null;
      } else if (lookup.source === 'core_unavailable') {
        failures += 1;
        row.core = { source: 'core_unavailable', system, reason: lookup.reason };
        row.warnings.push(`The core policy system ${CORE_REASON[lookup.reason] ?? 'could not answer'}. The file's values are used. Check this row before approving.`);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(6, todo.length) }, worker));
  return { source: 'core', system, rows: out };
}

function digits10(column: string): string {
  return `right(regexp_replace(coalesce(${column}, ''), '\\D', '', 'g'), 10)`;
}

/** Everything on file that the rows could match, in six set-based queries. */
export async function loadOnFile(db: Db, rows: ImportRowData[]): Promise<OnFile> {
  const policyNos = [...new Set(rows.map((r) => r.policyNo))];
  const mobiles = [...new Set(rows.map((r) => r.mobile))];
  const emails = [...new Set(rows.map((r) => r.email))];
  const [policies, parties] = await Promise.all([
    db.query<OnFile['policies'][number]>(
      `select p.policy_no as "policyNo", p.party_id as "partyId", py.party_no as "partyNo"
         from insure.policies p join insure.parties py on py.id = p.party_id where p.policy_no = any($1::text[])`, [policyNos]),
    db.query<OnFile['parties'][number]>(
      `select id, party_no as "partyNo", name, dob::text as dob, nullif(${digits10('mobile')}, '') as mobile, lower(email) as email
         from insure.parties where ${digits10('mobile')} = any($1::text[]) or lower(email) = any($2::text[])`, [mobiles, emails]),
  ]);
  const partyIds = parties.map((p) => p.id);
  const [usersByEmail, customerUsersByMobile, customerUsersByParty, authEmails] = await Promise.all([
    db.query<OnFile['usersByEmail'][number]>(
      'select id, lower(email) as email, kind, party_id as "partyId" from insure.users where lower(email) = any($1::text[])',
      [[...emails, ...parties.map((p) => p.email).filter((e): e is string => Boolean(e))]]),
    db.query<OnFile['customerUsersByMobile'][number]>(
      `select u.id, ${digits10("coalesce(nullif(u.mobile, ''), p.mobile)")} as mobile, u.party_id as "partyId"
         from insure.users u left join insure.parties p on p.id = u.party_id
        where u.kind = 'customer' and ${digits10("coalesce(nullif(u.mobile, ''), p.mobile)")} = any($1::text[])`, [mobiles]),
    db.query<OnFile['customerUsersByParty'][number]>(
      `select id, party_id as "partyId", lower(email) as email from insure.users where kind = 'customer' and party_id = any($1::uuid[])`, [partyIds]),
    db.query<OnFile['authEmails'][number]>(
      `select lower(email) as email, coalesce(raw_user_meta_data->>'insure_portal', 'false') = 'true' as mine
         from auth.users where lower(email) = any($1::text[])`, [emails]),
  ]);
  return { policies, parties, usersByEmail, customerUsersByMobile, customerUsersByParty, authEmails };
}

export type StageInput = {
  fileName: string;
  format: 'xlsx' | 'csv';
  bytes: Uint8Array;
  rows: CoreCheckedRow[];
  coreSource: 'core' | 'portal';
  coreSystem: string | null;
  ignoredColumns: string[];
};

/**
 * Stages a checked file as a batch for a second person to approve. Rows are matched against what is on file now;
 * the preview shows each row's problems and what approval will do. A file with nothing importable is recorded and
 * closed at once, so it never waits in anyone's queue.
 */
export async function stagePolicyholderImport(ctx: Ctx, input: StageInput): Promise<{ batchId: string; batchNo: string; ready: number }> {
  const actor = requireRole(ctx.actor, ...IMPORT_ROLES);
  const sha256 = createHash('sha256').update(input.bytes).digest('hex');
  const waiting = await ctx.db.maybe<{ batch_no: string }>("select batch_no from insure.import_batches where file_sha256 = $1 and status = 'pending_approval'", [sha256]);
  if (waiting) throw new DomainError('duplicate', `This file is already waiting for approval as ${waiting.batch_no}.`, 409);

  const ready = input.rows.filter((r) => r.data);
  const planned = planRows(ready.map((r) => ({ rowNo: r.rowNo, data: r.data! })), await loadOnFile(ctx.db, ready.map((r) => r.data!)));
  const planOf = new Map(planned.map((p) => [p.rowNo, p]));
  const rows = input.rows.map((r) => {
    const p = planOf.get(r.rowNo);
    const errors = [...r.errors, ...(p?.errors ?? [])];
    return { row_no: r.rowNo, label: r.label, data: r.data, errors, warnings: [...r.warnings, ...(p?.warnings ?? [])], plan: errors.length ? null : (p?.plan ?? null), core: r.core };
  });
  const readyCount = rows.filter((r) => r.plan).length;
  const errorCount = rows.length - readyCount;

  const batch = await ctx.db.one<{ id: string; batch_no: string }>(
    `insert into insure.import_batches(batch_no, file_name, file_format, file_sha256, file_bytes, row_count, ready_count, error_count, core_source, core_system,
                                       status, uploaded_by, uploaded_at, decided_by, decided_at, decision_note, result)
     values ('IMP-' || nextval('insure.import_batch_no_seq'), $1, $2, $3, $4, $5, $6, $7, $8, $9,
             case when $6 = 0 then 'withdrawn' else 'pending_approval' end, $10, $11,
             case when $6 = 0 then $10::uuid end, case when $6 = 0 then $11::timestamptz end,
             case when $6 = 0 then 'Closed at upload: no row could be imported.' end, $12)
     returning id, batch_no`,
    [input.fileName.slice(0, 200), input.format, sha256, input.bytes.length, rows.length, readyCount, errorCount, input.coreSource, input.coreSystem,
      actor.id, ctx.now.toISOString(), JSON.stringify({ ignoredColumns: input.ignoredColumns })]);
  await ctx.db.query(
    `insert into insure.import_batch_rows(batch_id, row_no, label, data, errors, warnings, plan, core)
     select $1, x.row_no, x.label, x.data, x.errors, x.warnings, x.plan, x.core
       from jsonb_to_recordset($2::jsonb) as x(row_no int, label jsonb, data jsonb, errors jsonb, warnings jsonb, plan jsonb, core jsonb)`,
    [batch.id, JSON.stringify(rows)]);

  if (readyCount > 0) {
    await createTask(ctx, {
      type: 'import_approval', title: `Approve policyholder import ${batch.batch_no}`, recordType: 'import_batch', recordId: batch.id, recordRef: batch.batch_no,
      queueRole: 'claims_manager', dueAt: new Date(ctx.now.getTime() + 86_400_000), priority: 2, payload: { rows: readyCount },
    });
  }
  audit(ctx, 'people.import_staged', 'import_batch', batch.batch_no,
    { rows: rows.length, ready: readyCount, needFixing: errorCount, coreSource: input.coreSource, format: input.format, sha256 });
  return { batchId: batch.id, batchNo: batch.batch_no, ready: readyCount };
}

type BatchRow = { id: string; batch_no: string; status: string; uploaded_by: string; result: Record<string, unknown> };

async function lockBatch(ctx: Ctx, batchNo: string): Promise<BatchRow> {
  const b = await ctx.db.maybe<BatchRow>('select id, batch_no, status, uploaded_by::text, result from insure.import_batches where batch_no = $1 for update', [batchNo]);
  if (!b) throw new NotFoundError('That import batch does not exist.');
  if (b.status !== 'pending_approval') throw new DomainError('state', 'This import batch has already been decided.', 409);
  return b;
}

export type ImportResult = {
  newCustomers: number; existingCustomers: number; accounts: number; policies: number; policiesOnFile: number;
  skipped: number; welcome: { queued: number; inApp: number; notSent: number };
};

/** The uploader takes back a batch nobody has decided yet. */
export async function withdrawPolicyholderImport(ctx: Ctx, batchNo: string, note: string) {
  const actor = requireRole(ctx.actor, ...IMPORT_ROLES);
  const b = await lockBatch(ctx, batchNo);
  if (b.uploaded_by !== actor.id) throw new ForbiddenError('Only the person who uploaded a batch can withdraw it. Reject it instead.');
  await ctx.db.query("update insure.import_batches set status = 'withdrawn', decided_by = $2, decided_at = $3, decision_note = $4 where id = $1",
    [b.id, actor.id, ctx.now.toISOString(), note.trim() || null]);
  await completeTasks(ctx, b.id, ['import_approval']);
  audit(ctx, 'people.import_withdrawn', 'import_batch', b.batch_no, {}, note.trim() || null);
}

/** A second person rejects the batch. Nothing is created. */
export async function rejectPolicyholderImport(ctx: Ctx, batchNo: string, note: string) {
  const actor = requireRole(ctx.actor, ...IMPORT_DECIDER_ROLES);
  const b = await lockBatch(ctx, batchNo);
  assertMakerChecker(b.uploaded_by, actor, 'import batch');
  if (note.trim().length < 5) throw new DomainError('invalid', 'Say why the batch is rejected (at least 5 characters).');
  await ctx.db.query("update insure.import_batches set status = 'rejected', decided_by = $2, decided_at = $3, decision_note = $4 where id = $1",
    [b.id, actor.id, ctx.now.toISOString(), note.trim()]);
  await completeTasks(ctx, b.id, ['import_approval']);
  audit(ctx, 'people.import_rejected', 'import_batch', b.batch_no, {}, note.trim());
}

/** Where the welcome message sends people to sign in. */
function signInPlace(): string | { en: string; hi: string } {
  const base = messagingConfig().baseUrl;
  return base ? `${base}/sign-in` : { en: 'the Abhaya Insurance website', hi: 'अभय इंश्योरेंस की वेबसाइट' };
}

/**
 * A second person approves the batch. In this one transaction every ready row is matched again against what is on
 * file now (a row that no longer fits is skipped with the reason), then parties, customer accounts with their
 * sign-in, the policyholder role, policies and insured members are created, and each new account is sent the
 * welcome message through the normal messaging outbox. All of it commits together or not at all.
 */
export async function approvePolicyholderImport(ctx: Ctx, batchNo: string, note: string): Promise<ImportResult> {
  const actor = requireRole(ctx.actor, ...IMPORT_DECIDER_ROLES);
  const b = await lockBatch(ctx, batchNo);
  assertMakerChecker(b.uploaded_by, actor, 'import batch');
  const at = ctx.now.toISOString();

  const staged = await ctx.db.query<{ row_no: number; data: ImportRowData }>(
    'select row_no, data from insure.import_batch_rows where batch_id = $1 and plan is not null order by row_no', [b.id]);
  if (!staged.length) throw new DomainError('state', 'This batch has no rows to import.');
  const fresh: PlannedRow[] = planRows(staged.map((r) => ({ rowNo: r.row_no, data: r.data })), await loadOnFile(ctx.db, staged.map((r) => r.data)));

  // ---- decide ids for everything this approval creates
  const newParty = new Map<string, string>();          // mobile → new party id
  const accountFor = new Map<string, { userId: string; email: string; name: string; language: 'en' | 'hi'; mobile: string; policyNo: string }>(); // party id → new account
  const outcomes: Array<{ row_no: number; outcome: unknown }> = [];
  type Ready = { row: PlannedRow; plan: RowPlan; partyId: string; policyId: string | null };
  const ready: Ready[] = [];
  for (const row of fresh) {
    if (!row.plan) { outcomes.push({ row_no: row.rowNo, outcome: { status: 'skipped', errors: row.errors } }); continue; }
    const plan = row.plan;
    let partyId = plan.partyId;
    if (!partyId) {
      partyId = newParty.get(row.data.mobile) ?? randomUUID();
      newParty.set(row.data.mobile, partyId);
    }
    if (plan.account === 'new' && !accountFor.has(partyId)) {
      accountFor.set(partyId, { userId: randomUUID(), email: plan.accountEmail, name: row.data.fullName, language: row.data.language, mobile: row.data.mobile, policyNo: row.data.policyNo });
    }
    ready.push({ row, plan, partyId, policyId: plan.policy === 'new' ? randomUUID() : null });
  }

  // ---- parties (new customers), numbered from the portal's own sequence
  const partyRows = [...newParty.entries()].map(([mobile, id]) => {
    const d = ready.find((r) => r.partyId === id)!.row.data;
    return { id, name: d.fullName, dob: d.dob, mobile, email: d.email, city: d.city, language: d.language };
  });
  const partyNos = new Map<string, string>();
  if (partyRows.length) {
    const inserted = await ctx.db.query<{ id: string; party_no: string }>(
      `insert into insure.parties(id, party_no, type, name, dob, mobile, email, city, language, kyc_status, preferred_channel, created_at, created_by, channel, updated_at, updated_by)
       select x.id, 'CUST-' || nextval('insure.party_no_seq'), 'person', x.name, x.dob, x.mobile, x.email, x.city, x.language, 'verified', 'sms', $2, $3, 'portal_import', $2, $3
         from jsonb_to_recordset($1::jsonb) as x(id uuid, name text, dob date, mobile text, email text, city text, language text)
       returning id, party_no`,
      [JSON.stringify(partyRows), at, actor.id]);
    for (const p of inserted) partyNos.set(p.id, p.party_no);
  }

  // ---- customer accounts, signed in exactly like every other account (auth user + password hash)
  const accounts = [...accountFor.entries()].map(([partyId, a]) => ({ id: a.userId, partyId, ...a, password: derivedPassword(a.userId) }));
  if (accounts.length) {
    const json = JSON.stringify(accounts);
    await ctx.db.query(
      // The sign-in mobile is the one on the customer record (the row's for a new customer, the one on file otherwise),
      // the same number the welcome message goes to.
      `insert into insure.users(id, email, display_name, title, mobile, kind, party_id, language, active, onboarded_at, created_at)
       select x.id, x.email, x.name, 'Policyholder', coalesce(nullif(p.mobile, ''), x.mobile), 'customer', x."partyId", x.language, true, $2, $2
         from jsonb_to_recordset($1::jsonb) as x(id uuid, email text, name text, mobile text, "partyId" uuid, language text)
         join insure.parties p on p.id = x."partyId"`, [json, at]);
    await ctx.db.query(
      `insert into auth.users(id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, confirmation_token, recovery_token, email_change, email_change_token_new,
          raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
       select x.id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x.email, extensions.crypt(x.password, extensions.gen_salt('bf')), now(), '', '', '', '',
          '{"provider":"email","providers":["email"]}', '{"insure_portal":true}', now(), now()
         from jsonb_to_recordset($1::jsonb) as x(id uuid, email text, password text)`, [json]);
    await ctx.db.query(
      `insert into auth.identities(provider_id, user_id, identity_data, provider, created_at, updated_at)
       select x.id::text, x.id, jsonb_build_object('sub', x.id::text, 'email', x.email, 'email_verified', true), 'email', now(), now()
         from jsonb_to_recordset($1::jsonb) as x(id uuid, email text)`, [json]);
    await ctx.db.query(
      `insert into insure.user_passwords(user_id, hash)
       select x.id, extensions.crypt($2, extensions.gen_salt('bf')) from jsonb_to_recordset($1::jsonb) as x(id uuid)`, [json, ROLE_PASSWORD]);
    // Maker-checker on the grant too: staged by the uploader, approved by this person.
    await ctx.db.query(
      `insert into insure.role_assignments(user_id, role, status, granted_by, approved_by, granted_at)
       select x.id, 'policyholder', 'active', $2, $3, $4 from jsonb_to_recordset($1::jsonb) as x(id uuid)`, [json, b.uploaded_by, actor.id, at]);
  }

  // ---- policies and insured members
  const policies = ready.filter((r) => r.policyId).map((r) => {
    const d = r.row.data;
    const t = d.coreTerms;
    const risk = d.vehicle ? {
      regNo: d.vehicle.regNo, make: d.vehicle.make, model: d.vehicle.model, use: d.vehicle.use ?? 'private',
      ...(d.vehicle.manufactureYear ? { manufactureYear: d.vehicle.manufactureYear } : {}), ...(d.vehicle.cc ? { cc: d.vehicle.cc } : {}),
      idvPaise: d.vehicle.idvPaise ?? d.sumInsuredPaise,
    } : {};
    return {
      id: r.policyId, policyNo: d.policyNo, partyId: r.partyId, productCode: d.productCode, line: d.line, planName: d.productName,
      start: d.coverStart, end: d.coverEnd, inception: t?.firstInception ?? d.coverStart, si: d.sumInsuredPaise, cb: t?.cumulativeBonusPaise ?? 0,
      premium: d.premiumPaise, mode: t?.premiumMode ?? 'annual', status: t?.status ?? 'active', addOns: t?.addOns ?? [], deductible: t?.deductiblePaise ?? 0,
      copay: t?.copayPercent ?? 0, wording: t?.wordingVersion ?? null, financier: t?.financier ?? null, risk,
    };
  });
  if (policies.length) {
    await ctx.db.query(
      `insert into insure.policies(id, policy_no, party_id, product_code, line, plan_name, period_start, period_end, first_inception, sum_insured_paise,
                                   cumulative_bonus_paise, premium_paise, premium_mode, status, wording_version, add_ons, deductible_paise, copay_percent,
                                   risk, financier, issued_at, created_at)
       select x.id, x."policyNo", x."partyId", x."productCode", x.line, x."planName", x.start, x."end", x.inception, x.si,
              x.cb, x.premium, x.mode, x.status, coalesce(x.wording, pr.wording_version),
              array(select jsonb_array_elements_text(x."addOns")), x.deductible, x.copay, x.risk, x.financier, x.start::timestamptz, $2
         from jsonb_to_recordset($1::jsonb) as x(id uuid, "policyNo" text, "partyId" uuid, "productCode" text, line text, "planName" text, start date, "end" date,
                                                 inception date, si bigint, cb bigint, premium bigint, mode text, status text, wording text, "addOns" jsonb,
                                                 deductible bigint, copay int, risk jsonb, financier text)
         join insure.products pr on pr.code = x."productCode"`,
      [JSON.stringify(policies), at]);
    const members = ready.filter((r) => r.policyId && r.row.data.line === 'health').flatMap((r) => r.row.data.members.map((m, i) => ({
      policyId: r.policyId, memberNo: m.memberNo ?? `M${i + 1}`, name: m.name, relation: m.relation, dob: m.dob,
      coveredSince: m.coveredSince ?? r.row.data.coreTerms?.firstInception ?? r.row.data.coverStart, preExisting: m.preExisting ?? [],
    })));
    if (members.length) {
      await ctx.db.query(
        `insert into insure.insured_members(policy_id, member_no, name, relation, dob, covered_since, pre_existing, active)
         select x."policyId", x."memberNo", x.name, x.relation, x.dob, x."coveredSince", array(select jsonb_array_elements_text(x."preExisting")), true
           from jsonb_to_recordset($1::jsonb) as x("policyId" uuid, "memberNo" text, name text, relation text, dob date, "coveredSince" date, "preExisting" jsonb)`,
        [JSON.stringify(members)]);
    }
  }

  // ---- welcome messages through the outbox (sent after commit; an unapproved or missing template is not sent)
  const welcome = { queued: 0, inApp: 0, notSent: 0 };
  const welcomeOf = new Map<string, string>();
  const place = signInPlace();
  for (const [partyId, a] of accountFor) {
    const r = await notifyParty(ctx, {
      partyId, template: 'account.welcome', recordRef: a.policyNo,
      vars: { name: a.name.split(' ')[0], policy_no: a.policyNo, sign_in: place },
    });
    const status = r.status === 'queued' ? 'queued' : r.status === 'sent' ? 'in_app' : 'not_sent';
    welcomeOf.set(partyId, status);
    if (status === 'queued') welcome.queued += 1; else if (status === 'in_app') welcome.inApp += 1; else welcome.notSent += 1;
  }

  // ---- outcomes, the batch, the queue and the trail
  for (const r of ready) {
    outcomes.push({
      row_no: r.row.rowNo,
      outcome: {
        status: 'imported', partyNo: partyNos.get(r.partyId) ?? r.plan.partyNo, customer: r.plan.customer, policy: r.plan.policy,
        account: accountFor.get(r.partyId)?.policyNo === r.row.data.policyNo ? 'new' : 'existing',
        welcome: accountFor.get(r.partyId)?.policyNo === r.row.data.policyNo ? (welcomeOf.get(r.partyId) ?? null) : null,
      },
    });
  }
  await ctx.db.query(
    `update insure.import_batch_rows r set outcome = x.outcome
       from jsonb_to_recordset($2::jsonb) as x(row_no int, outcome jsonb) where r.batch_id = $1 and r.row_no = x.row_no`,
    [b.id, JSON.stringify(outcomes)]);

  const result: ImportResult = {
    newCustomers: partyRows.length,
    existingCustomers: new Set(ready.filter((r) => r.plan.customer === 'existing').map((r) => r.partyId)).size,
    accounts: accounts.length,
    policies: policies.length,
    policiesOnFile: ready.filter((r) => !r.policyId).length,
    skipped: fresh.filter((r) => !r.plan).length,
    welcome,
  };
  await ctx.db.query("update insure.import_batches set status = 'approved', decided_by = $2, decided_at = $3, decision_note = $4, result = result || $5::jsonb where id = $1",
    [b.id, actor.id, at, note.trim() || null, JSON.stringify(result)]);
  await completeTasks(ctx, b.id, ['import_approval']);

  for (const a of accounts) audit(ctx, 'user.created', 'user', a.id, { kind: 'customer', role: 'policyholder', via: b.batch_no });
  for (const p of policies) {
    emit(ctx, 'policy.imported', { recordRef: p.policyNo, policyId: p.id, partyId: p.partyId }, { batch: b.batch_no });
  }
  audit(ctx, 'people.import_approved', 'import_batch', b.batch_no, { ...result, uploadedBy: b.uploaded_by }, note.trim() || null);
  return result;
}

/** The real mobile, email and date of birth of one staged row, after logging who asked and why (rule 6). */
export async function revealImportRow(ctx: Ctx, batchNo: string, rowNo: number, reason: string): Promise<{ mobile: string; email: string; dob: string }> {
  requireRole(ctx.actor, ...IMPORT_ROLES, 'compliance_auditor');
  const row = await ctx.db.maybe<{ data: ImportRowData | null }>(
    'select r.data from insure.import_batch_rows r join insure.import_batches b on b.id = r.batch_id where b.batch_no = $1 and r.row_no = $2',
    [batchNo, rowNo]);
  if (!row) throw new NotFoundError('That row is not in this batch.');
  if (!row.data) throw new DomainError('invalid', 'This row could not be read, so there is nothing to show.');
  await logReveal(ctx, { recordType: 'import_batch', recordRef: `${batchNo}#${rowNo}`, field: 'mobile, email, date of birth', reason });
  const d = row.data;
  return { mobile: `+91 ${d.mobile.slice(0, 5)} ${d.mobile.slice(5)}`, email: d.email, dob: d.dob };
}
