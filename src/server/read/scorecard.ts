// Value scorecard for claims managers (/ops/scorecard): measures grouped by function, each with its value for the
// period, a short weekly trend where it is cheap, and a one-line definition. Figures that already exist on the
// analytics pages come from those read models (claims-analytics.ts, renewal-analytics.ts), so the two pages cannot
// disagree. Figures the data stores but nothing counted before come from small event queries below. Every aggregate
// is computed in SQL over the chosen period; nothing pulls rows into memory. Only reads.
//
// Each event query returns rows of (at, ok, val): when it happened, whether it counts toward the share, and an
// optional measured value in hours. One wrapper turns that into the period totals and eight weekly buckets.
import 'server-only';
import type { Db } from '../db.ts';
import { claimsAnalytics } from './claims-analytics.ts';
import { renewalAnalytics } from './renewal-analytics.ts';
import { TREND_WEEKS, formatHours } from './analytics-math.ts';
import {
  countMeasure, hoursMeasure, lastQuarters, quarterKey, quarterLabel, rateMeasure, weeklyAverageSeries, weeklyRateSeries,
  type Measure, type ScorecardPeriod, type WeekRow,
} from './scorecard-math.ts';

/** The earliest time an event query needs: the wider of the period and the trend window. */
const FROM = `($1::timestamptz - make_interval(days => greatest($2::int, ${TREND_WEEKS * 7})))`;

type EventTotals = { n: number; k: number; avg: number | null; med: number | null };
type EventResult = { period: EventTotals; weeks: WeekRow[] };

/** Totals over the period and eight weekly buckets for one event query. $1 is now, $2 the period in days. */
async function eventMeasure(db: Db, at: Date, period: ScorecardPeriod, events: string): Promise<EventResult> {
  const rows = await db.query<{ kind: 'period' | 'week'; ago: number; n: number; k: number; avg: number | null; med: number | null }>(
    `with ev as (${events})
     select 'period' as kind, 0 as ago, count(*)::int as n, count(*) filter (where ok)::int as k,
            avg(val)::float8 as avg, (percentile_cont(0.5) within group (order by val))::float8 as med
       from ev where at > $1::timestamptz - make_interval(days => $2::int) and at <= $1::timestamptz
     union all
     select 'week', floor(extract(epoch from ($1::timestamptz - at)) / 604800)::int, count(*)::int, count(*) filter (where ok)::int,
            avg(val)::float8, (percentile_cont(0.5) within group (order by val))::float8
       from ev where at > $1::timestamptz - interval '${TREND_WEEKS} weeks' and at <= $1::timestamptz
      group by 2`,
    [at.toISOString(), period],
  );
  const p = rows.find((r) => r.kind === 'period');
  return {
    period: { n: p?.n ?? 0, k: p?.k ?? 0, avg: p?.avg ?? null, med: p?.med ?? null },
    weeks: rows.filter((r) => r.kind === 'week').map((r) => ({ ago: r.ago, n: r.n, k: r.k, avg: r.avg, med: r.med })),
  };
}

// ---------------------------------------------------------------- event definitions (one SELECT each)
const SELF_SERVICE = `('app', 'web', 'whatsapp')`;

const FIRST_NOTICES = `
  select coalesce(c.reported_at, c.created_at) as at, (c.channel in ${SELF_SERVICE}) as ok, null::float8 as val
    from insure.claims c
   where c.claim_no is not null and coalesce(c.reported_at, c.created_at) > ${FROM} and coalesce(c.reported_at, c.created_at) <= $1::timestamptz`;

const PREAUTH_TIME = `
  select p.decided_at as at, true as ok, extract(epoch from (p.decided_at - p.requested_at)) / 3600 as val
    from insure.preauth_requests p
   where p.kind = 'initial' and p.decided_at is not null and p.decided_at >= p.requested_at
     and p.decided_at > ${FROM} and p.decided_at <= $1::timestamptz`;

const PREAUTH_BY_RULE = `
  select p.decided_at as at, (d.decided_by_rule like 'rule:PREAUTH%') as ok, null::float8 as val
    from insure.preauth_requests p
    join insure.decisions d on d.id = p.decision_id
   where p.kind = 'initial' and p.status = 'approved' and p.decided_at > ${FROM} and p.decided_at <= $1::timestamptz`;

const DISCHARGE_3H = `
  select p.decided_at as at, (p.decided_at <= p.requested_at + interval '3 hours') as ok, null::float8 as val
    from insure.preauth_requests p
   where p.kind = 'discharge' and p.status = 'approved' and p.decided_at is not null
     and p.decided_at > ${FROM} and p.decided_at <= $1::timestamptz`;

