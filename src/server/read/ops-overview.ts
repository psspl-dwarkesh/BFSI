// Summary read models for the Operations workbench pages: the counts, mixes and trends that sit beside each
// queue (KPI rows, charts, side lists). Like ops.ts every function only reads. Claim-linked summaries run through
// claimScope() so staff see aggregates for their own line and region only; the remaining ones are reached through
// role-gated pages (requirePageRole). Money is integer paise.
import 'server-only';
import type { ClaimStatus, ClaimType, UserActor } from '../core/types.ts';
import type { Db } from '../db.ts';
import { claimScope } from '../policy.ts';

const TERMINAL = `('paid','closed','rejected','withdrawn','closed_awaiting_documents')`;
const WEEK_COUNT = 8;

// ================================================================ Claims in scope
export type OpsClaimMix = {
  open: number;
  openClaimedPaise: number;
  onTrack: number;
  atRisk: number;
  breached: number;
  closedRecently: number;
  byStatus: Array<{ status: ClaimStatus; count: number }>;
  byLine: Array<{ line: string; count: number }>;
  byType: Array<{ type: ClaimType; count: number }>;
  byLane: Array<{ lane: string; count: number }>;
  /** Claims registered per week, oldest first, last 8 weeks. */
  intakeWeekly: number[];
};

type MixRow = { status: ClaimStatus; line: string; type: ClaimType; lane: string; bucket: string; count: number; claimed: number };

export async function opsClaimMix(db: Db, actor: UserActor, at: Date): Promise<OpsClaimMix> {
  const nowIso = at.toISOString();
  const scope = claimScope(actor, 2, nowIso);
  const [rows, weeks] = await Promise.all([
    db.query<MixRow>(
      `select c.status, c.line, c.claim_type as type, coalesce(c.lane, 'unassigned') as lane,
              case when c.status in ${TERMINAL} then 'closed'
                   when c.sla_due_at is null or c.sla_paused_at is not null or c.sla_due_at >= $1::timestamptz + interval '12 hours' then 'onTrack'
                   when c.sla_due_at >= $1::timestamptz then 'atRisk'
                   else 'breached' end as bucket,
              count(*)::int as count, coalesce(sum(c.claimed_paise), 0)::float8 as claimed
         from insure.claims c
         join insure.policies p on p.id = c.policy_id
         join insure.parties py on py.id = p.party_id
        where c.status <> 'draft' and c.claim_no is not null and ${scope.sql}
        group by 1, 2, 3, 4, 5`,
      [nowIso, ...scope.params],
    ),
    db.query<{ ago: number; count: number }>(
      `select floor(extract(epoch from ($1::timestamptz - c.created_at)) / 604800)::int as ago, count(*)::int as count
         from insure.claims c
         join insure.policies p on p.id = c.policy_id
         join insure.parties py on py.id = p.party_id
        where c.status <> 'draft' and c.claim_no is not null and c.created_at <= $1::timestamptz
          and c.created_at > $1::timestamptz - interval '${WEEK_COUNT} weeks' and ${scope.sql}
        group by 1`,
      [nowIso, ...scope.params],
    ),
  ]);

  const sum = (pred: (r: MixRow) => boolean) => rows.filter(pred).reduce((n, r) => n + r.count, 0);
  const group = <K extends string>(key: (r: MixRow) => string, only: (r: MixRow) => boolean) => {
    const m = new Map<string, number>();
    for (const r of rows.filter(only)) m.set(key(r), (m.get(key(r)) ?? 0) + r.count);
    return [...m.entries()].map(([k, count]) => ({ k: k as K, count })).sort((a, b) => b.count - a.count);
  };
  const isOpen = (r: MixRow) => r.bucket !== 'closed';
  const intakeWeekly = Array.from({ length: WEEK_COUNT }, (_, i) => weeks.find((w) => w.ago === WEEK_COUNT - 1 - i)?.count ?? 0);

  return {
    open: sum(isOpen),
    openClaimedPaise: rows.filter(isOpen).reduce((n, r) => n + r.claimed, 0),
    onTrack: sum((r) => r.bucket === 'onTrack'),
    atRisk: sum((r) => r.bucket === 'atRisk'),
    breached: sum((r) => r.bucket === 'breached'),
    closedRecently: sum((r) => r.bucket === 'closed'),
    byStatus: group<ClaimStatus>((r) => r.status, () => true).map((g) => ({ status: g.k, count: g.count })),
    byLine: group((r) => r.line, isOpen).map((g) => ({ line: g.k, count: g.count })),
    byType: group<ClaimType>((r) => r.type, isOpen).map((g) => ({ type: g.k, count: g.count })),
    byLane: group((r) => r.lane, isOpen).map((g) => ({ lane: g.k, count: g.count })),
    intakeWeekly,
  };
}

