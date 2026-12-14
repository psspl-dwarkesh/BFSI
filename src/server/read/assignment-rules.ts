// The claims manager's assignment rules on /ops/team: the live rules in plain words, the version on its way to the
// administrator, the last one sent back, and the people and regions a new rule can name.
import 'server-only';
import type { UserActor } from '../core/types.ts';
import type { Db } from '../db.ts';
import {
  CLAIM_ASSIGNMENT_KEY, CLOSED_CLAIM_STATUSES, describeAssignmentRule, describeRuleScope, managerCoversRule, parseAssignmentRules,
  type AssignmentRule,
} from '../domain/claims/assignment.ts';

export type AssignmentRuleView = {
  id: string;
  scope: string;
  words: string;
  people: Array<{ id: string; name: string; active: boolean }>;
  /** Inside the manager's own lines and regions, so they may remove it. */
  yours: boolean;
};

export type AssignmentRulesView = {
  live: { version: number; liveAt: string | null; approver: string | null; rules: AssignmentRuleView[] } | null;
  pending: {
    id: string; version: number; state: string; reason: string; author: string; mine: boolean; createdAt: string;
    testSummary: string | null; effectiveFrom: string | null; rules: AssignmentRuleView[];
  } | null;
  sentBack: { version: number; withdrawn: boolean; note: string | null; by: string | null; at: string | null } | null;
  options: {
    lines: Array<'health' | 'motor'>;
    regions: string[];
    /** The manager works every region, so a rule may cover any region. */
    anyRegion: boolean;
    people: Array<{ id: string; name: string; senior: boolean; lines: string[]; regions: string[]; openClaims: number }>;
  };
};

type ConfigRow = { id: string; version: number; state: string; body: unknown; reason: string; author: string; author_id: string; created_at: string; live_at: string | null; effective_from: string | null; approver: string | null; test_summary: string | null };

export async function assignmentRulesFor(db: Db, actor: UserActor): Promise<AssignmentRulesView> {
  const lines = actor.lines.filter((l): l is 'health' | 'motor' => l === 'health' || l === 'motor');
  const [versions, people, regionRows] = await Promise.all([
    db.query<ConfigRow>(
      `select ci.id, ci.version, ci.state, ci.body, ci.reason, coalesce(a.display_name, ci.author) as author, ci.author as author_id, ci.created_at::text as created_at,
              ci.live_at::text as live_at, ci.effective_from::text as effective_from, ap.display_name as approver, ci.test_report->>'summary' as test_summary
         from insure.config_items ci
         left join insure.users a on a.id::text = ci.author
         left join insure.users ap on ap.id::text = ci.approver
        where ci.kind = 'rule_set' and ci.key = $1 and ci.state <> 'retired'
        order by ci.version desc`, [CLAIM_ASSIGNMENT_KEY]),
    db.query<{ id: string; name: string; senior: boolean; lines: string[]; regions: string[]; openClaims: number }>(
      `select u.id, u.display_name as name, bool_or(r.role = 'senior_processor') as senior, u.lines, u.regions,
              (select count(*)::int from insure.claims c where c.assigned_to = u.id and c.status <> all($3::text[])) as "openClaims"
         from insure.users u
         join insure.role_assignments r on r.user_id = u.id and r.status = 'active' and r.role in ('claims_processor', 'senior_processor')
        where u.kind = 'staff' and u.active and u.lines && $1::text[]
          and (cardinality($2::text[]) = 0 or cardinality(u.regions) = 0 or u.regions && $2::text[])
        group by u.id
        order by u.display_name`, [lines, actor.regions, CLOSED_CLAIM_STATUSES]),
    actor.regions.length
      ? Promise.resolve([] as Array<{ region: string }>)
      : db.query<{ region: string }>(
        `select distinct region from (
           select unnest(regions) as region from insure.users where kind = 'staff' and active
           union select region from insure.parties where region is not null
         ) r where region <> '' order by region`),
  ]);

  const liveRow = versions.find((v) => v.state === 'live') ?? null;
  const pendingRow = versions.find((v) => ['draft', 'tested', 'approved', 'scheduled'].includes(v.state)) ?? null;
  const latest = versions[0] ?? null;
  const sentBackRow = latest && latest.state === 'rejected' && !pendingRow && (!liveRow || latest.version > liveRow.version) ? latest : null;

  const ruleIds = [...new Set(versions.filter((v) => v === liveRow || v === pendingRow).flatMap((v) => parseAssignmentRules(v.body).flatMap((r) => r.people.map((p) => p.id))))];
  const [named, sentBackEvent] = await Promise.all([
    ruleIds.length
      ? db.query<{ id: string; name: string; active: boolean }>('select id::text as id, display_name as name, active from insure.users where id = any($1::uuid[])', [ruleIds])
      : Promise.resolve([] as Array<{ id: string; name: string; active: boolean }>),
    sentBackRow
      ? db.maybe<{ action: string; reason: string | null; actor_label: string | null; at: string }>(
        `select action, reason, actor_label, at::text as at from insure.audit_events
          where record_type = 'config' and record_ref = $1 and action in ('config.rejected', 'config.withdrawn') order by id desc limit 1`,
        [`rule_set/${CLAIM_ASSIGNMENT_KEY}@${sentBackRow.version}`])
      : Promise.resolve(null),
  ]);
  const current = new Map(named.map((n) => [n.id, n]));
  const view = (rule: AssignmentRule): AssignmentRuleView => {
    const people = rule.people.map((p) => ({ id: p.id, name: current.get(p.id)?.name ?? p.name, active: current.get(p.id)?.active ?? false }));
    return {
      id: rule.id, scope: describeRuleScope(rule), words: describeAssignmentRule(rule, (p) => current.get(p.id)?.name ?? p.name), people,
      yours: managerCoversRule(actor, rule),
    };
  };

  return {
    live: liveRow ? { version: liveRow.version, liveAt: liveRow.live_at, approver: liveRow.approver, rules: parseAssignmentRules(liveRow.body).map(view) } : null,
    pending: pendingRow ? {
      id: pendingRow.id, version: pendingRow.version, state: pendingRow.state, reason: pendingRow.reason, author: pendingRow.author,
      mine: pendingRow.author_id === actor.id, createdAt: pendingRow.created_at,
      testSummary: pendingRow.test_summary, effectiveFrom: pendingRow.effective_from, rules: parseAssignmentRules(pendingRow.body).map(view),
    } : null,
    sentBack: sentBackRow ? {
      version: sentBackRow.version, withdrawn: sentBackEvent?.action === 'config.withdrawn', note: sentBackEvent?.action === 'config.rejected' ? sentBackEvent.reason : null,
      by: sentBackEvent?.actor_label ?? null, at: sentBackEvent?.at ?? null,
    } : null,
    options: { lines, regions: actor.regions.length ? [...actor.regions] : regionRows.map((r) => r.region), anyRegion: !actor.regions.length, people },
  };
}

/** The replay test result of each assignment rule version still in flight, for the administrator's rules studio. */
export async function assignmentRulesTestSummaries(db: Db): Promise<Record<string, string>> {
  const rows = await db.query<{ id: string; summary: string }>(
    `select id::text as id, test_report->>'summary' as summary from insure.config_items
      where kind = 'rule_set' and key = $1 and state in ('tested', 'approved', 'scheduled') and test_report ? 'summary'`, [CLAIM_ASSIGNMENT_KEY]);
  return Object.fromEntries(rows.map((r) => [r.id, r.summary]));
}
