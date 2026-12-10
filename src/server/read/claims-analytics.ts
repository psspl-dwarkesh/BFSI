// Claims analytics for claims managers (/ops/analytics), the headline tiles on /ops/dashboards and the public
// figures on /transparency. Every function only reads, and every aggregate (counts, sums, medians, percentiles)
// is computed in SQL over the chosen period, so a page never pulls claim rows into memory. Reached through
// role-gated pages (requirePageRole), like the manager dashboards. Money is integer paise; durations are hours.
//
// Definitions
// - Registered: the first status-history move into `registered` (claim creation time if there is none).
// - Decision: the first final claim decision (approved, partly approved or rejected; subject `claim`).
// - Paid: the first confirmed claim-settlement payment (the first move into `paid` if there is none).
// - Straight-through: an approval decided by any rule, with no person deciding, over all approvals. That covers
//   straight-through reimbursements (`rule:STP…`), cash settlements (`rule:MOTOR-CASH…`), repairs authorised within
//   tolerance (`rule:MOTOR-AUTH…`) and cashless discharges approved by the pre-authorisation rules (`rule:PREAUTH…`).
import 'server-only';
import type { ClaimStatus, ClaimType } from '../core/types.ts';
import type { Db } from '../db.ts';
import { TREND_WEEKS, lineParam, weeklySeries, type LineFilter, type Period } from './analytics-math.ts';

export type ClaimsAnalyticsFilter = { period: Period; line: LineFilter };

const FINAL = `('approved','partly_approved','rejected')`;
const APPROVALS = `('approved','partly_approved')`;
const BY_RULE = `(d.decided_by_rule is not null)`;
/** Statuses with no stage time worth measuring: the claim has left the pipeline. */
const NOT_A_STAGE = `('draft','paid','closed','rejected','withdrawn','closed_awaiting_documents')`;

// Parameters shared by every query: $1 now, $2 period in days, $3 line (null for all lines).
const params = (at: Date, f: ClaimsAnalyticsFilter) => [at.toISOString(), f.period, lineParam(f.line)];
const SINCE = `($1::timestamptz - make_interval(days => $2::int))`;
const IN_PERIOD = (col: string) => `(${col} > ${SINCE} and ${col} <= $1::timestamptz)`;
const LINE_OK = `($3::text is null or c.line = $3::text)`;

// ================================================================ Turnaround
export type TurnaroundStat = { n: number; medianH: number | null; p90H: number | null };
export type TurnaroundRow = {
  level: 'all' | 'line' | 'type';
  line: string | null;
  claimType: ClaimType | null;
  regToDecision: TurnaroundStat;
  decisionToPaid: TurnaroundStat;
  regToPaid: TurnaroundStat;
};

/**
 * One row per claim that reached a decision or payment inside the wider of the period and the trend window, with
 * its registered, decided and paid times. Correlated lookups use the claim-keyed indexes.
 */
