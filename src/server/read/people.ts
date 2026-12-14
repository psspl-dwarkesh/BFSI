// Read models for bringing people into the portal (A1 People and the claims manager's team page). Read-only.
// Personal fields of staged policyholders are masked here, on the server: the real mobile, email and date of birth
// never reach the browser unless someone reveals a row with a logged reason (domain/people.ts revealImportRow).
import 'server-only';
import type { Db } from '../db.ts';
import type { Role, UserActor } from '../core/types.ts';
import { claimScope, maskEmail, maskMobile } from '../policy.ts';
import { ADDS } from '../domain/role-ladder.ts';
import { CLOSED_CLAIM_STATUSES, assignBlock, handlerRoles } from '../domain/claims/assignment.ts';
import { describePlan, type ImportRowData, type RowPlan } from '../import/policyholders.ts';
import type { CoreCheck, ImportResult } from '../domain/people.ts';

export type ImportBatchStatus = 'pending_approval' | 'approved' | 'rejected' | 'withdrawn';

export type ImportBatchSummary = {
  id: string;
  batchNo: string;
  fileName: string;
  fileFormat: 'xlsx' | 'csv';
  status: ImportBatchStatus;
  rowCount: number;
  readyCount: number;
  errorCount: number;
  coreSource: 'core' | 'portal';
  coreSystem: string | null;
  uploadedById: string;
  uploadedBy: string;
  uploadedAt: string;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  result: Partial<ImportResult> & { ignoredColumns?: string[] };
};

const BATCH_COLUMNS = `b.id, b.batch_no as "batchNo", b.file_name as "fileName", b.file_format as "fileFormat", b.status,
  b.row_count as "rowCount", b.ready_count as "readyCount", b.error_count as "errorCount", b.core_source as "coreSource", b.core_system as "coreSystem",
  b.uploaded_by::text as "uploadedById", up.display_name as "uploadedBy", b.uploaded_at::text as "uploadedAt",
  dn.display_name as "decidedBy", b.decided_at::text as "decidedAt", b.decision_note as "decisionNote", b.result`;

export function importBatches(db: Db, limit = 25): Promise<ImportBatchSummary[]> {
  return db.query<ImportBatchSummary>(
    `select ${BATCH_COLUMNS}
       from insure.import_batches b
       join insure.users up on up.id = b.uploaded_by
       left join insure.users dn on dn.id = b.decided_by
      order by (b.status = 'pending_approval') desc, b.uploaded_at desc
      limit $1`, [limit]);
}

export type ImportRowView = {
  rowNo: number;
  name: string;
  policyNo: string;
  mobile: string;
  email: string;
  dob: string;
  readable: boolean;
  productCode: string | null;
  line: 'health' | 'motor' | null;
  coverStart: string | null;
  coverEnd: string | null;
  sumInsuredPaise: number | null;
  members: string[];
  vehicle: string | null;
  errors: string[];
  warnings: string[];
  plan: RowPlan | null;
  planText: string | null;
  core: CoreCheck;
  outcome: { status: 'imported' | 'skipped'; partyNo?: string | null; account?: 'new' | 'existing'; welcome?: string | null; errors?: string[] } | null;
};

const RELATION_LABEL: Record<string, string> = {
  self: 'Self', spouse: 'Spouse', son: 'Son', daughter: 'Daughter', child: 'Child', father: 'Father', mother: 'Mother',
  father_in_law: 'Father-in-law', mother_in_law: 'Mother-in-law', brother: 'Brother', sister: 'Sister', other: 'Member',
};

/** Date of birth with only the year visible. */
export function maskDob(day: string | null | undefined): string {
  return day ? `••/••/${day.slice(0, 4)}` : '—';
}

export async function importBatchDetail(db: Db, batchNo: string): Promise<{ batch: ImportBatchSummary; rows: ImportRowView[] } | null> {
  const batch = await db.maybe<ImportBatchSummary>(
    `select ${BATCH_COLUMNS}
       from insure.import_batches b
       join insure.users up on up.id = b.uploaded_by
       left join insure.users dn on dn.id = b.decided_by
      where b.batch_no = $1`, [batchNo]);
  if (!batch) return null;
  const raw = await db.query<{ row_no: number; label: { name?: string; policyNo?: string }; data: ImportRowData | null; errors: string[]; warnings: string[]; plan: RowPlan | null; core: CoreCheck; outcome: ImportRowView['outcome'] }>(
    'select row_no, label, data, errors, warnings, plan, core, outcome from insure.import_batch_rows where batch_id = $1 order by row_no', [batch.id]);
  const rows = raw.map((r): ImportRowView => {
    const d = r.data;
    return {
      rowNo: r.row_no,
      name: d?.fullName ?? r.label?.name ?? '',
      policyNo: d?.policyNo ?? r.label?.policyNo ?? '',
      mobile: d ? maskMobile(d.mobile) : '—',
      email: d ? maskEmail(d.email) : '—',
      dob: d ? maskDob(d.dob) : '—',
      readable: Boolean(d),
      productCode: d?.productCode ?? null,
      line: d?.line ?? null,
      coverStart: d?.coverStart ?? null,
      coverEnd: d?.coverEnd ?? null,
      sumInsuredPaise: d?.sumInsuredPaise ?? null,
      // Relations only: family members' names and dates of birth stay out of the list.
      members: d?.line === 'health' ? d.members.map((m) => RELATION_LABEL[m.relation] ?? 'Member') : [],
      vehicle: d?.vehicle ? `${d.vehicle.regNo} · ${d.vehicle.make} ${d.vehicle.model}` : null,
      errors: r.errors ?? [],
      warnings: r.warnings ?? [],
      plan: r.plan,
      planText: r.plan ? describePlan(r.plan) : null,
      core: r.core ?? { source: 'not_checked' },
      outcome: r.outcome,
    };
  });
  return { batch, rows };
}