// ================================================================ Home: my tasks and recent activity
export type OpsTask = { id: string; title: string; recordRef: string | null; recordType: string; dueAt: string | null; priority: number; status: string; pooled: boolean };

export async function opsMyTasks(db: Db, actor: UserActor): Promise<{ total: number; rows: OpsTask[] }> {
  const rows = await db.query<OpsTask & { total: number }>(
    `select t.id, t.title, t.record_ref as "recordRef", t.record_type as "recordType", t.due_at::text as "dueAt", t.priority, t.status,
            (t.assignee_id is null) as pooled, count(*) over()::int as total
       from insure.tasks t
      where t.status in ('open','in_progress')
        and (t.assignee_id = $1::uuid or (t.assignee_id is null and t.queue_role = any($2::text[])))
      order by t.due_at nulls last, t.priority, t.created_at limit 8`,
    [actor.id, actor.roles],
  );
  return { total: rows[0]?.total ?? 0, rows: rows.map(({ total, ...r }) => r) };
}

export type OpsActivity = { id: string; claimNo: string; from: string | null; to: ClaimStatus; actor: string; reason: string | null; at: string };

export function opsRecentActivity(db: Db, actor: UserActor, at: Date) {
  const scope = claimScope(actor, 1, at.toISOString());
  return db.query<OpsActivity>(
    `select h.id::text, c.claim_no as "claimNo", h.from_status as "from", h.to_status as "to",
            coalesce(u.display_name, h.actor) as actor, h.reason, h.at::text as at
       from insure.claim_status_history h
       join insure.claims c on c.id = h.claim_id
       join insure.policies p on p.id = c.policy_id
       join insure.parties py on py.id = p.party_id
       left join insure.users u on u.id::text = h.actor
      where c.claim_no is not null and ${scope.sql}
      order by h.id desc limit 8`,
    [...scope.params],
  );
}

// ================================================================ Approvals (scoped)
export type OpsApprovalMix = {
  total: number;
  totalPaise: number;
  byKind: Array<{ kind: string; count: number; paise: number }>;
  byStatus: Array<{ status: string; count: number }>;
  decidedRecently: Array<{ status: string; count: number }>;
};

export async function opsApprovalMix(db: Db, actor: UserActor, at: Date): Promise<OpsApprovalMix> {
  const nowIso = at.toISOString();
  const scope = claimScope(actor, 2, nowIso);
  const rows = await db.query<{ kind: string; status: string; count: number; paise: number }>(
    `select rc.kind, rc.status, count(*)::int as count, coalesce(sum(rc.amount_paise), 0)::float8 as paise
       from insure.recommendations rc
       join insure.claims c on c.id = rc.claim_id
       join insure.policies p on p.id = c.policy_id
       join insure.parties py on py.id = p.party_id
      where (rc.status in ('pending_manager','pending_committee') or rc.recommended_at > $1::timestamptz - interval '30 days') and ${scope.sql}
      group by 1, 2`,
    [nowIso, ...scope.params],
  );
  const pending = rows.filter((r) => r.status === 'pending_manager' || r.status === 'pending_committee');
  const kinds = new Map<string, { count: number; paise: number }>();
  const statuses = new Map<string, number>();
  for (const r of pending) {
    const k = kinds.get(r.kind) ?? { count: 0, paise: 0 };
    kinds.set(r.kind, { count: k.count + r.count, paise: k.paise + r.paise });
    statuses.set(r.status, (statuses.get(r.status) ?? 0) + r.count);
  }
  const recent = new Map<string, number>();
  for (const r of rows.filter((x) => x.status === 'decided' || x.status === 'returned')) recent.set(r.status, (recent.get(r.status) ?? 0) + r.count);
  return {
    total: pending.reduce((n, r) => n + r.count, 0),
    totalPaise: pending.reduce((n, r) => n + r.paise, 0),
    byKind: [...kinds.entries()].map(([kind, v]) => ({ kind, ...v })).sort((a, b) => b.count - a.count),
    byStatus: [...statuses.entries()].map(([status, count]) => ({ status, count })),
    decidedRecently: [...recent.entries()].map(([status, count]) => ({ status, count })),
  };
}