const CLAIM_TIMES = `
  with cand as (
    select c.id, c.line, c.claim_type, c.created_at
      from insure.claims c
     where c.claim_no is not null and ${LINE_OK}
       and (exists (select 1 from insure.decisions d where d.claim_id = c.id and d.subject = 'claim' and d.outcome in ${FINAL}
                      and d.decided_at > $1::timestamptz - make_interval(days => greatest($2::int, ${TREND_WEEKS * 7})))
         or exists (select 1 from insure.payments pm where pm.claim_id = c.id and pm.purpose = 'claim_settlement' and pm.status = 'confirmed'
                      and pm.settled_at > $1::timestamptz - make_interval(days => greatest($2::int, ${TREND_WEEKS * 7})))
         or exists (select 1 from insure.claim_status_history h where h.claim_id = c.id and h.to_status = 'paid'
                      and h.at > $1::timestamptz - make_interval(days => greatest($2::int, ${TREND_WEEKS * 7}))))
  ),
  t0 as (
    select cand.id, cand.line, cand.claim_type,
           coalesce((select min(h.at) from insure.claim_status_history h where h.claim_id = cand.id and h.to_status = 'registered'), cand.created_at) as reg_at,
           (select min(d.decided_at) from insure.decisions d where d.claim_id = cand.id and d.subject = 'claim' and d.outcome in ${FINAL}) as dec_at,
           coalesce((select min(pm.settled_at) from insure.payments pm where pm.claim_id = cand.id and pm.purpose = 'claim_settlement' and pm.status = 'confirmed'),
                    (select min(h.at) from insure.claim_status_history h where h.claim_id = cand.id and h.to_status = 'paid')) as paid_at
      from cand
  ),
  t as (
    select t0.*,
           case when t0.dec_at >= t0.reg_at then extract(epoch from (t0.dec_at - t0.reg_at)) / 3600 end as reg_dec_h,
           case when t0.paid_at >= t0.dec_at then extract(epoch from (t0.paid_at - t0.dec_at)) / 3600 end as dec_paid_h,
           case when t0.paid_at >= t0.reg_at then extract(epoch from (t0.paid_at - t0.reg_at)) / 3600 end as reg_paid_h
      from t0
  )`;

type TurnaroundSqlRow = {
  gl: number; gt: number; line: string | null; claimType: ClaimType | null;
  decN: number; decMed: number | null; decP90: number | null;
  dpN: number; dpMed: number | null; dpP90: number | null;
  rpN: number; rpMed: number | null; rpP90: number | null;
};

/** Count, median and 90th percentile of one measure, for claims whose anchor event falls in the period. */
const stat = (measure: string, anchor: string, prefix: string) => {
  const where = `filter (where ${measure} is not null and ${IN_PERIOD(anchor)})`;
  return `count(*) ${where}::int as "${prefix}N",
          (percentile_cont(0.5) within group (order by ${measure}) ${where})::float8 as "${prefix}Med",
          (percentile_cont(0.9) within group (order by ${measure}) ${where})::float8 as "${prefix}P90"`;
};

export async function claimTurnaround(db: Db, at: Date, f: ClaimsAnalyticsFilter): Promise<TurnaroundRow[]> {
  const rows = await db.query<TurnaroundSqlRow>(
    `${CLAIM_TIMES}
     select grouping(t.line)::int as gl, grouping(t.claim_type)::int as gt, t.line, t.claim_type as "claimType",
            ${stat('t.reg_dec_h', 't.dec_at', 'dec')},
            ${stat('t.dec_paid_h', 't.paid_at', 'dp')},
            ${stat('t.reg_paid_h', 't.paid_at', 'rp')}
       from t
      group by grouping sets ((t.line, t.claim_type), (t.line), ())
      order by grouping(t.line) desc, t.line, grouping(t.claim_type) desc, t.claim_type`,
    params(at, f),
  );
  return rows.map((r): TurnaroundRow => ({
    level: r.gl ? 'all' : r.gt ? 'line' : 'type',
    line: r.gl ? null : r.line,
    claimType: r.gt ? null : r.claimType,
    regToDecision: { n: r.decN, medianH: r.decMed, p90H: r.decP90 },
    decisionToPaid: { n: r.dpN, medianH: r.dpMed, p90H: r.dpP90 },
    regToPaid: { n: r.rpN, medianH: r.rpMed, p90H: r.rpP90 },
  }));
}

export type TurnaroundTrend = {
  /** Week end dates (ISO), oldest first. */
  weekEnds: string[];
  regToDecisionH: Array<number | null>;
  regToPaidH: Array<number | null>;
  decided: number[];
  paid: number[];
};

