// Rules the claims manager sets for automatic assignment (TODO item 4, step 4). The rule set is live configuration
// (insure.config_items, kind rule_set, key claim_assignment) with the usual lifecycle, but the direction is reversed:
// the claims manager drafts a change from /ops/team, and the administrator tests, approves and schedules it in the
// rules studio (/admin/rules). The matching itself is pure and lives in assignment.ts.
import type { Ctx } from '../../db.ts';
import { DomainError, ForbiddenError, audit, newId } from '../../db.ts';
import type { Actor } from '../../core/types.ts';
import { assertMakerChecker, requireRole } from '../../policy.ts';
import {
  ASSIGNMENT_CLAIM_TYPES, ASSIGNMENT_LANES, CLAIM_ASSIGNMENT_KEY, assignBlock, changeAssignmentRules, describeAssignmentRule,
  matchAssignmentRule, parseAssignmentRules, type AssignTarget, type AssignmentRule, type AssignmentRuleSet,
} from './assignment.ts';

const KIND = 'rule_set';
/** Versions still on their way to live. While one exists, nobody drafts another. */
const IN_FLIGHT = ['draft', 'tested', 'approved', 'scheduled'];

export type NewAssignmentRule = { line: 'health' | 'motor'; region: string | null; claimType: string | null; lane: string | null; people: string[] };

/** One transaction at a time may draft this rule set, so two managers cannot both create version N. */
async function lockRuleSet(ctx: Ctx) {
  await ctx.db.query('select pg_advisory_xact_lock(hashtext($1))', [`config:${KIND}/${CLAIM_ASSIGNMENT_KEY}`]);
}

/**
 * The claims manager drafts a change to the assignment rules: rules to take out and, optionally, one rule to add.
 * The new version starts from the live rules, so rules outside the manager's own lines and regions stay as they are.
 * Every person a new rule names must be able to take such a claim today (active, a processor, on the line and region).
 */
export async function draftAssignmentRules(ctx: Ctx, input: { remove: string[]; add: NewAssignmentRule | null; reason: string }) {
  const manager = requireRole(ctx.actor, 'claims_manager');
  const reason = input.reason.trim();
  if (reason.length < 10) throw new DomainError('invalid', 'Say what changes and why, in a sentence');
  await lockRuleSet(ctx);
  const pending = await ctx.db.maybe<{ version: number; state: string }>(
    'select version, state from insure.config_items where kind = $1 and key = $2 and state = any($3::text[]) order by version desc limit 1',
    [KIND, CLAIM_ASSIGNMENT_KEY, IN_FLIGHT]);
  if (pending) {
    throw new DomainError('pending', `Version ${pending.version} of the assignment rules is still ${pending.state}. Wait for the administrator, or withdraw your draft, before you write another`);
  }
  const live = await ctx.db.maybe<{ version: number; body: unknown }>(
    "select version, body from insure.config_items where kind = $1 and key = $2 and state = 'live'", [KIND, CLAIM_ASSIGNMENT_KEY]);
  const current = parseAssignmentRules(live?.body);

  let add: AssignmentRule | null = null;
  if (input.add) {
    const a = input.add;
    if (a.claimType !== null && !(ASSIGNMENT_CLAIM_TYPES[a.line] ?? []).includes(a.claimType)) throw new DomainError('invalid', 'Choose a claim type on that line');
    if (a.lane !== null && !ASSIGNMENT_LANES.includes(a.lane)) throw new DomainError('invalid', 'Choose a known lane');
    const ids = [...new Set(a.people)];
    if (!ids.length) throw new DomainError('invalid', 'Choose at least one person for the rule');
    const found = await ctx.db.query<AssignTarget & { id: string; name: string }>(
      `select u.id, u.display_name as name, u.kind, u.active, u.lines, u.regions,
              coalesce(array_agg(r.role) filter (where r.status = 'active'), '{}') as roles
         from insure.users u left join insure.role_assignments r on r.user_id = u.id
        where u.id = any($1::uuid[]) group by u.id`, [ids]);
    const people = ids.map((id) => {
      const p = found.find((f) => f.id === id);
      if (!p) throw new DomainError('not_found', 'One of the people you chose was not found');
      if (!p.roles.includes('claims_processor') && !p.roles.includes('senior_processor')) {
        throw new DomainError('not_assignable', `${p.name} is not a claims processor, so automatic assignment never gives them claims`);
      }
      const block = assignBlock(p, { line: a.line, region: a.region, status: 'registered' });
      if (block) throw new DomainError('not_assignable', block.replace(/^That person/, p.name));
      return { id: p.id, name: p.name };
    });
    add = { id: newId().slice(0, 8), line: a.line, region: a.region, claimType: a.claimType, lane: a.lane, people };
  }

  const changed = changeAssignmentRules(current, { remove: input.remove, add }, manager);
  if ('error' in changed) throw new DomainError('invalid', changed.error);
  const body: AssignmentRuleSet = { rules: changed.rules };

  const owner = await ctx.db.maybe<{ owner: string }>(
    `select business_owner_id::text as owner from insure.config_items
      where kind = $1 and key = $2 and business_owner_id is not null order by (state = 'live') desc, version desc limit 1`,
    [KIND, CLAIM_ASSIGNMENT_KEY]);
  const v = await ctx.db.maybe<{ v: number | null }>('select max(version) as v from insure.config_items where kind = $1 and key = $2', [KIND, CLAIM_ASSIGNMENT_KEY]);
  const row = await ctx.db.one<{ id: string; version: number }>(
    `insert into insure.config_items(kind, key, version, state, body, reason, author, business_owner_id, emergency, created_at)
     values ($1, $2, $3, 'draft', $4, $5, $6, $7, false, $8) returning id, version`,
    [KIND, CLAIM_ASSIGNMENT_KEY, (v?.v ?? 0) + 1, JSON.stringify(body), reason, manager.id, owner?.owner ?? manager.id, ctx.now.toISOString()]);
  const removed = current.filter((r) => input.remove.includes(r.id)).map((r) => describeAssignmentRule(r));
  audit(ctx, 'config.drafted', 'config', `${KIND}/${CLAIM_ASSIGNMENT_KEY}@${row.version}`,
    { basedOn: live?.version ?? null, removed, added: add ? describeAssignmentRule(add) : null, rules: body.rules.length }, reason);
  return row;
}