// ================================================================ Fraud (scoped)
export type OpsFraudMix = {
  byBand: Array<{ band: string; count: number }>;
  byStatus: Array<{ status: string; count: number }>;
  byLayer: Array<{ layer: string; count: number }>;
  avgOpenScore: number | null;
  oldestOpenAt: string | null;
};

export async function opsFraudMix(db: Db, actor: UserActor, at: Date): Promise<OpsFraudMix> {
  const scope = claimScope(actor, 1, at.toISOString());
  const base = `from insure.fraud_alerts fa
       join insure.claims c on c.id = fa.claim_id
       join insure.policies p on p.id = c.policy_id
       join insure.parties py on py.id = p.party_id
      where ${scope.sql}`;
  const [byBand, byStatus, byLayer, open] = await Promise.all([
    db.query<{ band: string; count: number }>(`select fa.band, count(*)::int as count ${base} group by 1`, [...scope.params]),
    db.query<{ status: string; count: number }>(`select fa.status, count(*)::int as count ${base} group by 1`, [...scope.params]),
    db.query<{ layer: string; count: number }>(
      `select l.layer, count(*)::int as count ${base.replace('where', ', unnest(fa.layers) as l(layer) where')} group by 1 order by 2 desc`, [...scope.params]),
    db.maybe<{ avg: number | null; oldest: string | null }>(
      `select avg(fa.score)::float8 as avg, min(fa.raised_at)::text as oldest ${base} and fa.status = 'open'`, [...scope.params]),
  ]);
  return { byBand, byStatus, byLayer, avgOpenScore: open?.avg ?? null, oldestOpenAt: open?.oldest ?? null };
}

// ================================================================ Pre-authorisation
export type OpsPreauthMix = {
  byStatus: Array<{ status: string; count: number }>;
  overdue: number;
  escalated: number;
  pendingEstimatePaise: number;
  approvedPaise: number;
  topHospitals: Array<{ name: string; count: number; estimatePaise: number }>;
};

export async function opsPreauthMix(db: Db, at: Date): Promise<OpsPreauthMix> {
  const nowIso = at.toISOString();
  const [byStatus, totals, topHospitals] = await Promise.all([
    db.query<{ status: string; count: number }>(`select status, count(*)::int as count from insure.preauth_requests group by 1`),
    db.maybe<{ overdue: number; escalated: number; pending: number; approved: number }>(
      `select count(*) filter (where status in ('requested','referred','queried') and due_at < $1::timestamptz)::int as overdue,
              count(*) filter (where escalated and status in ('requested','queried','referred'))::int as escalated,
              coalesce(sum(estimate_paise) filter (where status in ('requested','queried','referred')), 0)::float8 as pending,
              coalesce(sum(approved_paise) filter (where status = 'approved'), 0)::float8 as approved
         from insure.preauth_requests`, [nowIso]),
    db.query<{ name: string; count: number; estimatePaise: number }>(
      `select h.name, count(*)::int as count, coalesce(sum(pr.estimate_paise), 0)::float8 as "estimatePaise"
         from insure.preauth_requests pr join insure.partners h on h.id = pr.hospital_id
        group by h.name order by count(*) desc, h.name limit 5`),
  ]);
  return {
    byStatus,
    overdue: totals?.overdue ?? 0,
    escalated: totals?.escalated ?? 0,
    pendingEstimatePaise: totals?.pending ?? 0,
    approvedPaise: totals?.approved ?? 0,
    topHospitals,
  };
}

// ================================================================ Payments
export type OpsPaymentMix = {
  byStatus: Array<{ status: string; count: number; paise: number }>;
  byRail: Array<{ rail: string; count: number; paise: number }>;
  byBatchStatus: Array<{ status: string; count: number }>;
  settledPaise: number;
  interestPaise: number;
  breakPaise: number;
};