/** Weekly medians for the last 8 weeks (independent of the period filter; the line filter applies). */
export async function claimTurnaroundTrend(db: Db, at: Date, f: ClaimsAnalyticsFilter): Promise<TurnaroundTrend> {
  const rows = await db.query<{ kind: 'dec' | 'paid'; ago: number; med: number | null; n: number }>(
    `${CLAIM_TIMES}
     select 'dec' as kind, floor(extract(epoch from ($1::timestamptz - t.dec_at)) / 604800)::int as ago,
            (percentile_cont(0.5) within group (order by t.reg_dec_h))::float8 as med, count(*)::int as n
       from t where t.reg_dec_h is not null and t.dec_at <= $1::timestamptz and t.dec_at > $1::timestamptz - interval '${TREND_WEEKS} weeks'
      group by 2
     union all
     select 'paid', floor(extract(epoch from ($1::timestamptz - t.paid_at)) / 604800)::int,
            (percentile_cont(0.5) within group (order by t.reg_paid_h))::float8, count(*)::int
       from t where t.reg_paid_h is not null and t.paid_at <= $1::timestamptz and t.paid_at > $1::timestamptz - interval '${TREND_WEEKS} weeks'
      group by 2`,
    params(at, f),
  );
  const of = (kind: 'dec' | 'paid') => rows.filter((r) => r.kind === kind);
  const counts = (kind: 'dec' | 'paid') => weeklySeries(of(kind).map((r) => ({ ago: r.ago, value: r.n }))).map((v) => v ?? 0);
  const weekEnds = Array.from({ length: TREND_WEEKS }, (_, i) => new Date(at.getTime() - (TREND_WEEKS - 1 - i) * 7 * 86400_000).toISOString());
  return {
    weekEnds,
    regToDecisionH: weeklySeries(of('dec').map((r) => ({ ago: r.ago, value: r.med }))),
    regToPaidH: weeklySeries(of('paid').map((r) => ({ ago: r.ago, value: r.med }))),
    decided: counts('dec'),
    paid: counts('paid'),
  };
}

// ================================================================ Decisions: rejection and straight-through
export type DecisionRateRow = {
  line: string | null; // null = all lines
  decisions: number;
  rejected: number;
  approvals: number;
  straightThrough: number;
  auditSampled: number;
};

export async function claimDecisionRates(db: Db, at: Date, f: ClaimsAnalyticsFilter): Promise<DecisionRateRow[]> {
  return db.query<DecisionRateRow>(
    `select case when grouping(c.line) = 1 then null else c.line end as line,
            count(*)::int as decisions,
            count(*) filter (where d.outcome = 'rejected')::int as rejected,
            count(*) filter (where d.outcome in ${APPROVALS})::int as approvals,
            count(*) filter (where d.outcome in ${APPROVALS} and ${BY_RULE})::int as "straightThrough",
            count(*) filter (where d.outcome in ${APPROVALS} and ${BY_RULE} and c.stp_audit_sampled)::int as "auditSampled"
       from insure.decisions d
       join insure.claims c on c.id = d.claim_id
      where d.subject = 'claim' and d.outcome in ${FINAL} and ${IN_PERIOD('d.decided_at')} and ${LINE_OK}
      group by rollup (c.line)
      order by grouping(c.line) desc, c.line`,
    params(at, f),
  );
}

export type RejectionReasonRow = { reasonCode: string; clause: string | null; count: number; claimedPaise: number };

/** Top reason codes and clauses on rejections in the period. The recommendation carries them; else the decision. */
export async function claimRejectionReasons(db: Db, at: Date, f: ClaimsAnalyticsFilter): Promise<RejectionReasonRow[]> {
  return db.query<RejectionReasonRow>(
    `select coalesce(rc.reason_code, d.reasons -> 0 ->> 'reasonCode', d.reasons -> 0 ->> 'code', 'UNSTATED') as "reasonCode",
            coalesce(rc.clause, d.reasons -> 0 ->> 'clause') as clause,
            count(*)::int as count, coalesce(sum(d.claimed_paise), 0)::float8 as "claimedPaise"
       from insure.decisions d
       join insure.claims c on c.id = d.claim_id
       left join insure.recommendations rc on rc.decision_id = d.id
      where d.subject = 'claim' and d.outcome = 'rejected' and ${IN_PERIOD('d.decided_at')} and ${LINE_OK}
      group by 1, 2
      order by 3 desc, 4 desc, 1
      limit 8`,
    params(at, f),
  );
}