export async function pendingImportCount(db: Db): Promise<number> {
  const r = await db.one<{ n: number }>("select count(*)::int as n from insure.import_batches where status = 'pending_approval'");
  return r.n;
}

// ------------------------------------------------------------------ the claims manager's team (O · Team & access)

export type TeamMember = {
  id: string;
  displayName: string;
  title: string | null;
  email: string;
  lines: string[];
  regions: string[];
  authorityLimitPaise: number;
  active: boolean;
  roles: Role[];
  pendingRoles: Role[];
  addedAt: string | null;
  /** Claims assigned to this person that are still open. */
  openClaims: number;
};

export type PendingProposal = { id: string; userName: string; role: Role; requestedAt: string; status: string };

/**
 * Operations staff who hold, or are waiting for, a role the manager can propose, within the manager's lines and
 * regions; and the role requests this manager raised that are still waiting for approval.
 */
export async function teamForManager(db: Db, actor: UserActor): Promise<{ members: TeamMember[]; proposals: PendingProposal[] }> {
  const teamRoles = [...(ADDS.claims_manager ?? [])];
  const [members, proposals] = await Promise.all([
    db.query<TeamMember>(
      `select u.id, u.display_name as "displayName", u.title, u.email, u.lines, u.regions, u.authority_limit_paise as "authorityLimitPaise", u.active,
              coalesce(array_agg(r.role order by r.role) filter (where r.status = 'active'), '{}') as roles,
              coalesce(array_agg(r.role order by r.role) filter (where r.status = 'pending_approval'), '{}') as "pendingRoles",
              u.onboarded_at::text as "addedAt",
              (select count(*)::int from insure.claims c where c.assigned_to = u.id and c.status <> all($4::text[])) as "openClaims"
         from insure.users u
         join insure.role_assignments r on r.user_id = u.id and r.status in ('active', 'pending_approval') and r.role = any($1::text[])
        where u.kind = 'staff' and u.lines && $2::text[]
          and (cardinality($3::text[]) = 0 or cardinality(u.regions) = 0 or u.regions && $3::text[])
        group by u.id
        order by u.active desc, u.display_name`,
      [teamRoles, actor.lines, actor.regions, CLOSED_CLAIM_STATUSES]),
    db.query<PendingProposal>(
      `select r.id, u.display_name as "userName", r.role, r.granted_at::text as "requestedAt", r.status
         from insure.role_assignments r join insure.users u on u.id = r.user_id
        where r.granted_by = $1 and r.status = 'pending_approval'
        order by r.granted_at desc`, [actor.id]),
  ]);
  return { members, proposals };
}

export type AssignableStaff = { id: string; name: string; roles: Role[]; openClaims: number };

/**
 * The people a claims manager can give a claim to: active staff who handle claims on its line, in its region when
 * they work by region, with no declared conflict with the customer (the same rule reassignClaim enforces), with how
 * many open claims each already holds so work can be spread evenly.
 */
export async function assignableStaff(db: Db, claim: { line: string; region: string | null; partyId: string }): Promise<AssignableStaff[]> {
  return db.query<AssignableStaff>(
    `select u.id, u.display_name as name, array_agg(distinct r.role) as roles,
            (select count(*)::int from insure.claims c where c.assigned_to = u.id and c.status <> all($4::text[])) as "openClaims"
       from insure.users u
       join insure.role_assignments r on r.user_id = u.id and r.status = 'active' and r.role = any($1::text[])
      where u.kind = 'staff' and u.active and $2 = any(u.lines)
        and ($3::text is null or cardinality(u.regions) = 0 or $3 = any(u.regions))
        and not exists (select 1 from insure.user_conflicts uc where uc.user_id = u.id and uc.party_id = $5::uuid)
      group by u.id
      order by "openClaims", u.display_name`,
    [[...handlerRoles(claim.line)], claim.line, claim.region, CLOSED_CLAIM_STATUSES, claim.partyId]);
}