const FIELDS_CORRECTED = `
  select cd.uploaded_at as at, coalesce((f ->> 'corrected')::boolean, false) as ok, null::float8 as val
    from insure.claim_documents cd
   cross join lateral jsonb_array_elements(case when jsonb_typeof(cd.extraction -> 'fields') = 'array' then cd.extraction -> 'fields' else '[]'::jsonb end) f
   where cd.uploaded_at > ${FROM} and cd.uploaded_at <= $1::timestamptz`;

const ALERTS_DISMISSED = `
  select fa.dispositioned_at as at, (fa.status = 'dismissed') as ok, null::float8 as val
    from insure.fraud_alerts fa
   where fa.dispositioned_at is not null and fa.dispositioned_at > ${FROM} and fa.dispositioned_at <= $1::timestamptz`;

const COMPLAINTS_RAISED = `
  select g.raised_at as at, (g.status in ('resolved', 'closed')) as ok, null::float8 as val
    from insure.grievances g
   where g.raised_at > ${FROM} and g.raised_at <= $1::timestamptz`;

const COMPLAINTS_ON_TIME = `
  select g.resolved_at as at, (g.resolved_at <= g.due_at) as ok, extract(epoch from (g.resolved_at - g.raised_at)) / 3600 as val
    from insure.grievances g
   where g.resolved_at is not null and g.resolved_at > ${FROM} and g.resolved_at <= $1::timestamptz`;

const MESSAGES_IN_LANGUAGE = `
  select c.sent_at as at, (c.language = p.language) as ok, null::float8 as val
    from insure.communications c
    join insure.parties p on p.id = c.party_id
   where c.status <> 'suppressed' and c.sent_at > ${FROM} and c.sent_at <= $1::timestamptz`;

const ASSISTANT_RESOLVED = `
  select min(m.at) as at, (not bool_or(m.handed_off)) as ok, null::float8 as val
    from insure.assistant_messages m
   where m.surface = 'customer'
   group by m.conversation_id
  having min(m.at) > ${FROM} and min(m.at) <= $1::timestamptz and bool_or(m.role = 'user')`;

const TASKS_ON_TIME = `
  select t.completed_at as at, (t.completed_at <= t.due_at) as ok, null::float8 as val
    from insure.tasks t
   where t.status = 'done' and t.completed_at is not null and t.due_at is not null
     and t.completed_at > ${FROM} and t.completed_at <= $1::timestamptz`;

/** Complaints raised per calendar quarter (IST) and how many are no longer with the insurer's own grievance desk. */
async function escalationsByQuarter(db: Db, at: Date): Promise<Array<{ key: string; n: number; k: number }>> {
  return db.query<{ key: string; n: number; k: number }>(
    `select to_char(date_trunc('quarter', g.raised_at at time zone 'Asia/Kolkata'), 'YYYY-MM-DD') as key,
            count(*)::int as n, count(*) filter (where g.level <> 'gro')::int as k
       from insure.grievances g
      where g.raised_at > $1::timestamptz - interval '15 months' and g.raised_at <= $1::timestamptz
      group by 1`,
    [at.toISOString()],
  );
}

export type Scorecard = { period: ScorecardPeriod; at: Date; measures: Measure[] };