// ================================================================ Leakage
export type LeakageLineRow = {
  line: string | null; // null = all lines
  claims: number;
  claimedPaise: number;
  approvedPaise: number;
  paidPaise: number;
  deductionPaise: number;
};
export type DeductionReasonRow = { reasonCode: string; clauses: string | null; lines: number; claims: number; deductionPaise: number };
export type LeakageExtras = {
  interestPaise: number;
  interestPayments: number;
  openBreaks: number;
  openBreakPaise: number;
  fraudConfirmed: number;
  fraudClaims: number;
  fraudClaimedPaise: number;
};

/** The latest final claim decision per claim decided in the period: the money view of each claim. */
const LATEST_DECISIONS = `
  with latest as (
    select distinct on (d.claim_id) d.claim_id, d.outcome, d.amount_paise, d.claimed_paise, d.assessment_id, c.line
      from insure.decisions d
      join insure.claims c on c.id = d.claim_id
     where d.subject = 'claim' and d.outcome in ${FINAL} and ${IN_PERIOD('d.decided_at')} and ${LINE_OK}
     order by d.claim_id, d.decided_at desc
  )`;

export async function claimLeakage(db: Db, at: Date, f: ClaimsAnalyticsFilter): Promise<{ byLine: LeakageLineRow[]; deductions: DeductionReasonRow[]; extras: LeakageExtras }> {
  const p = params(at, f);
  const [byLine, deductions, extras] = await Promise.all([
    db.query<LeakageLineRow>(
      `${LATEST_DECISIONS}
       select case when grouping(l.line) = 1 then null else l.line end as line,
              count(*)::int as claims,
              coalesce(sum(l.claimed_paise), 0)::float8 as "claimedPaise",
              coalesce(sum(l.amount_paise) filter (where l.outcome in ${APPROVALS}), 0)::float8 as "approvedPaise",
              coalesce(sum(paid.paise), 0)::float8 as "paidPaise",
              coalesce(sum(ded.paise), 0)::float8 as "deductionPaise"
         from latest l
         left join lateral (select sum(pm.amount_paise) as paise from insure.payments pm
                             where pm.claim_id = l.claim_id and pm.purpose = 'claim_settlement' and pm.status = 'confirmed') paid on true
         left join lateral (select sum(al.deduction_paise) as paise from insure.assessment_lines al
                             where al.assessment_id = l.assessment_id and al.deduction_paise > 0) ded on true
        group by rollup (l.line)
        order by grouping(l.line) desc, l.line`,
      p,
    ),
    db.query<DeductionReasonRow>(
      `${LATEST_DECISIONS}
       select coalesce(al.reason_code, 'UNSTATED') as "reasonCode",
              string_agg(distinct al.clause, ', ') as clauses,
              count(*)::int as lines, count(distinct l.claim_id)::int as claims,
              coalesce(sum(al.deduction_paise), 0)::float8 as "deductionPaise"
         from latest l
         join insure.assessment_lines al on al.assessment_id = l.assessment_id
        where al.deduction_paise > 0
        group by 1
        order by 5 desc, 1
        limit 10`,
      p,
    ),
    db.one<LeakageExtras>(
      `with interest as (
         select pm.interest_paise + case when pm.purpose = 'interest' then pm.amount_paise else 0 end as paise
           from insure.payments pm join insure.claims c on c.id = pm.claim_id
          where pm.status = 'confirmed' and ${IN_PERIOD('pm.settled_at')} and ${LINE_OK}
            and (pm.interest_paise > 0 or pm.purpose = 'interest')
       ),
       breaks as (
         select rb.amount_paise from insure.recon_breaks rb
          where rb.status = 'open' and ($3::text is null or exists (
            select 1 from insure.payments pm join insure.claims c on c.id = pm.claim_id where pm.id = rb.payment_id and ${LINE_OK}))
       ),
       confirmed as (
         select fa.id, fa.claim_id
           from insure.fraud_alerts fa
           join insure.claims c on c.id = fa.claim_id
          where ${LINE_OK}
            and ((fa.status = 'accepted' and ${IN_PERIOD('fa.dispositioned_at')})
              or exists (select 1 from insure.investigations i where i.claim_id = fa.claim_id and i.outcome = 'proven' and ${IN_PERIOD('i.closed_at')}))
       )
       select (select coalesce(sum(paise), 0) from interest)::float8 as "interestPaise",
              (select count(*) from interest)::int as "interestPayments",
              (select count(*) from breaks)::int as "openBreaks",
              (select coalesce(sum(abs(amount_paise)), 0) from breaks)::float8 as "openBreakPaise",
              (select count(*) from confirmed)::int as "fraudConfirmed",
              (select count(distinct claim_id) from confirmed)::int as "fraudClaims",
              (select coalesce(sum(c.claimed_paise), 0) from insure.claims c where c.id in (select claim_id from confirmed))::float8 as "fraudClaimedPaise"`,
      p,
    ),
  ]);
  return { byLine, deductions, extras };
}