export async function opsPaymentMix(db: Db): Promise<OpsPaymentMix> {
  const [byStatus, byRail, byBatchStatus, totals] = await Promise.all([
    db.query<{ status: string; count: number; paise: number }>(
      `select status, count(*)::int as count, coalesce(sum(amount_paise), 0)::float8 as paise from insure.payments group by 1 order by 2 desc`),
    db.query<{ rail: string; count: number; paise: number }>(
      `select rail, count(*)::int as count, coalesce(sum(amount_paise), 0)::float8 as paise from insure.payments group by 1 order by 2 desc`),
    db.query<{ status: string; count: number }>(`select status, count(*)::int as count from insure.payment_batches group by 1`),
    db.maybe<{ settled: number; interest: number; breaks: number }>(
      `select (select coalesce(sum(amount_paise), 0) from insure.payments where status = 'confirmed')::float8 as settled,
              (select coalesce(sum(interest_paise), 0) from insure.payments)::float8 as interest,
              (select coalesce(sum(amount_paise), 0) from insure.recon_breaks where status <> 'resolved')::float8 as breaks`),
  ]);
  return { byStatus, byRail, byBatchStatus, settledPaise: totals?.settled ?? 0, interestPaise: totals?.interest ?? 0, breakPaise: totals?.breaks ?? 0 };
}

// ================================================================ Grievances
export type OpsGrievanceMix = {
  openByCategory: Array<{ category: string; count: number }>;
  openByLevel: Array<{ level: string; count: number }>;
  byStatus: Array<{ status: string; count: number }>;
  avgOpenDays: number | null;
  resolvedCount: number;
  resolvedOnTime: number;
  dueSoon: number;
};

export async function opsGrievanceMix(db: Db, at: Date): Promise<OpsGrievanceMix> {
  const nowIso = at.toISOString();
  const open = `status not in ('resolved','closed')`;
  const [openByCategory, openByLevel, byStatus, totals] = await Promise.all([
    db.query<{ category: string; count: number }>(`select category, count(*)::int as count from insure.grievances where ${open} group by 1 order by 2 desc`),
    db.query<{ level: string; count: number }>(`select level, count(*)::int as count from insure.grievances where ${open} group by 1 order by 2 desc`),
    db.query<{ status: string; count: number }>(`select status, count(*)::int as count from insure.grievances group by 1 order by 2 desc`),
    db.maybe<{ avg: number | null; resolved: number; ontime: number; soon: number }>(
      `select (avg(extract(epoch from ($1::timestamptz - raised_at)) / 86400) filter (where ${open}))::float8 as avg,
              count(*) filter (where resolved_at is not null)::int as resolved,
              count(*) filter (where resolved_at is not null and (due_at is null or resolved_at <= due_at))::int as ontime,
              count(*) filter (where ${open} and due_at >= $1::timestamptz and due_at < $1::timestamptz + interval '3 days')::int as soon
         from insure.grievances`, [nowIso]),
  ]);
  return {
    openByCategory, openByLevel, byStatus,
    avgOpenDays: totals?.avg ?? null,
    resolvedCount: totals?.resolved ?? 0,
    resolvedOnTime: totals?.ontime ?? 0,
    dueSoon: totals?.soon ?? 0,
  };
}

// ================================================================ Retention
export type OpsRetentionMix = {
  byClass: Array<{ class: string; count: number }>;
  byPlaybook: Array<{ playbook: string; count: number }>;
  outcomes: Array<{ outcome: string; count: number }>;
  firstContactOverdue: number;
  contacted: number;
};

export async function opsRetentionMix(db: Db, at: Date): Promise<OpsRetentionMix> {
  const nowIso = at.toISOString();
  const [byClass, byPlaybook, outcomes, totals] = await Promise.all([
    db.query<{ class: string; count: number }>(`select class, count(*)::int as count from insure.retention_cases where status <> 'closed' group by 1`),
    db.query<{ playbook: string; count: number }>(`select playbook, count(*)::int as count from insure.retention_cases where status <> 'closed' group by 1 order by 2 desc`),
    db.query<{ outcome: string; count: number }>(`select outcome, count(*)::int as count from insure.retention_cases where status = 'closed' and outcome is not null group by 1 order by 2 desc`),
    db.maybe<{ overdue: number; contacted: number }>(
      `select count(*) filter (where first_contact_at is null and first_contact_due_at < $1::timestamptz)::int as overdue,
              count(*) filter (where first_contact_at is not null)::int as contacted
         from insure.retention_cases where status <> 'closed'`, [nowIso]),
  ]);
  return { byClass, byPlaybook, outcomes, firstContactOverdue: totals?.overdue ?? 0, contacted: totals?.contacted ?? 0 };
}

// ================================================================ Renewals
export type OpsRenewalMix = {
  /** Open renewals falling due: overdue, then the next weeks, then later. */
  dueBuckets: Array<{ label: string; count: number }>;
  byLine: Array<{ line: string; count: number }>;
  bySegment: Array<{ segment: string; count: number }>;
  openCount: number;
  paidCount: number;
  lostCount: number;
};

