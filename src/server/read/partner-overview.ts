// Overview read models for the partner pages: headline counts, trends and recent activity for the signed-in
// partner only. Claim rows go through claimScope() like every other partner query; partner-owned records
// (payments, pre-auth, surveys, investigations) are filtered by actor.partnerId / actor.id. Nothing mutates.
import 'server-only';
import type { ClaimStatus, UserActor } from '../core/types.ts';
import type { Db } from '../db.ts';
import { claimScope } from '../policy.ts';

const MONTHS = 6;

export type MonthPoint = { month: string; value: number };

export type PartnerOverview = {
  statusCounts: Array<{ status: ClaimStatus; count: number }>;
  claimsByMonth: MonthPoint[];
  closedCount: number;
  avgTurnaroundDays: number | null;
  paidThisMonthPaise: number;
  pendingPaise: number;
  paidByMonth: MonthPoint[];
  paymentCount: number;
  commissionPaidPaise: number;
  commissionAccruedPaise: number;
  recent: Array<{ claimNo: string; status: ClaimStatus; at: string }>;
  announcements: Array<{ id: string; title: string; body: string; publishedAt: string }>;
  scorecard: { tatHours: number | null; disputeRate: number | null; riskScore: number | null; empanelment: string | null; cashless: string | null };
};

/** The last `MONTHS` calendar months ending at `at` as 'YYYY-MM' keys, oldest first. */
function monthKeys(at: Date): string[] {
  const keys: string[] = [];
  for (let i = MONTHS - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() - i, 1));
    keys.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  return keys;
}

