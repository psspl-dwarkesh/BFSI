// Extra read models for the control console pages: role mix, in-flight approvals, configuration activity,
// audit and event volume. Read-only aggregates, called through read() by the admin server components.
import 'server-only';
import type { Db } from '../db.ts';
import { withKnownPoints, type KillSwitchRow } from '../domain/kill-switches.ts';

export type DayCount = { day: string; count: number };
export type LabelCount = { label: string; count: number };

/** Last `days` calendar days (India time), oldest first, with zero-filled gaps. */
function perDay(db: Db, table: 'audit_events' | 'domain_events' | 'login_events', column: 'at' | 'occurred_at', nowIso: string, days: number): Promise<DayCount[]> {
  return db.query<DayCount>(
    `select d::date::text as day, count(e.${column})::int as count
       from generate_series(($1::timestamptz at time zone 'Asia/Kolkata')::date - ($2::int - 1),
                            ($1::timestamptz at time zone 'Asia/Kolkata')::date, interval '1 day') d
       left join insure.${table} e on (e.${column} at time zone 'Asia/Kolkata')::date = d::date
      group by d order by d`, [nowIso, days]);
}

// ------------------------------------------------------------------ home

export type AdminHomeOverview = {
  roleCounts: LabelCount[];
  people: { total: number; active: number; mfaEnrolled: number };
  pendingGrants: number;
  reviews: { total: number; pending: number; overdue: number };
  inFlight: Array<{ id: string; kind: string; key: string; version: number; state: string; reason: string; authorName: string | null; at: string }>;
  configByKind: Array<{ kind: string; live: number; inFlight: number }>;
  killSwitches: { total: number; paused: number };
  auditPerDay: DayCount[];
  audit7d: number;
};

export async function adminHomeOverview(db: Db, nowIso: string): Promise<AdminHomeOverview> {
  const [roleCounts, people, pendingGrants, reviews, inFlight, configByKind, killSwitches, auditPerDay] = await Promise.all([
    db.query<LabelCount>(
      `select role as label, count(*)::int as count from insure.role_assignments
        where status = 'active' group by role order by count(*) desc, role`),
    db.maybe<{ total: number; active: number; mfaEnrolled: number }>(
      `select count(*)::int as total, count(*) filter (where active)::int as active,
              count(*) filter (where active and mfa_enrolled)::int as "mfaEnrolled" from insure.users`),
    db.maybe<{ n: number }>(`select count(*)::int as n from insure.role_assignments where status = 'pending_approval'`),
    db.maybe<{ total: number; pending: number; overdue: number }>(
      `select count(*)::int as total, count(*) filter (where decision is null)::int as pending,
              count(*) filter (where decision is null and due_at < $1::timestamptz)::int as overdue
         from insure.access_reviews`, [nowIso]),
    db.query<AdminHomeOverview['inFlight'][number]>(
      `select ci.id, ci.kind, ci.key, ci.version, ci.state, ci.reason, au.display_name as "authorName",
              coalesce(ci.approved_at, ci.created_at)::text as at
         from insure.config_items ci left join insure.users au on au.id::text = ci.author
        where ci.state in ('draft','tested','approved','scheduled')
        order by coalesce(ci.approved_at, ci.created_at) desc limit 8`),
    db.query<{ kind: string; live: number; inFlight: number }>(
      `select kind, count(distinct key) filter (where state = 'live')::int as live,
              count(*) filter (where state in ('draft','tested','approved','scheduled'))::int as "inFlight"
         from insure.config_items group by kind order by kind`),
    db.query<KillSwitchRow>(
      `select decision_point as "decisionPoint", scope, active, reason, changed_at::text as "changedAt" from insure.kill_switches`)
      .then((rows) => { const all = withKnownPoints(rows); return { total: all.length, paused: all.filter((k) => k.active).length }; }),
    perDay(db, 'audit_events', 'at', nowIso, 14),
  ]);
  return {
    roleCounts,
    people: people ?? { total: 0, active: 0, mfaEnrolled: 0 },
    pendingGrants: pendingGrants?.n ?? 0,
    reviews: reviews ?? { total: 0, pending: 0, overdue: 0 },
    inFlight, configByKind,
    killSwitches,
    auditPerDay,
    audit7d: auditPerDay.slice(-7).reduce((n, d) => n + d.count, 0),
  };
}