export async function scorecard(db: Db, at: Date, period: ScorecardPeriod): Promise<Scorecard> {
  const [claims, renewals, notices, preTime, preRule, discharge, fields, dismissed, raised, onTime, language, assistant, tasks, quarters] = await Promise.all([
    claimsAnalytics(db, at, { period, line: 'all' }),
    renewalAnalytics(db, at, period),
    eventMeasure(db, at, period, FIRST_NOTICES),
    eventMeasure(db, at, period, PREAUTH_TIME),
    eventMeasure(db, at, period, PREAUTH_BY_RULE),
    eventMeasure(db, at, period, DISCHARGE_3H),
    eventMeasure(db, at, period, FIELDS_CORRECTED),
    eventMeasure(db, at, period, ALERTS_DISMISSED),
    eventMeasure(db, at, period, COMPLAINTS_RAISED),
    eventMeasure(db, at, period, COMPLAINTS_ON_TIME),
    eventMeasure(db, at, period, MESSAGES_IN_LANGUAGE),
    eventMeasure(db, at, period, ASSISTANT_RESOLVED),
    eventMeasure(db, at, period, TASKS_ON_TIME),
    escalationsByQuarter(db, at),
  ]);

  const turn = claims.turnaround.find((r) => r.level === 'all');
  const rates = claims.rates.find((r) => r.line === null);
  const { extras } = claims.leakage;
  const rate90 = (e: EventResult) => weeklyRateSeries(e.weeks);

  // The quarter figure: the current calendar quarter, with the last four quarters as the trend.
  const qs = lastQuarters(at, 4);
  const qRows = qs.map((q) => quarters.find((r) => r.key === quarterKey(q)) ?? { key: quarterKey(q), n: 0, k: 0 });
  const thisQ = qRows[qRows.length - 1];

  const measures: Measure[] = [
    // ------------------------------------------------------------ claims
    hoursMeasure({
      id: 'settlement-time', group: 'claims', label: 'Settlement time', source: 'analytics',
      definition: 'Median hours from claim registered to first confirmed payment, for claims paid in the period.',
      hours: turn?.regToPaid.medianH ?? null, n: turn?.regToPaid.n ?? 0, noun: 'claims paid', nounSingular: 'claim paid', trend: claims.trend.regToPaidH,
    }),
    hoursMeasure({
      id: 'decision-time', group: 'claims', label: 'Time to a decision', source: 'analytics',
      definition: 'Median hours from claim registered to its first final decision, for claims decided in the period.',
      hours: turn?.regToDecision.medianH ?? null, n: turn?.regToDecision.n ?? 0, noun: 'claims decided', nounSingular: 'claim decided', trend: claims.trend.regToDecisionH,
    }),
    rateMeasure({
      id: 'straight-through', group: 'claims', label: 'Straight-through rate', source: 'analytics',
      definition: 'Approvals decided by a rule with no person deciding, over all approvals in the period.',
      part: rates?.straightThrough ?? 0, whole: rates?.approvals ?? 0, noun: 'approvals', nounSingular: 'approval',
    }),
    rateMeasure({
      id: 'rejection-rate', group: 'claims', label: 'Rejection rate', source: 'analytics',
      definition: 'Rejected decisions over all final claim decisions in the period. A person always makes a rejection.',
      part: rates?.rejected ?? 0, whole: rates?.decisions ?? 0, noun: 'decisions', nounSingular: 'decision',
    }),
    countMeasure({
      id: 'fraud-confirmed', group: 'claims', label: 'Fraud confirmed', source: 'analytics',
      definition: 'Fraud alerts accepted, or investigations closed as proven, in the period.',
      count: extras.fraudConfirmed, hasData: (rates?.decisions ?? 0) > 0 || extras.fraudConfirmed > 0,
      basis: `${extras.fraudConfirmed === 1 ? '1 alert' : `${extras.fraudConfirmed} alerts`} on ${extras.fraudClaims} ${extras.fraudClaims === 1 ? 'claim' : 'claims'}`,
    }),
    rateMeasure({
      id: 'first-notice-self-service', group: 'claims', label: 'First notices with no staff involved',
      definition: 'First notices of loss made in the app, on the web or on WhatsApp, over all first notices in the period. Call centre, branch, agent, hospital and garage notices involve a person.',
      part: notices.period.k, whole: notices.period.n, noun: 'first notices', nounSingular: 'first notice', trend: rate90(notices),
    }),
    hoursMeasure({
      id: 'preauth-time', group: 'claims', label: 'Pre-authorisation decision time',
      definition: 'Average hours from a hospital requesting a pre-authorisation to it being decided, for requests decided in the period.',
      hours: preTime.period.avg, n: preTime.period.n, noun: 'requests decided', nounSingular: 'request decided', extra: preTime.period.med !== null ? `median ${formatHours(preTime.period.med)}` : undefined,
      trend: weeklyAverageSeries(preTime.weeks),
    }),
    rateMeasure({
      id: 'preauth-by-rule', group: 'claims', label: 'Pre-authorisations approved by rules',
      definition: 'Approved pre-authorisations decided by the pre-authorisation rules (decided by rule:PREAUTH) over all approved ones, in the period.',
      part: preRule.period.k, whole: preRule.period.n, noun: 'approvals', nounSingular: 'approval', trend: rate90(preRule),
    }),
    rateMeasure({
      id: 'discharge-3h', group: 'claims', label: 'Discharges approved within 3 hours',
      definition: 'Approved cashless discharges decided within 3 hours of the hospital requesting them, over all approved discharges, in the period.',
      part: discharge.period.k, whole: discharge.period.n, noun: 'discharges', nounSingular: 'discharge', trend: rate90(discharge),
    }),

    // ------------------------------------------------------------ customer servicing
    rateMeasure({
      id: 'complaints-resolved', group: 'servicing', label: 'Complaints resolved',
      definition: 'Complaints raised in the period that are now resolved or closed, over all complaints raised in the period.',
      part: raised.period.k, whole: raised.period.n, noun: 'complaints', nounSingular: 'complaint', trend: rate90(raised),
    }),
    rateMeasure({
      id: 'complaints-on-time', group: 'servicing', label: 'Complaints resolved on time',
      definition: 'Complaints resolved in the period on or before their due date, over all complaints resolved in the period.',
      part: onTime.period.k, whole: onTime.period.n, noun: 'resolved complaints', nounSingular: 'resolved complaint', trend: rate90(onTime),
    }),
    countMeasure({
      id: 'complaints-escalated', group: 'servicing', label: 'Complaints escalated beyond the insurer',
      definition: 'Complaints raised this calendar quarter that moved to Bima Bharosa or the Ombudsman. The trend is the last four quarters.',
      count: thisQ.k, hasData: thisQ.n > 0, ignoresPeriod: true,
      basis: `${thisQ.k} of ${thisQ.n} ${thisQ.n === 1 ? 'complaint' : 'complaints'} in ${quarterLabel(qs[qs.length - 1])}`,
      trend: qRows.map((r) => (r.n > 0 ? r.k : null)), trendLabel: `per quarter, ${qs.map(quarterLabel).join(', ')}`,
    }),
    rateMeasure({
      id: 'messages-in-language', group: 'servicing', label: 'Messages sent in the customer’s language',
      definition: 'Messages to customers sent in the language on their profile, over all messages sent in the period. Suppressed messages are left out.',
      part: language.period.k, whole: language.period.n, noun: 'messages', nounSingular: 'message', trend: rate90(language),
    }),
    rateMeasure({
      id: 'assistant-resolved', group: 'servicing', label: 'Assistant conversations resolved without a hand-off',
      definition: 'Customer assistant conversations started in the period that never passed to a person, over all conversations started.',
      part: assistant.period.k, whole: assistant.period.n, noun: 'conversations', nounSingular: 'conversation', trend: rate90(assistant),
    }),

    // ------------------------------------------------------------ operations
    rateMeasure({
      id: 'fields-corrected', group: 'operations', label: 'Document fields corrected by staff',
      definition: 'Fields read from uploaded documents that a member of staff corrected, over all fields read from documents uploaded in the period.',
      part: fields.period.k, whole: fields.period.n, noun: 'fields read', nounSingular: 'field read', trend: rate90(fields),
    }),
    rateMeasure({
      id: 'alerts-dismissed', group: 'operations', label: 'Fraud alerts dismissed by staff',
      definition: 'Fraud alerts a person dismissed, over all alerts a person dispositioned (dismissed, accepted or opened as a case) in the period.',
      part: dismissed.period.k, whole: dismissed.period.n, noun: 'alerts reviewed', nounSingular: 'alert reviewed', trend: rate90(dismissed),
    }),
    rateMeasure({
      id: 'tasks-on-time', group: 'operations', label: 'Tasks completed on time',
      definition: 'Tasks finished on or before their due time, over all tasks with a due time finished in the period.',
      part: tasks.period.k, whole: tasks.period.n, noun: 'tasks', nounSingular: 'task', trend: rate90(tasks),
    }),
    countMeasure({
      id: 'open-breaks', group: 'operations', label: 'Open payment reconciliation breaks', source: 'analytics', ignoresPeriod: true,
      definition: 'Payments whose bank record does not match ours and have not been resolved, as of now.',
      count: extras.openBreaks, hasData: true, basis: `${extras.openBreaks === 1 ? '1 payment' : `${extras.openBreaks} payments`} waiting to be matched`,
    }),

    // ------------------------------------------------------------ renewals and sales
    rateMeasure({
      id: 'renewal-conversion', group: 'renewals', label: 'Renewal conversion', source: 'analytics',
      definition: 'Renewals issued over renewals issued, lost (including ported out) and lapsed, among those that closed in the period.',
      part: renewals.totals.issued, whole: renewals.totals.issued + renewals.totals.lost + renewals.totals.lapsed, noun: 'closed renewals', nounSingular: 'closed renewal',
    }),
    rateMeasure({
      id: 'lapse-rate', group: 'renewals', label: 'Lapse rate', source: 'analytics',
      definition: 'Renewals that lapsed over renewals issued, lost and lapsed, among those that closed in the period.',
      part: renewals.totals.lapsed, whole: renewals.totals.issued + renewals.totals.lost + renewals.totals.lapsed, noun: 'closed renewals', nounSingular: 'closed renewal',
    }),
    {
      id: 'premium-retained', group: 'renewals', label: 'Premium retained', source: 'analytics', format: 'percent',
      definition: 'Expiring premium on renewals that were issued over expiring premium on all renewals that closed in the period.',
      value: renewals.totals.premiumRetention,
      basis: renewals.totals.premiumRetention === null ? null : `${renewals.totals.issued} renewed, ${renewals.totals.lost + renewals.totals.lapsed} not renewed`,
      trend: [], trendLabel: null,
    },
  ];

  return { period, at, measures };
}