export async function partnerOverview(db: Db, actor: UserActor, at: Date): Promise<PartnerOverview> {
  const nowIso = at.toISOString();
  const keys = monthKeys(at);
  const sinceIso = `${keys[0]}-01T00:00:00Z`;
  const isAgent = actor.roles.includes('agent');
  const s1 = claimScope(actor, 1, nowIso);
  const s2 = claimScope(actor, 2, nowIso);
  const s3 = claimScope(actor, 1, nowIso);
  const s4 = claimScope(actor, 1, nowIso);

  const [statusRows, claimMonths, turnaround, payRows, recent, announcements, partner, commissions] = await Promise.all([
    db.query<{ status: ClaimStatus; count: number }>(
      `select c.status, count(*)::int as count
         from insure.claims c
         join insure.policies p on p.id = c.policy_id
         join insure.parties py on py.id = p.party_id
        where ${s1.sql} and c.claim_no is not null and c.status <> 'draft'
        group by c.status`,
      [...s1.params]),
    db.query<{ month: string; count: number }>(
      `select to_char(c.reported_at at time zone 'UTC', 'YYYY-MM') as month, count(*)::int as count
         from insure.claims c
         join insure.policies p on p.id = c.policy_id
         join insure.parties py on py.id = p.party_id
        where ${s2.sql} and c.claim_no is not null and c.reported_at >= $1::timestamptz
        group by 1`,
      [sinceIso, ...s2.params]),
    db.maybe<{ closed: number; avgDays: string | null }>(
      `select count(*)::int as closed,
              avg(extract(epoch from (c.closed_at - c.reported_at)) / 86400)::numeric(10,1)::text as "avgDays"
         from insure.claims c
         join insure.policies p on p.id = c.policy_id
         join insure.parties py on py.id = p.party_id
        where ${s3.sql} and c.closed_at is not null and c.reported_at is not null`,
      [...s3.params]),
    db.query<{ month: string; status: string; total: string; n: number }>(
      `select to_char(coalesce(pm.settled_at, pm.instructed_at, pm.created_at) at time zone 'UTC', 'YYYY-MM') as month,
              pm.status, sum(pm.amount_paise + coalesce(pm.interest_paise, 0))::text as total, count(*)::int as n
         from insure.payments pm
         join insure.payee_accounts pa on pa.id = pm.payee_account_id
        where pa.owner_partner_id = $1::uuid
        group by 1, 2`,
      [actor.partnerId]),
    db.query<{ claimNo: string; status: ClaimStatus; at: string }>(
      `select c.claim_no as "claimNo", h.to_status as status, h.at::text as at
         from insure.claim_status_history h
         join insure.claims c on c.id = h.claim_id
         join insure.policies p on p.id = c.policy_id
         join insure.parties py on py.id = p.party_id
        where ${s4.sql} and c.claim_no is not null and h.to_status <> 'draft'
        order by h.at desc limit 8`,
      [...s4.params]),
    db.query<{ id: string; title: string; body: string; publishedAt: string }>(
      `select id, title, body, published_at::text as "publishedAt" from insure.announcements
        where published_at <= $1::timestamptz and (audience = 'all_partners' or audience = (
          select type from insure.partners where id = $2::uuid
        ))
        order by published_at desc, id limit 3`, [nowIso, actor.partnerId]),
    db.maybe<{ scorecard: Record<string, unknown> | null; riskScore: number | null; empanelment: string | null; cashless: string | null }>(
      `select scorecard, risk_score as "riskScore", empanelment_status as empanelment, cashless_status as cashless
         from insure.partners where id = $1::uuid`, [actor.partnerId]),
    isAgent
      ? db.query<{ status: string; total: string }>(
          `select status, sum(amount_paise)::text as total from insure.commission_entries
            where agent_user_id = $1::uuid group by status`, [actor.id])
      : Promise.resolve([] as Array<{ status: string; total: string }>),
  ]);

  const claimsByMonth = keys.map((m) => ({ month: m, value: claimMonths.find((r) => r.month === m)?.count ?? 0 }));
  const paidByMonth = keys.map((m) => ({
    month: m,
    value: payRows.filter((r) => r.month === m && r.status === 'confirmed').reduce((s, r) => s + Number(r.total), 0),
  }));
  const pendingPaise = payRows.filter((r) => r.status === 'instructed' || r.status === 'awaiting_release').reduce((s, r) => s + Number(r.total), 0);
  const sc = partner?.scorecard ?? {};

  return {
    statusCounts: statusRows,
    claimsByMonth,
    closedCount: turnaround?.closed ?? 0,
    avgTurnaroundDays: turnaround?.avgDays != null ? Number(turnaround.avgDays) : null,
    paidThisMonthPaise: paidByMonth[paidByMonth.length - 1]?.value ?? 0,
    pendingPaise,
    paidByMonth,
    paymentCount: payRows.reduce((s, r) => s + r.n, 0),
    commissionPaidPaise: commissions.filter((c) => c.status === 'paid').reduce((s, c) => s + Number(c.total), 0),
    commissionAccruedPaise: commissions.filter((c) => c.status === 'accrued').reduce((s, c) => s + Number(c.total), 0),
    recent,
    announcements,
    scorecard: {
      tatHours: typeof sc.tat_hours === 'number' ? sc.tat_hours : null,
      disputeRate: typeof sc.dispute_rate === 'number' ? sc.dispute_rate : null,
      riskScore: partner?.riskScore ?? null,
      empanelment: partner?.empanelment ?? null,
      cashless: partner?.cashless ?? null,
    },
  };
}

// ---------------------------------------------------------------- role-specific stats

/** Hospital desk: pre-authorisation promise performance. */
export type HospitalStats = {
  decided: number; withinPromise: number; avgDecisionMinutes: number | null;
  byStatus: Array<{ status: string; count: number }>; approvedPaise: number; estimatePaise: number;
};
export async function hospitalStats(db: Db, actor: UserActor): Promise<HospitalStats> {
  const [byStatus, perf] = await Promise.all([
    db.query<{ status: string; count: number }>(
      `select status, count(*)::int as count from insure.preauth_requests where hospital_id = $1::uuid group by status`, [actor.partnerId]),
    db.maybe<{ decided: number; within: number; avgMin: string | null; approved: string | null; estimate: string | null }>(
      `select count(*) filter (where decided_at is not null)::int as decided,
              count(*) filter (where decided_at is not null and decided_at <= due_at)::int as within,
              (avg(extract(epoch from (decided_at - requested_at)) / 60) filter (where decided_at is not null))::numeric(10,0)::text as "avgMin",
              sum(approved_paise)::text as approved, sum(estimate_paise)::text as estimate
         from insure.preauth_requests where hospital_id = $1::uuid`, [actor.partnerId]),
  ]);
  return {
    decided: perf?.decided ?? 0, withinPromise: perf?.within ?? 0,
    avgDecisionMinutes: perf?.avgMin != null ? Number(perf.avgMin) : null,
    byStatus, approvedPaise: Number(perf?.approved ?? 0), estimatePaise: Number(perf?.estimate ?? 0),
  };
}

