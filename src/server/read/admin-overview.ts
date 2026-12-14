// Extra read models for the control console pages: role mix, in-flight approvals, configuration activity,
// audit and event volume. Read-only aggregates, called through read() by the admin server components.
import 'server-only';
import type { Db } from '../db.ts';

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
  /** Only what is waiting for a second person: tested configuration, requested roles, uploaded policyholder files. */
  awaiting: { configs: number; grants: number; imports: number };
  reviews: { total: number; pending: number; overdue: number };
  inFlight: Array<{ id: string; kind: string; key: string; version: number; state: string; reason: string; authorName: string | null; at: string }>;
  configByKind: Array<{ kind: string; live: number; inFlight: number }>;
};

export async function adminHomeOverview(db: Db, nowIso: string): Promise<AdminHomeOverview> {
  const [awaiting, reviews, inFlight, configByKind] = await Promise.all([
    db.one<{ configs: number; grants: number; imports: number }>(
      `select (select count(*) from insure.config_items where state = 'tested')::int as configs,
              (select count(*) from insure.role_assignments where status = 'pending_approval')::int as grants,
              (select count(*) from insure.import_batches where status = 'pending_approval')::int as imports`),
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
  ]);
  return { awaiting, reviews: reviews ?? { total: 0, pending: 0, overdue: 0 }, inFlight, configByKind };
}

/** Where a console task is worked: the page that holds its record. Null when no console page does. */
const TASK_HREF: Record<string, string> = {
  role_approval: '/admin/access',
  network_review: '/admin/network',
  partner_location_review: '/admin/network',
};

export type AdminConsoleTask = { id: string; title: string; dueAt: string | null; status: 'open' | 'in_progress'; href: string | null };

/** Tasks assigned to this person or queued for one of their roles, each with the console page to work it on. */
export async function adminConsoleTasks(db: Db, actor: { id: string; roles: readonly string[] }): Promise<AdminConsoleTask[]> {
  const rows = await db.query<{ id: string; title: string; dueAt: string | null; status: 'open' | 'in_progress'; type: string }>(
    `select id, title, due_at::text as "dueAt", status, type from insure.tasks
      where status in ('open', 'in_progress')
        and (assignee_id = $1::uuid or (assignee_id is null and queue_role = any($2::text[])))
      order by due_at nulls last, priority, id limit 20`, [actor.id, actor.roles]);
  return rows.map((r) => ({ id: r.id, title: r.title, dueAt: r.dueAt, status: r.status, href: TASK_HREF[r.type] ?? null }));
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
  recent: Array<{ id: string; key: string; version: number; state: string; reason: string; authorName: string | null; at: string }>;
};

export async function adminConfigActivity(db: Db, kind: 'rule_set' | 'threshold' | 'template'): Promise<AdminConfigActivity> {
  const recent = await db.query<AdminConfigActivity['recent'][number]>(
    `select ci.id, ci.key, ci.version, ci.state, ci.reason, au.display_name as "authorName",
            coalesce(ci.retired_at, ci.live_at, ci.approved_at, ci.created_at)::text as at
       from insure.config_items ci left join insure.users au on au.id::text = ci.author
      where ci.kind = $1
      order by coalesce(ci.retired_at, ci.live_at, ci.approved_at, ci.created_at) desc limit 8`, [kind]);
  return { recent };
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