export async function opsRenewalMix(db: Db, at: Date): Promise<OpsRenewalMix> {
  const today = at.toISOString().slice(0, 10);
  const openSql = `r.status not in ('issued','lost','ported_out','cancelled')`;
  const [days, byLine, bySegment, totals] = await Promise.all([
    db.query<{ days: number; count: number }>(
      `select (r.due_date - $1::date)::int as days, count(*)::int as count from insure.renewals r where ${openSql} group by 1`, [today]),
    db.query<{ line: string; count: number }>(
      `select p.line, count(*)::int as count from insure.renewals r join insure.policies p on p.id = r.policy_id where ${openSql} group by 1 order by 2 desc`),
    db.query<{ segment: string; count: number }>(
      `select coalesce(r.segment, 'unsegmented') as segment, count(*)::int as count from insure.renewals r where ${openSql} group by 1 order by 2 desc`),
    db.maybe<{ open: number; paid: number; lost: number }>(
      `select count(*) filter (where ${openSql})::int as open,
              count(*) filter (where r.status in ('paid','issued'))::int as paid,
              count(*) filter (where r.status in ('lost','ported_out','cancelled'))::int as lost
         from insure.renewals r`),
  ]);
  const edges: Array<{ label: string; from: number; to: number }> = [
    { label: 'Overdue', from: -100000, to: -1 },
    { label: 'This week', from: 0, to: 6 },
    { label: 'Next week', from: 7, to: 13 },
    { label: '2 to 4 weeks', from: 14, to: 27 },
    { label: '1 to 2 months', from: 28, to: 59 },
    { label: 'Later', from: 60, to: 100000 },
  ];
  const dueBuckets = edges.map((e) => ({ label: e.label, count: days.filter((d) => d.days >= e.from && d.days <= e.to).reduce((n, d) => n + d.count, 0) }));
  return { dueBuckets, byLine, bySegment, openCount: totals?.open ?? 0, paidCount: totals?.paid ?? 0, lostCount: totals?.lost ?? 0 };
}

// ================================================================ Manager dashboards extras
export type OpsDashExtras = {
  intakeWeekly: number[];
  closedWeekly: number[];
  mostOverdue: Array<{ claimNo: string; holder: string; status: ClaimStatus; slaDueAt: string }>;
  byLine: Array<{ line: string; count: number }>;
  openClaimedPaise: number;
};

export async function opsDashExtras(db: Db, at: Date): Promise<OpsDashExtras> {
  const nowIso = at.toISOString();
  const weekly = (col: string, filter: string) => db.query<{ ago: number; count: number }>(
    `select floor(extract(epoch from ($1::timestamptz - ${col})) / 604800)::int as ago, count(*)::int as count
       from insure.claims where ${filter} and ${col} <= $1::timestamptz and ${col} > $1::timestamptz - interval '${WEEK_COUNT} weeks' group by 1`, [nowIso]);
  const [intake, closed, mostOverdue, byLine, money] = await Promise.all([
    weekly('created_at', `status <> 'draft' and claim_no is not null`),
    weekly('closed_at', `closed_at is not null`),
    db.query<OpsDashExtras['mostOverdue'][number]>(
      `select c.claim_no as "claimNo", py.name as holder, c.status, c.sla_due_at::text as "slaDueAt"
         from insure.claims c join insure.policies p on p.id = c.policy_id join insure.parties py on py.id = p.party_id
        where c.claim_no is not null and c.sla_due_at < $1::timestamptz and c.sla_paused_at is null and c.status not in ${TERMINAL}
        order by c.sla_due_at limit 6`, [nowIso]),
    db.query<{ line: string; count: number }>(
      `select line, count(*)::int as count from insure.claims where status not in ('draft','closed','closed_awaiting_documents','paid','rejected','withdrawn') group by 1 order by 2 desc`),
    db.maybe<{ paise: number }>(
      `select coalesce(sum(claimed_paise), 0)::float8 as paise from insure.claims where status not in ('draft','closed','closed_awaiting_documents','paid','rejected','withdrawn')`),
  ]);
  const series = (rows: Array<{ ago: number; count: number }>) =>
    Array.from({ length: WEEK_COUNT }, (_, i) => rows.find((w) => w.ago === WEEK_COUNT - 1 - i)?.count ?? 0);
  return { intakeWeekly: series(intake), closedWeekly: series(closed), mostOverdue, byLine, openClaimedPaise: money?.paise ?? 0 };
}