/** The same list for one claim, by number, with the person who holds it now marked. Empty once the claim is closed. */
export async function assignableStaffForClaim(db: Db, claimNo: string): Promise<Array<AssignableStaff & { current: boolean }>> {
  const claim = await db.maybe<{ line: string; region: string | null; partyId: string; assignedTo: string | null; status: string }>(
    `select c.line, py.region, p.party_id as "partyId", c.assigned_to as "assignedTo", c.status
       from insure.claims c join insure.policies p on p.id = c.policy_id join insure.parties py on py.id = p.party_id
      where c.claim_no = $1`, [claimNo]);
  if (!claim || CLOSED_CLAIM_STATUSES.includes(claim.status)) return [];
  const people = await assignableStaff(db, claim);
  return people.map((p) => ({ ...p, current: p.id === claim.assignedTo }));
}

export type ClaimToAssign = {
  claimNo: string;
  line: string;
  region: string | null;
  status: string;
  customer: string;
  slaDueAt: string | null;
  /** The promise date has passed and the clock is running. */
  pastDue: boolean;
  holder: string | null;
  /** Why the claim is in the queue: nobody has it, its promise date has passed, or its holder's account is switched off. */
  why: 'unassigned' | 'overdue' | 'holder_inactive';
  /** People who may take it, least busy first. */
  candidates: Array<{ id: string; name: string; openClaims: number }>;
};

/**
 * The claims manager's queue of claims that need a person (TODO item 4, step 2): open claims in the manager's lines and
 * regions that nobody holds, that are past their promise date, or whose holder's account is switched off. Each comes
 * with the people who may take it under the same rule reassignClaim enforces (assignment.ts), without anyone holding a
 * declared conflict with the customer, and without the person who already has it.
 */
export async function claimsToAssign(db: Db, actor: UserActor, at: Date): Promise<ClaimToAssign[]> {
  const scope = claimScope(actor, 3, at.toISOString());
  const claims = await db.query<Omit<ClaimToAssign, 'candidates'> & { partyId: string; assignedTo: string | null }>(
    `select c.claim_no as "claimNo", c.line, py.region, c.status, py.name as customer, p.party_id as "partyId",
            c.sla_due_at::text as "slaDueAt", coalesce(c.sla_paused_at is null and c.sla_due_at < $2::timestamptz, false) as "pastDue",
            c.assigned_to as "assignedTo", u.display_name as holder,
            case when c.assigned_to is null then 'unassigned'
                 when not u.active then 'holder_inactive'
                 else 'overdue' end as why
       from insure.claims c
       join insure.policies p on p.id = c.policy_id
       join insure.parties py on py.id = p.party_id
       left join insure.users u on u.id = c.assigned_to
      where c.claim_no is not null and c.status <> 'draft' and c.status <> all($1::text[]) and ${scope.sql}
        and (c.assigned_to is null or not u.active or (c.sla_paused_at is null and c.sla_due_at < $2::timestamptz))
      order by (c.assigned_to is null) desc, c.sla_due_at nulls last, c.created_at
      limit 50`,
    [CLOSED_CLAIM_STATUSES, at.toISOString(), ...scope.params]);
  if (!claims.length) return [];

  const lines = [...new Set(claims.map((c) => c.line))];
  const [people, conflicts] = await Promise.all([
    db.query<{ id: string; name: string; kind: string; active: boolean; lines: string[]; regions: string[]; roles: string[]; openClaims: number }>(
      `select u.id, u.display_name as name, u.kind, u.active, u.lines, u.regions, array_agg(distinct r.role) as roles,
              (select count(*)::int from insure.claims c where c.assigned_to = u.id and c.status <> all($3::text[])) as "openClaims"
         from insure.users u
         join insure.role_assignments r on r.user_id = u.id and r.status = 'active' and r.role = any($1::text[])
        where u.kind = 'staff' and u.active and u.lines && $2::text[]
        group by u.id
        order by "openClaims", u.display_name`,
      [[...new Set(lines.flatMap((l) => [...handlerRoles(l)]))], lines, CLOSED_CLAIM_STATUSES]),
    db.query<{ userId: string; partyId: string }>(
      `select user_id as "userId", party_id as "partyId" from insure.user_conflicts where party_id = any($1::uuid[])`,
      [[...new Set(claims.map((c) => c.partyId))]]),
  ]);
  const conflicted = new Set(conflicts.map((c) => `${c.userId}:${c.partyId}`));
  return claims.map(({ partyId, assignedTo, ...claim }) => ({
    ...claim,
    candidates: people
      .filter((p) => p.id !== assignedTo && !conflicted.has(`${p.id}:${partyId}`) && !assignBlock(p, claim))
      .map((p) => ({ id: p.id, name: p.name, openClaims: p.openClaims })),
  }));
}