/** Garage: repair stage mix and estimate-versus-approved totals. */
export type GarageStats = { byStage: Array<{ stage: string; count: number }>; estimatedPaise: number; approvedPaise: number; avgRepairDays: number | null };
export async function garageStats(db: Db, actor: UserActor, at: Date): Promise<GarageStats> {
  const s1 = claimScope(actor, 1, at.toISOString());
  const s2 = claimScope(actor, 1, at.toISOString());
  const [byStage, totals] = await Promise.all([
    db.query<{ stage: string; count: number }>(
      `select c.repair_stage as stage, count(*)::int as count
         from insure.claims c join insure.policies p on p.id = c.policy_id join insure.parties py on py.id = p.party_id
        where ${s1.sql} and c.line = 'motor' and c.repair_stage is not null group by c.repair_stage`, [...s1.params]),
    db.maybe<{ estimated: string | null; approved: string | null; avgDays: string | null }>(
      `select sum(c.claimed_paise)::text as estimated, sum(a.total_payable_paise)::text as approved,
              (avg(extract(epoch from (c.delivery_confirmed_at - c.reported_at)) / 86400)
                 filter (where c.delivery_confirmed_at is not null))::numeric(10,1)::text as "avgDays"
         from insure.claims c join insure.policies p on p.id = c.policy_id join insure.parties py on py.id = p.party_id
         left join lateral (select total_payable_paise from insure.assessments a
            where a.claim_id = c.id and a.kind in ('garage_estimate', 'garage_supplementary') order by version desc limit 1) a on true
        where ${s2.sql} and c.line = 'motor' and c.status not in ('draft', 'withdrawn')`, [...s2.params]),
  ]);
  return {
    byStage, estimatedPaise: Number(totals?.estimated ?? 0), approvedPaise: Number(totals?.approved ?? 0),
    avgRepairDays: totals?.avgDays != null ? Number(totals.avgDays) : null,
  };
}

/** Surveyor: report timeliness against the 15-day promise. */
export type SurveyorStats = {
  byStatus: Array<{ status: string; count: number }>; reported: number; onTime: number;
  avgReportDays: number | null; assessedPaise: number; dueSoon: number;
};
export async function surveyorStats(db: Db, actor: UserActor, at: Date): Promise<SurveyorStats> {
  const [byStatus, perf] = await Promise.all([
    db.query<{ status: string; count: number }>(
      `select status, count(*)::int as count from insure.surveys where surveyor_id = $1::uuid group by status`, [actor.partnerId]),
    db.maybe<{ reported: number; onTime: number; avgDays: string | null; assessed: string | null; dueSoon: number }>(
      `select count(*) filter (where reported_at is not null)::int as reported,
              count(*) filter (where reported_at is not null and reported_at <= report_due_at)::int as "onTime",
              (avg(extract(epoch from (reported_at - allocated_at)) / 86400) filter (where reported_at is not null))::numeric(10,1)::text as "avgDays",
              sum(assessed_paise)::text as assessed,
              count(*) filter (where reported_at is null and status in ('accepted', 'inspection_scheduled')
                 and report_due_at <= $2::timestamptz + interval '3 days')::int as "dueSoon"
         from insure.surveys where surveyor_id = $1::uuid`, [actor.partnerId, at.toISOString()]),
  ]);
  return {
    byStatus, reported: perf?.reported ?? 0, onTime: perf?.onTime ?? 0,
    avgReportDays: perf?.avgDays != null ? Number(perf.avgDays) : null,
    assessedPaise: Number(perf?.assessed ?? 0), dueSoon: perf?.dueSoon ?? 0,
  };
}