// ================================================================ Bottlenecks
export type StageRow = {
  status: ClaimStatus;
  /** Completed stays that ended in the period. */
  stays: number;
  avgH: number | null;
  medianH: number | null;
  /** Claims sitting in this status now, and the median time they have been there. */
  openNow: number;
  openMedianH: number | null;
};

export async function claimBottlenecks(db: Db, at: Date, f: ClaimsAnalyticsFilter): Promise<StageRow[]> {
  const p = params(at, f);
  const [stays, open] = await Promise.all([
    db.query<{ status: ClaimStatus; stays: number; avgH: number | null; medianH: number | null }>(
      `with moves as (
         select h.to_status as status, h.at, lead(h.at) over (partition by h.claim_id order by h.id) as left_at
           from insure.claim_status_history h
           join insure.claims c on c.id = h.claim_id
          where ${LINE_OK}
            and h.claim_id in (select h2.claim_id from insure.claim_status_history h2 where ${IN_PERIOD('h2.at')})
       ),
       stays as (
         select m.status, extract(epoch from (m.left_at - m.at)) / 3600 as hours
           from moves m
          where m.left_at is not null and m.left_at >= m.at and ${IN_PERIOD('m.left_at')} and m.status not in ${NOT_A_STAGE}
       )
       select s.status, count(*)::int as stays, avg(s.hours)::float8 as "avgH",
              (percentile_cont(0.5) within group (order by s.hours))::float8 as "medianH"
         from stays s group by s.status`,
      p,
    ),
    db.query<{ status: ClaimStatus; openNow: number; openMedianH: number | null }>(
      `select c.status, count(*)::int as "openNow",
              (percentile_cont(0.5) within group (order by extract(epoch from ($1::timestamptz - coalesce(c.status_changed_at, c.created_at))) / 3600))::float8 as "openMedianH"
         from insure.claims c
        where c.claim_no is not null and c.status not in ${NOT_A_STAGE} and ${LINE_OK}
          and $2::int > 0 -- the period does not apply to a snapshot, but every query takes the same three parameters
        group by c.status`,
      p,
    ),
  ]);
  const statuses = new Set<ClaimStatus>([...stays.map((s) => s.status), ...open.map((o) => o.status)]);
  return [...statuses].map((status) => {
    const s = stays.find((x) => x.status === status);
    const o = open.find((x) => x.status === status);
    return { status, stays: s?.stays ?? 0, avgH: s?.avgH ?? null, medianH: s?.medianH ?? null, openNow: o?.openNow ?? 0, openMedianH: o?.openMedianH ?? null };
  }).sort((a, b) => STAGE_ORDER.indexOf(a.status) - STAGE_ORDER.indexOf(b.status));
}