// ------------------------------------------------------------------ users

export type AdminUserInsights = {
  roleCounts: LabelCount[];
  pendingGrants: number;
  loginsPerDay: DayCount[];
  loginMethods: LabelCount[];
};

export async function adminUserInsights(db: Db, nowIso: string): Promise<AdminUserInsights> {
  const [roleCounts, pendingGrants, loginsPerDay, loginMethods] = await Promise.all([
    db.query<LabelCount>(
      `select role as label, count(*)::int as count from insure.role_assignments
        where status = 'active' group by role order by count(*) desc, role`),
    db.maybe<{ n: number }>(`select count(*)::int as n from insure.role_assignments where status = 'pending_approval'`),
    perDay(db, 'login_events', 'at', nowIso, 14),
    db.query<LabelCount>(
      `select coalesce(method, 'other') as label, count(*)::int as count from insure.login_events
        where at >= $1::timestamptz - interval '14 days' group by 1 order by count(*) desc`, [nowIso]),
  ]);
  return { roleCounts, pendingGrants: pendingGrants?.n ?? 0, loginsPerDay, loginMethods };
}

// ------------------------------------------------------------------ audit

export type AdminAuditInsights = {
  total: number;
  perDay: DayCount[];
  topActions: LabelCount[];
  recordTypes: LabelCount[];
  topActors: LabelCount[];
};

export async function adminAuditInsights(db: Db, nowIso: string): Promise<AdminAuditInsights> {
  const since = `at >= $1::timestamptz - interval '14 days'`;
  const [total, days, topActions, recordTypes, topActors] = await Promise.all([
    db.maybe<{ n: number }>(`select count(*)::int as n from insure.audit_events`),
    perDay(db, 'audit_events', 'at', nowIso, 14),
    db.query<LabelCount>(`select action as label, count(*)::int as count from insure.audit_events where ${since} group by action order by count(*) desc, action limit 8`, [nowIso]),
    db.query<LabelCount>(`select record_type as label, count(*)::int as count from insure.audit_events where ${since} group by record_type order by count(*) desc, record_type limit 8`, [nowIso]),
    db.query<LabelCount>(`select coalesce(actor_label, actor) as label, count(*)::int as count from insure.audit_events where ${since} group by 1 order by count(*) desc, 1 limit 6`, [nowIso]),
  ]);
  return { total: total?.n ?? 0, perDay: days, topActions, recordTypes, topActors };
}

// ------------------------------------------------------------------ configuration activity (rules, thresholds, templates)

export type AdminConfigActivity = {
  stateCounts: LabelCount[];
  recent: Array<{ id: string; key: string; version: number; state: string; reason: string; authorName: string | null; at: string }>;
};

export async function adminConfigActivity(db: Db, kind: 'rule_set' | 'threshold' | 'template'): Promise<AdminConfigActivity> {
  const [stateCounts, recent] = await Promise.all([
    db.query<LabelCount>(`select state as label, count(*)::int as count from insure.config_items where kind = $1 group by state order by state`, [kind]),
    db.query<AdminConfigActivity['recent'][number]>(
      `select ci.id, ci.key, ci.version, ci.state, ci.reason, au.display_name as "authorName",
              coalesce(ci.retired_at, ci.live_at, ci.approved_at, ci.created_at)::text as at
         from insure.config_items ci left join insure.users au on au.id::text = ci.author
        where ci.kind = $1
        order by coalesce(ci.retired_at, ci.live_at, ci.approved_at, ci.created_at) desc limit 8`, [kind]),
  ]);
  return { stateCounts, recent };
}

// ------------------------------------------------------------------ platform events

export type AdminEventInsights = { perDay: DayCount[]; topTypes: LabelCount[] };

export async function adminEventInsights(db: Db, nowIso: string): Promise<AdminEventInsights> {
  const [days, topTypes] = await Promise.all([
    perDay(db, 'domain_events', 'occurred_at', nowIso, 7),
    db.query<LabelCount>(
      `select type as label, count(*)::int as count from insure.domain_events
        where occurred_at >= $1::timestamptz - interval '7 days' group by type order by count(*) desc, type limit 8`, [nowIso]),
  ]);
  return { perDay: days, topTypes };
}