/** Investigator: caseload, overdue deadlines and outcome mix. */
export type InvestigatorStats = {
  open: number; overdue: number; closed: number; avgCloseDays: number | null;
  outcomes: Array<{ outcome: string; count: number }>; tasksDone: number; tasksTotal: number;
};
export async function investigatorStats(db: Db, actor: UserActor, at: Date): Promise<InvestigatorStats> {
  const [perf, outcomes, tasks] = await Promise.all([
    db.maybe<{ open: number; overdue: number; closed: number; avgDays: string | null }>(
      `select count(*) filter (where closed_at is null)::int as open,
              count(*) filter (where closed_at is null and deadline_at < $3::timestamptz)::int as overdue,
              count(*) filter (where closed_at is not null)::int as closed,
              (avg(extract(epoch from (closed_at - opened_at)) / 86400) filter (where closed_at is not null))::numeric(10,1)::text as "avgDays"
         from insure.investigations where field_partner_id = $1::uuid or investigator_id = $2::uuid`,
      [actor.partnerId, actor.id, at.toISOString()]),
    db.query<{ outcome: string; count: number }>(
      `select outcome, count(*)::int as count from insure.investigations
        where (field_partner_id = $1::uuid or investigator_id = $2::uuid) and outcome is not null group by outcome`,
      [actor.partnerId, actor.id]),
    db.query<{ tasks: unknown }>(
      `select tasks from insure.investigations where (field_partner_id = $1::uuid or investigator_id = $2::uuid) and closed_at is null`,
      [actor.partnerId, actor.id]),
  ]);
  let tasksDone = 0;
  let tasksTotal = 0;
  for (const r of tasks) {
    if (!Array.isArray(r.tasks)) continue;
    for (const t of r.tasks as Array<Record<string, unknown>>) { tasksTotal += 1; if (t.done) tasksDone += 1; }
  }
  return {
    open: perf?.open ?? 0, overdue: perf?.overdue ?? 0, closed: perf?.closed ?? 0,
    avgCloseDays: perf?.avgDays != null ? Number(perf.avgDays) : null, outcomes, tasksDone, tasksTotal,
  };
}

/** Agent: renewals falling due soon and the policy mix of the book. */
export type AgentStats = {
  dueIn30: number; overdue: number; lineMix: Array<{ line: string; count: number }>;
  bandMix: Array<{ band: string; count: number }>; premiumDue30Paise: number; openRenewals: number;
};
export async function agentStats(db: Db, actor: UserActor, at: Date): Promise<AgentStats> {
  const [lineMix, bandMix, due] = await Promise.all([
    db.query<{ line: string; count: number }>(
      `select line, count(*)::int as count from insure.policies where agent_user_id = $1::uuid group by line`, [actor.id]),
    db.query<{ band: string; count: number }>(
      `select r.band, count(*)::int as count
         from insure.renewals r join insure.policies p on p.id = r.policy_id
        where p.agent_user_id = $1::uuid and r.band is not null
          and r.status not in ('issued', 'lost', 'ported_out', 'cancelled') group by r.band`, [actor.id]),
    db.maybe<{ dueIn30: number; overdue: number; premium: string | null; open: number }>(
      `select count(*) filter (where r.due_date >= $2::timestamptz::date and r.due_date <= $2::timestamptz::date + 30)::int as "dueIn30",
              count(*) filter (where r.due_date < $2::timestamptz::date)::int as overdue,
              sum(p.premium_paise) filter (where r.due_date >= $2::timestamptz::date and r.due_date <= $2::timestamptz::date + 30)::text as premium,
              count(*)::int as open
         from insure.renewals r join insure.policies p on p.id = r.policy_id
        where p.agent_user_id = $1::uuid and r.status not in ('issued', 'lost', 'ported_out', 'cancelled', 'declined', 'lapsed')`,
      [actor.id, at.toISOString()]),
  ]);
  return {
    dueIn30: due?.dueIn30 ?? 0, overdue: due?.overdue ?? 0, lineMix, bandMix,
    premiumDue30Paise: Number(due?.premium ?? 0), openRenewals: due?.open ?? 0,
  };
}