const STAGE_ORDER: ClaimStatus[] = [
  'registered', 'documents_pending', 'under_validation', 'under_assessment', 'under_investigation', 'rejection_recommended',
  'approved', 'partly_approved', 'payment_in_progress', 'payment_failed', 'under_appeal', 'reopened',
];

// ================================================================ Whole page and headline figures
export type ClaimsAnalytics = {
  turnaround: TurnaroundRow[];
  trend: TurnaroundTrend;
  rates: DecisionRateRow[];
  reasons: RejectionReasonRow[];
  leakage: Awaited<ReturnType<typeof claimLeakage>>;
  stages: StageRow[];
};

export async function claimsAnalytics(db: Db, at: Date, f: ClaimsAnalyticsFilter): Promise<ClaimsAnalytics> {
  const [turnaround, trend, rates, reasons, leakage, stages] = await Promise.all([
    claimTurnaround(db, at, f), claimTurnaroundTrend(db, at, f), claimDecisionRates(db, at, f),
    claimRejectionReasons(db, at, f), claimLeakage(db, at, f), claimBottlenecks(db, at, f),
  ]);
  return { turnaround, trend, rates, reasons, leakage, stages };
}

export type ClaimsHeadline = {
  period: Period;
  medianRegToPaidH: number | null;
  paidCount: number;
  decisions: number;
  rejected: number;
  approvals: number;
  straightThrough: number;
};

/** The three headline figures for the manager dashboards: one turnaround and two rates over all lines. */
export async function claimsHeadline(db: Db, at: Date, period: Period = 90): Promise<ClaimsHeadline> {
  const f: ClaimsAnalyticsFilter = { period, line: 'all' };
  const [paid, rates] = await Promise.all([
    db.one<{ n: number; med: number | null }>(
      `${CLAIM_TIMES}
       select count(*)::int as n, (percentile_cont(0.5) within group (order by t.reg_paid_h))::float8 as med
         from t where t.reg_paid_h is not null and ${IN_PERIOD('t.paid_at')}`,
      params(at, f),
    ),
    claimDecisionRates(db, at, f),
  ]);
  const all = rates.find((r) => r.line === null);
  return {
    period,
    medianRegToPaidH: paid.med,
    paidCount: paid.n,
    decisions: all?.decisions ?? 0,
    rejected: all?.rejected ?? 0,
    approvals: all?.approvals ?? 0,
    straightThrough: all?.straightThrough ?? 0,
  };
}

export type PublicSettlementFigures = {
  /** Median hours from registration to payment, for claims paid in the last 12 months. */
  medianSettlementH: number | null;
  paidCount: number;
  /** Claims with a final decision in the last 12 months, and how many of them were approved in full or in part. */
  decidedClaims: number;
  settledClaims: number;
};

/** Public service record: median settlement time and the claim settlement ratio over the last 12 months. */
export async function publicSettlementFigures(db: Db, at: Date): Promise<PublicSettlementFigures> {
  const f: ClaimsAnalyticsFilter = { period: 365, line: 'all' };
  const [paid, ratio] = await Promise.all([
    db.one<{ n: number; med: number | null }>(
      `${CLAIM_TIMES}
       select count(*)::int as n, (percentile_cont(0.5) within group (order by t.reg_paid_h))::float8 as med
         from t where t.reg_paid_h is not null and ${IN_PERIOD('t.paid_at')}`,
      params(at, f),
    ),
    db.one<{ decided: number; settled: number }>(
      `${LATEST_DECISIONS}
       select count(*)::int as decided, count(*) filter (where l.outcome in ${APPROVALS})::int as settled from latest l`,
      params(at, f),
    ),
  ]);
  return { medianSettlementH: paid.med, paidCount: paid.n, decidedClaims: ratio.decided, settledClaims: ratio.settled };
}