/** The manager takes back their own draft before the administrator approves it. */
export async function withdrawAssignmentRules(ctx: Ctx, id: string) {
  const manager = requireRole(ctx.actor, 'claims_manager');
  const c = await ctx.db.maybe<{ kind: string; key: string; version: number; state: string; author: string }>(
    'select kind, key, version, state, author from insure.config_items where id = $1 for update', [id]);
  if (!c || c.kind !== KIND || c.key !== CLAIM_ASSIGNMENT_KEY) throw new DomainError('not_found', 'That draft was not found');
  if (c.author !== manager.id) throw new ForbiddenError('Only the person who drafted it can withdraw it');
  if (c.state !== 'draft' && c.state !== 'tested') throw new DomainError('state', 'It is already approved. Ask the administrator to send it back');
  await ctx.db.query("update insure.config_items set state = 'rejected' where id = $1", [id]);
  audit(ctx, 'config.withdrawn', 'config', `${KIND}/${CLAIM_ASSIGNMENT_KEY}@${c.version}`, {}, 'Withdrawn by the author');
}

/** Whether a configuration item is the claims manager's assignment rule set. */
export function isAssignmentRules(kind: string, key: string): boolean {
  return kind === KIND && key === CLAIM_ASSIGNMENT_KEY;
}

/**
 * The administrator is the second person for rules a claims manager wrote: never the author (four-eyes), and never
 * another member of operations staff, so the rules a manager writes are checked outside the team they shape. A version
 * the administrator wrote (a rollback, say) goes the usual way, to the operations manager.
 */
export async function assertAssignmentRulesApprover(ctx: Pick<Ctx, 'db'>, actor: Actor, author: string) {
  assertMakerChecker(author, actor, 'rule set');
  const writer = await ctx.db.maybe<{ kind: string }>('select kind from insure.users where id::text = $1', [author]);
  if (writer?.kind === 'staff' && (actor.kind !== 'user' || actor.userKind !== 'admin')) {
    throw new ForbiddenError('A claims manager wrote these assignment rules, so the administrator approves them');
  }
}

/**
 * Replay test for a drafted rule set: the claims of the last 30 days are matched against the draft, and every person
 * it names is checked again. Throws when the body is malformed, so a broken draft never reaches approval.
 */
export async function replayAssignmentRules(ctx: Ctx, body: unknown): Promise<Record<string, unknown>> {
  const rules = parseAssignmentRules(body);
  const stored = (body as { rules?: unknown[] } | null)?.rules;
  if (!Array.isArray(stored) || stored.length !== rules.length) throw new DomainError('bounds', 'Some rules in this version are incomplete. Send it back to the claims manager');
  const ids = [...new Set(rules.flatMap((r) => r.people.map((p) => p.id)))];
  const people = ids.length
    ? await ctx.db.query<AssignTarget & { id: string; name: string }>(
      `select u.id, u.display_name as name, u.kind, u.active, u.lines, u.regions,
              coalesce(array_agg(r.role) filter (where r.status = 'active'), '{}') as roles
         from insure.users u left join insure.role_assignments r on r.user_id = u.id
        where u.id = any($1::uuid[]) group by u.id`, [ids])
    : [];
  const warnings: string[] = [];
  for (const rule of rules) {
    for (const named of rule.people) {
      const p = people.find((x) => x.id === named.id);
      const block = !p ? 'is no longer on the system'
        : !p.roles.includes('claims_processor') && !p.roles.includes('senior_processor') ? 'is no longer a claims processor'
        : assignBlock(p, { line: rule.line, region: rule.region, status: 'registered' })?.replace(/^That person /, '') ?? null;
      if (block) warnings.push(`${named.name} ${block} (${describeAssignmentRule(rule)})`);
    }
  }
  const claims = await ctx.db.query<{ line: string; region: string | null; claim_type: string; lane: string }>(
    // A claim's region is its policyholder's (as in CLAIM_SELECT); claims carry none of their own.
    `select c.line, py.region, c.claim_type, c.lane
       from insure.claims c join insure.policies p on p.id = c.policy_id join insure.parties py on py.id = p.party_id
      where c.status <> 'draft' and c.lane is not null and c.created_at > $1::timestamptz - interval '30 days'`, [ctx.now.toISOString()]);
  const perRule = new Map<string, number>();
  let covered = 0;
  for (const c of claims) {
    const rule = matchAssignmentRule(rules, { line: c.line, region: c.region, claimType: c.claim_type, lane: c.lane });
    if (!rule) continue;
    covered += 1;
    perRule.set(rule.id, (perRule.get(rule.id) ?? 0) + 1);
  }
  const summary = `${claims.length} claims from the last 30 days replayed: ${covered} would go first to the people a rule names, ${claims.length - covered} to the whole team.`
    + (warnings.length ? ` ${warnings.length} named ${warnings.length === 1 ? 'person' : 'people'} cannot take those claims today.` : '');
  return {
    replayed: claims.length, covered,
    rules: rules.map((r) => ({ id: r.id, words: describeAssignmentRule(r), claims: perRule.get(r.id) ?? 0 })),
    warnings, summary,
  };
}
