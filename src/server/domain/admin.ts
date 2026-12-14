// Control console (§22, A1–A8): users and roles with four-eyes, access reviews, break-glass, the configuration
// lifecycle (draft → tested → approved → scheduled → live → retired) with replay tests and outer bounds, kill
// switches, the model registry, partner network administration, catastrophe mode, and demo controls (time travel,
// failure toggles). Every change is attributable and audited; nobody approves their own change.

import type { Ctx } from '../db.ts';
import { DomainError, ForbiddenError, audit, emit } from '../db.ts';
import { ROLE_LABELS, hasRole, type Role } from '../core/types.ts';
import { invalidateConfig, type ClaimThresholds, type MessageTemplate } from '../config.ts';
import { invalidateClock } from '../clock.ts';
import { requireRole } from '../policy.ts';
import { createTask, completeTasks } from './tasks.ts';
import { KILL_SWITCH_ROLES, isDecisionPoint } from './kill-switches.ts';
import { notifyUser } from './notify.ts';
import { assertCanPropose, assertRoleFitsAccount } from './role-ladder.ts';
import { resolveBusinessOwner } from './ownership.ts';
import { assertAssignmentRulesApprover, isAssignmentRules, replayAssignmentRules } from './claims/assignment-rules.ts';

// ---------------------------------------------------------------- users, roles, segregation of duties (A1)
/**
 * Toxic combinations (§12.2): nobody both maintains payee data / processes claims and releases payments, etc. The one
 * administrator holds every admin role; the operations manager is their second person, so grant-and-approve and
 * write-and-approve are still split by the four-eyes checks below.
 */
export const SOD_CONFLICTS: Array<[Role, Role, string]> = [
  ['finance_officer', 'claims_processor', 'A claims handler cannot also release payments'],
  ['finance_officer', 'senior_processor', 'A claims handler cannot also release payments'],
  ['finance_officer', 'claims_manager', 'Claim approvers cannot release payments'],
  ['compliance_auditor', 'claims_manager', 'Auditors must be independent of claim decisions'],
  ['fraud_investigator', 'claims_processor', 'Investigators do not process the claims they investigate'],
];

export function sodConflict(existing: Role[], adding: Role): string | null {
  for (const [a, b, why] of SOD_CONFLICTS) {
    if ((a === adding && existing.includes(b)) || (b === adding && existing.includes(a))) return why;
  }
  return null;
}

export async function updateUserAttributes(ctx: Ctx, userId: string, input: { lines?: string[]; regions?: string[]; authorityLimitPaise?: number; title?: string; active?: boolean }) {
  requireRole(ctx.actor, 'user_admin');
  if (userId === ctx.actor.id) throw new ForbiddenError('You cannot change your own access');
  const before = await ctx.db.one<Record<string, unknown>>('select lines, regions, authority_limit_paise, title, active from insure.users where id = $1', [userId]);
  await ctx.db.query(`update insure.users set lines = coalesce($2, lines), regions = coalesce($3, regions), authority_limit_paise = coalesce($4, authority_limit_paise),
      title = coalesce($5, title), active = coalesce($6, active), version = version + 1 where id = $1`,
    [userId, input.lines ?? null, input.regions ?? null, input.authorityLimitPaise ?? null, input.title ?? null, input.active ?? null]);
  audit(ctx, 'user.attributes', 'user', userId, { before, after: input });
}

export async function requestRole(ctx: Ctx, userId: string, role: Role, input: { expiresAt?: string | null; reason: string }) {
  if (!(role in ROLE_LABELS)) throw new DomainError('invalid', 'Unknown role');
  // The role ladder (role-ladder.ts): a person proposes only roles below their own level, in their own area.
  assertCanPropose(ctx.actor, role);
  if (userId === ctx.actor.id) throw new ForbiddenError('You cannot grant yourself a role');
  if (input.reason.trim().length < 5) throw new DomainError('invalid', 'Record why this access is needed');
  const target = await ctx.db.one<{ kind: string }>('select kind from insure.users where id = $1', [userId]);
  assertRoleFitsAccount(target.kind, role);
  const current = await ctx.db.query<{ role: Role }>("select role from insure.role_assignments where user_id = $1 and status in ('active','pending_approval')", [userId]);
  const clash = sodConflict(current.map((r) => r.role), role);
  if (clash) throw new DomainError('sod', `Segregation of duties: ${clash}`);
  const row = await ctx.db.one<{ id: string }>(
    `insert into insure.role_assignments(user_id, role, status, granted_by, granted_at, expires_at, review_due_at) values ($1,$2,'pending_approval',$3,$4,$5,$6)
     on conflict (user_id, role) do update set status = 'pending_approval', granted_by = excluded.granted_by, approved_by = null, granted_at = excluded.granted_at, expires_at = excluded.expires_at
     returning id`,
    [userId, role, ctx.actor.id, ctx.now.toISOString(), input.expiresAt ?? null, new Date(ctx.now.getTime() + 90 * 86400_000).toISOString()]);
  // An admin's grant goes to the operations manager; a manager's grant goes to the admin. Never the proposer.
  const approverQueue: Role = hasRole(ctx.actor, 'security_admin', 'user_admin') ? 'claims_manager' : 'security_admin';
  await createTask(ctx, { type: 'role_approval', title: `Approve ${ROLE_LABELS[role]} for a user`, recordType: 'role_assignment', recordId: row.id, queueRole: approverQueue, dueAt: new Date(ctx.now.getTime() + 86400_000), priority: 2 });
  audit(ctx, 'role.requested', 'user', userId, { role, expiresAt: input.expiresAt ?? null }, input.reason);
  return row.id;
}

export async function decideRole(ctx: Ctx, assignmentId: string, approve: boolean, note: string) {
  const actor = requireRole(ctx.actor, 'security_admin', 'claims_manager');
  const r = await ctx.db.one<{ user_id: string; role: Role; granted_by: string; status: string }>('select user_id, role, granted_by, status from insure.role_assignments where id = $1 for update', [assignmentId]);
  if (r.status !== 'pending_approval') throw new DomainError('state', 'Already decided');
  if (r.granted_by === actor.id || r.user_id === actor.id) throw new DomainError('four_eyes', 'Four-eyes: someone else must approve this', 403);
  await ctx.db.query('update insure.role_assignments set status = $2, approved_by = $3 where id = $1', [assignmentId, approve ? 'active' : 'revoked', actor.id]);
  await completeTasks(ctx, assignmentId, ['role_approval']);
  audit(ctx, approve ? 'role.approved' : 'role.rejected', 'user', r.user_id, { role: r.role }, note);
  emit(ctx, 'access.changed', { recordRef: r.user_id }, { role: r.role, approve });
}

export async function revokeRole(ctx: Ctx, userId: string, role: Role, reason: string) {
  requireRole(ctx.actor, 'user_admin', 'security_admin');
  // Nobody changes their own access: another administrator, or an access review, revokes it.
  if (userId === ctx.actor.id) throw new ForbiddenError('You cannot revoke your own roles');
  if (reason.trim().length < 5) throw new DomainError('invalid', 'Record why the role is being revoked');
  await ctx.db.query("update insure.role_assignments set status = 'revoked' where user_id = $1 and role = $2", [userId, role]);
  audit(ctx, 'role.revoked', 'user', userId, { role }, reason);
}

export async function startAccessReview(ctx: Ctx, campaign: string) {
  requireRole(ctx.actor, 'security_admin', 'compliance_auditor');
  if (campaign.trim().length < 3) throw new DomainError('invalid', 'Name the review');
  // One review at a time: a second one would ask the same people about the same roles twice.
  const open = await ctx.db.maybe<{ n: number }>('select count(*)::int as n from insure.access_reviews where decision is null');
  if (open && open.n > 0) throw new DomainError('state', 'A review is still open. Finish it before starting another');
  const rows = await ctx.db.query<{ user_id: string; role: string }>(
    "select r.user_id, r.role from insure.role_assignments r join insure.users u on u.id = r.user_id where r.status = 'active' and u.kind in ('staff','admin')");
  const reviewers = await ctx.db.query<{ id: string }>("select u.id from insure.users u join insure.role_assignments r on r.user_id = u.id and r.role in ('security_admin','claims_manager') and r.status = 'active' order by u.display_name");
  let n = 0;
  for (const row of rows) {
    const reviewer = reviewers.find((x) => x.id !== row.user_id);
    if (!reviewer) continue;
    await ctx.db.query('insert into insure.access_reviews(campaign, user_id, role, reviewer_id, due_at) values ($1,$2,$3,$4,$5)',
      [campaign, row.user_id, row.role, reviewer.id, new Date(ctx.now.getTime() + 14 * 86400_000).toISOString()]);
    n += 1;
  }
  audit(ctx, 'access_review.started', 'access_review', campaign, { items: n });
  return n;
}

export async function decideAccessReview(ctx: Ctx, id: string, decision: 'confirm' | 'revoke', note: string) {
  const r = await ctx.db.one<{ user_id: string; role: Role; reviewer_id: string | null; decision: string | null }>('select user_id, role, reviewer_id, decision from insure.access_reviews where id = $1 for update', [id]);
  if (r.reviewer_id !== ctx.actor.id) throw new ForbiddenError('This item is assigned to another reviewer');
  if (r.decision) throw new DomainError('state', 'Already reviewed');
  await ctx.db.query('update insure.access_reviews set decision = $2, decided_at = $3, note = $4 where id = $1', [id, decision, ctx.now.toISOString(), note]);
  if (decision === 'revoke') await ctx.db.query("update insure.role_assignments set status = 'revoked' where user_id = $1 and role = $2", [r.user_id, r.role]);
  audit(ctx, `access_review.${decision}`, 'user', r.user_id, { role: r.role }, note);
}

/** Break-glass: time-boxed emergency read access, reason mandatory, reviewed afterwards by someone else. */
export async function requestBreakGlass(ctx: Ctx, input: { reason: string; scope: string; minutes: number }) {
  if (ctx.actor.kind !== 'user' || ctx.actor.userKind === 'customer' || ctx.actor.userKind === 'partner') throw new ForbiddenError();
  if (input.reason.trim().length < 10) throw new DomainError('invalid', 'Give the incident or reason in at least a sentence');
  const minutes = Math.min(Math.max(input.minutes, 5), 240);
  const row = await ctx.db.one<{ id: string }>('insert into insure.break_glass(user_id, reason, scope, granted_at, expires_at) values ($1,$2,$3,$4,$5) returning id',
    [ctx.actor.id, input.reason, input.scope, ctx.now.toISOString(), new Date(ctx.now.getTime() + minutes * 60_000).toISOString()]);
  await createTask(ctx, { type: 'break_glass_review', title: `Review break-glass by ${ctx.actor.name}`, recordType: 'break_glass', recordId: row.id, queueRole: 'security_admin', dueAt: new Date(ctx.now.getTime() + 86400_000), priority: 1 });
  emit(ctx, 'security.break_glass', { recordRef: ctx.actor.id }, { minutes, scope: input.scope });
  audit(ctx, 'security.break_glass', 'user', ctx.actor.id, { minutes, scope: input.scope }, input.reason);
}

export async function reviewBreakGlass(ctx: Ctx, id: string, note: string) {
  requireRole(ctx.actor, 'security_admin', 'compliance_auditor');
  const b = await ctx.db.one<{ user_id: string }>('select user_id from insure.break_glass where id = $1', [id]);
  if (b.user_id === ctx.actor.id) throw new DomainError('four_eyes', 'Someone else must review your break-glass use', 403);
  await ctx.db.query('update insure.break_glass set reviewed_by = $2, reviewed_at = $3, review_note = $4 where id = $1', [id, ctx.actor.id, ctx.now.toISOString(), note]);
  await completeTasks(ctx, id, ['break_glass_review']);
  audit(ctx, 'security.break_glass.reviewed', 'user', b.user_id, {}, note);
}

// ---------------------------------------------------------------- configuration lifecycle (A2, A3, A4)
type ConfigKind = 'rule_set' | 'threshold' | 'template' | 'checklist' | 'offer' | 'sla' | 'reason_codes' | 'authority_matrix' | 'feature_flag' | 'branding' | 'cadence';
const AUTHOR_ROLES: Record<ConfigKind, Role[]> = {
  rule_set: ['rules_configurator'], checklist: ['rules_configurator'], reason_codes: ['rules_configurator'],
  threshold: ['threshold_owner'], sla: ['threshold_owner'], offer: ['threshold_owner'], cadence: ['template_admin', 'threshold_owner'],
  template: ['template_admin'], branding: ['template_admin'], authority_matrix: ['security_admin'], feature_flag: ['integration_admin'],
};
// The operations manager is the second person for every kind: the admin writes a change, the manager approves it.
const APPROVER_ROLES: Record<ConfigKind, Role[]> = {
  rule_set: ['rules_configurator', 'compliance_auditor', 'claims_manager'], checklist: ['rules_configurator', 'claims_manager'], reason_codes: ['rules_configurator', 'compliance_auditor', 'claims_manager'],
  threshold: ['threshold_owner', 'claims_manager'], sla: ['threshold_owner', 'compliance_auditor', 'claims_manager'], offer: ['threshold_owner', 'claims_manager'], cadence: ['template_admin', 'threshold_owner', 'claims_manager'],
  template: ['template_admin', 'compliance_auditor', 'claims_manager'], branding: ['template_admin', 'claims_manager'], authority_matrix: ['security_admin', 'claims_manager'], feature_flag: ['integration_admin', 'security_admin', 'claims_manager'],
};

type ConfigRow = { id: string; kind: ConfigKind; key: string; version: number; state: string; body: unknown; author: string; approver: string | null; emergency: boolean; third_eye: string | null; effective_from: string | null; test_report: unknown };

async function loadConfig(ctx: Ctx, id: string) {
  return ctx.db.one<ConfigRow>('select id, kind, key, version, state, body, author, approver, emergency, third_eye, effective_from::text, test_report from insure.config_items where id = $1 for update', [id]);
}

/** Outer bounds: some values cannot be set outside a range even with approval (§10, §22). */
export function checkOuterBounds(kind: ConfigKind, body: unknown): string[] {
  const problems: string[] = [];
  if (kind === 'threshold') {
    const b = body as Partial<ClaimThresholds>;
    if (b.outerBounds && b.stpCapPaise) {
      for (const [type, cap] of Object.entries(b.stpCapPaise)) if (cap > b.outerBounds.stpCapMaxPaise) problems.push(`STP cap for ${type} is above the outer bound`);
    }
    if (b.outerBounds && b.samplingRatePercent !== undefined && b.samplingRatePercent < b.outerBounds.samplingMinPercent) problems.push('Audit sampling below the minimum');
    if (b.outerBounds && b.confidenceThreshold !== undefined && b.confidenceThreshold < b.outerBounds.confidenceMin) problems.push('Confidence threshold below the minimum');
  }
  if (kind === 'template') {
    const t = body as Partial<MessageTemplate>;
    if (!t.en?.body || !t.hi?.body) problems.push('Both English and Hindi text are required');
    const vars = (s: string | undefined) => new Set([...(s ?? '').matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]));
    const en = vars(t.en?.body); const hi = vars(t.hi?.body);
    for (const v of en) if (!hi.has(v)) problems.push(`Hindi text is missing {{${v}}}`);
    if (/\b(only today|last chance|hurry|act now)\b/i.test(t.en?.body ?? '')) problems.push('False urgency wording is not allowed (dark patterns)');
  }
  return problems;
}

/** `businessOwnerId` names who answers for the rule. Left out, the new version keeps the current version's owner. */
export async function draftConfig(ctx: Ctx, input: { kind: ConfigKind; key: string; body: unknown; reason: string; emergency?: boolean; businessOwnerId?: string | null }) {
  requireRole(ctx.actor, ...AUTHOR_ROLES[input.kind]);
  if (input.reason.trim().length < 10) throw new DomainError('invalid', 'Explain the change and why');
  const problems = checkOuterBounds(input.kind, input.body);
  if (problems.length) throw new DomainError('bounds', problems.join('; '));
  const businessOwner = await resolveBusinessOwner(ctx, input.kind, input.key, input.businessOwnerId);
  const v = await ctx.db.maybe<{ v: number }>('select max(version) as v from insure.config_items where kind = $1 and key = $2', [input.kind, input.key]);
  const row = await ctx.db.one<{ id: string; version: number }>(
    `insert into insure.config_items(kind, key, version, state, body, reason, author, business_owner_id, emergency, created_at) values ($1,$2,$3,'draft',$4,$5,$6,$7,$8,$9) returning id, version`,
    [input.kind, input.key, (v?.v ?? 0) + 1, JSON.stringify(input.body), input.reason, ctx.actor.id, businessOwner, Boolean(input.emergency), ctx.now.toISOString()]);
  audit(ctx, 'config.drafted', 'config', `${input.kind}/${input.key}@${row.version}`, { emergency: Boolean(input.emergency), businessOwner }, input.reason);
  return row;
}

export async function editDraft(ctx: Ctx, id: string, body: unknown) {
  const c = await loadConfig(ctx, id);
  if (c.author !== ctx.actor.id) throw new ForbiddenError('Only the author edits a draft');
  if (c.state !== 'draft') throw new DomainError('state', 'Only a draft can be edited. Create a new version');
  const problems = checkOuterBounds(c.kind, body);
  if (problems.length) throw new DomainError('bounds', problems.join('; '));
  await ctx.db.query('update insure.config_items set body = $2, test_report = null where id = $1', [id, JSON.stringify(body)]);
}

/**
 * Replay test (A2/A3): re-runs recent decisions against the draft and reports what would change. For thresholds,
 * claims decided in the last 90 days are re-checked against the draft caps and lanes; templates are rendered.
 */
export async function testConfig(ctx: Ctx, id: string) {
  const c = await loadConfig(ctx, id);
  if (c.state !== 'draft') throw new DomainError('state', 'Only a draft is tested');
  let report: Record<string, unknown> = { at: ctx.now.toISOString(), by: ctx.actor.name };
  if (c.kind === 'threshold' && c.key === 'claims') {
    const b = c.body as ClaimThresholds;
    const rows = await ctx.db.query<{ claim_no: string; claim_type: string; lane: string | null; amount: number; by_rule: boolean }>(
      `select c.claim_no, c.claim_type, c.lane, d.amount_paise as amount, d.decided_by_rule is not null as by_rule
         from insure.decisions d join insure.claims c on c.id = d.claim_id where d.outcome = 'approved' and d.decided_at > $1::timestamptz - interval '90 days'`, [ctx.now.toISOString()]);
    const lostStp = rows.filter((r) => r.by_rule && r.amount > (b.stpCapPaise[r.claim_type] ?? 0)).map((r) => r.claim_no);
    const newlyEligible = rows.filter((r) => !r.by_rule && r.lane === 'fast' && r.amount <= (b.stpCapPaise[r.claim_type] ?? 0)).map((r) => r.claim_no);
    report = { ...report, replayed: rows.length, wouldLeaveStp: lostStp, couldBecomeStp: newlyEligible, samplingRatePercent: b.samplingRatePercent, summary: `${rows.length} decisions replayed: ${lostStp.length} would no longer be automatic, ${newlyEligible.length} more could be.` };
  } else if (isAssignmentRules(c.kind, c.key)) {
    report = { ...report, ...(await replayAssignmentRules(ctx, c.body)) };
  } else if (c.kind === 'template') {
    const t = c.body as MessageTemplate;
    const sample = (s: string) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => `[${k}]`);
    report = { ...report, preview: { en: sample(t.en.body), hi: sample(t.hi.body) }, summary: 'Rendered in English and Hindi with sample values.' };
  } else {
    report = { ...report, summary: 'Structure validated. No replay is available for this kind.' };
  }
  const problems = checkOuterBounds(c.kind, c.body);
  if (problems.length) throw new DomainError('bounds', problems.join('; '));
  await ctx.db.query("update insure.config_items set state = 'tested', test_report = $2 where id = $1", [id, JSON.stringify(report)]);
  audit(ctx, 'config.tested', 'config', `${c.kind}/${c.key}@${c.version}`, report);
  return report;
}

export async function approveConfig(ctx: Ctx, id: string, note: string) {
  const c = await loadConfig(ctx, id);
  requireRole(ctx.actor, ...APPROVER_ROLES[c.kind]);
  if (c.state !== 'tested') throw new DomainError('state', 'Test the change before approval');
  if (c.author === ctx.actor.id) throw new DomainError('four_eyes', 'You wrote this change. Someone else must approve it', 403);
  if (isAssignmentRules(c.kind, c.key)) await assertAssignmentRulesApprover(ctx, ctx.actor, c.author);
  await ctx.db.query("update insure.config_items set state = 'approved', approver = $2, approved_at = $3 where id = $1", [id, ctx.actor.id, ctx.now.toISOString()]);
  audit(ctx, 'config.approved', 'config', `${c.kind}/${c.key}@${c.version}`, {}, note);
}

export async function thirdEyeConfig(ctx: Ctx, id: string, note: string) {
  const c = await loadConfig(ctx, id);
  if (!c.emergency) throw new DomainError('state', 'Only emergency changes need a third approver');
  if ([c.author, c.approver].includes(ctx.actor.id)) throw new DomainError('four_eyes', 'A third, different person is required', 403);
  requireRole(ctx.actor, 'compliance_auditor', 'security_admin', 'claims_manager');
  await ctx.db.query('update insure.config_items set third_eye = $2 where id = $1', [id, ctx.actor.id]);
  audit(ctx, 'config.third_eye', 'config', `${c.kind}/${c.key}@${c.version}`, {}, note);
}

export async function scheduleConfig(ctx: Ctx, id: string, effectiveFrom: string) {
  const c = await loadConfig(ctx, id);
  if (c.state !== 'approved') throw new DomainError('state', 'Only an approved change can be scheduled');
  if (c.author !== ctx.actor.id && c.approver !== ctx.actor.id) throw new ForbiddenError();
  if (c.emergency && !c.third_eye) throw new DomainError('third_eye', 'An emergency change needs a third approver before it goes live');
  const when = Date.parse(effectiveFrom);
  if (Number.isNaN(when)) throw new DomainError('invalid', 'Choose when it takes effect');
  await ctx.db.query("update insure.config_items set state = 'scheduled', effective_from = $2 where id = $1", [id, new Date(Math.max(when, ctx.now.getTime())).toISOString()]);
  audit(ctx, 'config.scheduled', 'config', `${c.kind}/${c.key}@${c.version}`, { effectiveFrom });
  await activateDueConfigs(ctx);
}

export async function rejectConfig(ctx: Ctx, id: string, note: string) {
  const c = await loadConfig(ctx, id);
  if (c.author === ctx.actor.id) throw new ForbiddenError('Withdraw your own draft instead');
  requireRole(ctx.actor, ...APPROVER_ROLES[c.kind]);
  await ctx.db.query("update insure.config_items set state = 'rejected' where id = $1 and state in ('draft','tested','approved')", [id]);
  audit(ctx, 'config.rejected', 'config', `${c.kind}/${c.key}@${c.version}`, {}, note);
}

/**
 * The author takes back their own change before anyone approves it. Only a draft or tested version can be withdrawn.
 * There is no separate state for it: the version closes as rejected, and the audit entry says the author withdrew it.
 */
export async function withdrawConfig(ctx: Ctx, id: string, note: string) {
  const c = await loadConfig(ctx, id);
  if (c.author !== ctx.actor.id) throw new ForbiddenError('Only the person who wrote this change can withdraw it');
  if (c.state !== 'draft' && c.state !== 'tested') throw new DomainError('state', 'Only a draft or tested change can be withdrawn');
  await ctx.db.query("update insure.config_items set state = 'rejected' where id = $1 and state in ('draft','tested')", [id]);
  audit(ctx, 'config.withdrawn', 'config', `${c.kind}/${c.key}@${c.version}`, { from: c.state }, note.trim() || 'Withdrawn by the author');
}

/** Scheduler and on schedule: scheduled versions whose time has come become live; the previous live retires. */
export async function activateDueConfigs(ctx: Ctx) {
  const due = await ctx.db.query<{ id: string; kind: string; key: string; version: number }>(
    "select id, kind, key, version from insure.config_items where state = 'scheduled' and effective_from <= $1 order by effective_from", [ctx.now.toISOString()]);
  for (const d of due) {
    await ctx.db.query("update insure.config_items set state = 'retired', retired_at = $3 where kind = $1 and key = $2 and state = 'live'", [d.kind, d.key, ctx.now.toISOString()]);
    await ctx.db.query("update insure.config_items set state = 'live', live_at = $2 where id = $1", [d.id, ctx.now.toISOString()]);
    emit(ctx, 'config.live', { recordRef: `${d.kind}/${d.key}@${d.version}` }, {});
    audit(ctx, 'config.live', 'config', `${d.kind}/${d.key}@${d.version}`, {});
  }
  if (due.length) invalidateConfig();
  return due.length;
}

/** Rollback = a new draft carrying the previous version's body, through the same lifecycle (fast-tracked as emergency). */
export async function rollbackConfig(ctx: Ctx, kind: ConfigKind, key: string, reason: string) {
  const prev = await ctx.db.maybe<{ body: unknown; version: number }>("select body, version from insure.config_items where kind = $1 and key = $2 and state = 'retired' order by version desc limit 1", [kind, key]);
  if (!prev) throw new DomainError('state', 'There is no previous version to return to');
  return draftConfig(ctx, { kind, key, body: prev.body, reason: `Rollback to v${prev.version}: ${reason}`, emergency: true });
}

// ---------------------------------------------------------------- kill switches and models (A5)
export async function setKillSwitch(ctx: Ctx, input: { decisionPoint: string; scope?: string; active: boolean; reason: string }) {
  requireRole(ctx.actor, ...KILL_SWITCH_ROLES);
  if (input.reason.trim().length < 10) throw new DomainError('invalid', 'Record why');
  if (!isDecisionPoint(input.decisionPoint)) throw new DomainError('invalid', 'That is not a decision point the system checks');
  await ctx.db.query(`insert into insure.kill_switches(decision_point, scope, active, reason, changed_by, changed_at) values ($1,$2,$3,$4,$5,$6)
    on conflict (decision_point, scope) do update set active = excluded.active, reason = excluded.reason, changed_by = excluded.changed_by, changed_at = excluded.changed_at`,
    [input.decisionPoint, input.scope ?? 'all', input.active, input.reason, ctx.actor.id, ctx.now.toISOString()]);
  emit(ctx, 'control.kill_switch', { recordRef: input.decisionPoint }, { active: input.active, scope: input.scope ?? 'all' });
  audit(ctx, input.active ? 'kill_switch.on' : 'kill_switch.off', 'kill_switch', `${input.decisionPoint}/${input.scope ?? 'all'}`, {}, input.reason);
}

export async function promoteModel(ctx: Ctx, modelId: string, stage: 'shadow' | 'challenger' | 'champion' | 'retired', note: string) {
  const actor = requireRole(ctx.actor, 'model_owner');
  const m = await ctx.db.one<{ model_key: string; version: string; owner_id: string | null; validation_report: string | null }>('select model_key, version, owner_id, validation_report from insure.models where id = $1', [modelId]);
  if (stage === 'champion' || stage === 'challenger') {
    if (!m.validation_report) throw new DomainError('validation', 'An independent validation report is required before promotion');
    if (m.owner_id === actor.id && stage === 'champion') {
      const second = await ctx.db.maybe("select 1 from insure.audit_events where action = 'model.promotion_endorsed' and record_ref = $1 and actor <> $2", [`${m.model_key}@${m.version}`, actor.id]);
      if (!second) throw new DomainError('four_eyes', 'Another model owner must endorse a champion promotion first', 403);
    }
  }
  if (stage === 'champion') await ctx.db.query("update insure.models set stage = 'retired' where model_key = $1 and stage = 'champion' and id <> $2", [m.model_key, modelId]);
  await ctx.db.query('update insure.models set stage = $2, promoted_at = $3 where id = $1', [modelId, stage, ctx.now.toISOString()]);
  audit(ctx, 'model.stage', 'model', `${m.model_key}@${m.version}`, { stage }, note);
}

export async function endorseModel(ctx: Ctx, modelId: string, note: string) {
  requireRole(ctx.actor, 'model_owner', 'compliance_auditor');
  if (note.trim().length < 5) throw new DomainError('invalid', 'Record the basis for the endorsement');
  const m = await ctx.db.one<{ model_key: string; version: string; owner_id: string | null }>('select model_key, version, owner_id from insure.models where id = $1', [modelId]);
  // promoteModel counts only an endorsement by someone other than the owner, so an owner's own one would mislead.
  if (m.owner_id === ctx.actor.id) throw new DomainError('four_eyes', 'You own this model. Another model owner or the compliance auditor endorses it', 403);
  audit(ctx, 'model.promotion_endorsed', 'model', `${m.model_key}@${m.version}`, {}, note);
}

// ---------------------------------------------------------------- partner network (A6)
export async function setPartnerStatus(ctx: Ctx, partnerId: string, input: { empanelment?: 'pipeline' | 'active' | 'suspended' | 'delisted'; cashless?: 'live' | 'suspended'; reason: string }) {
  requireRole(ctx.actor, 'network_admin');
  if (input.reason.trim().length < 10) throw new DomainError('invalid', 'Record the reason (it is shown to the partner)');
  const before = await ctx.db.one<{ name: string; empanelment_status: string; cashless_status: string }>('select name, empanelment_status, cashless_status from insure.partners where id = $1 for update', [partnerId]);
  await ctx.db.query('update insure.partners set empanelment_status = coalesce($2, empanelment_status), cashless_status = coalesce($3, cashless_status), updated_at = $4, version = version + 1 where id = $1',
    [partnerId, input.empanelment ?? null, input.cashless ?? null, ctx.now.toISOString()]);
  for (const u of await ctx.db.query<{ id: string }>('select id from insure.users where partner_id = $1', [partnerId])) {
    await notifyUser(ctx, { userId: u.id, template: 'partner.status_changed', vars: { status: input.cashless === 'suspended' ? 'Cashless suspended' : input.empanelment ?? input.cashless ?? '', reason: input.reason } });
  }
  emit(ctx, 'network.partner_status', { recordRef: before.name, partnerIds: [partnerId] }, { before, after: input });
  audit(ctx, 'network.partner_status', 'partner', before.name, { before, after: input }, input.reason);
}

export async function proposeRateCard(ctx: Ctx, partnerId: string, rates: Record<string, number>, effectiveFrom: string) {
  requireRole(ctx.actor, 'network_admin');
  const v = await ctx.db.maybe<{ v: number }>('select max(version) as v from insure.partner_rate_cards where partner_id = $1', [partnerId]);
  const row = await ctx.db.one<{ id: string }>("insert into insure.partner_rate_cards(partner_id, version, effective_from, rates, state, prepared_by) values ($1,$2,$3,$4,'pending_approval',$5) returning id",
    [partnerId, (v?.v ?? 0) + 1, effectiveFrom, JSON.stringify(rates), ctx.actor.id]);
  await createTask(ctx, { type: 'rate_card_approval', title: 'Approve partner rate card', recordType: 'rate_card', recordId: row.id, queueRole: 'claims_manager', dueAt: new Date(ctx.now.getTime() + 3 * 86400_000), priority: 3 });
  audit(ctx, 'network.rate_card.proposed', 'partner', partnerId, { version: (v?.v ?? 0) + 1 });
  return row.id;
}

export async function approveRateCard(ctx: Ctx, rateCardId: string) {
  requireRole(ctx.actor, 'network_admin', 'claims_manager');
  const r = await ctx.db.one<{ partner_id: string; prepared_by: string; state: string }>('select partner_id, prepared_by, state from insure.partner_rate_cards where id = $1 for update', [rateCardId]);
  if (r.state !== 'pending_approval') throw new DomainError('state', 'Already decided');
  if (r.prepared_by === ctx.actor.id) throw new DomainError('four_eyes', 'Someone else must approve this rate card', 403);
  await ctx.db.query("update insure.partner_rate_cards set state = 'retired' where partner_id = $1 and state = 'live'", [r.partner_id]);
  await ctx.db.query("update insure.partner_rate_cards set state = 'live', approved_by = $2 where id = $1", [rateCardId, ctx.actor.id]);
  await completeTasks(ctx, rateCardId, ['rate_card_approval']);
  audit(ctx, 'network.rate_card.approved', 'partner', r.partner_id, { rateCardId });
}

export async function publishAnnouncement(ctx: Ctx, input: { audience: 'all_partners' | 'hospital' | 'garage' | 'surveyor' | 'investigator' | 'agency'; title: string; body: string }) {
  requireRole(ctx.actor, 'network_admin', 'template_admin');
  if (input.title.trim().length < 5 || input.body.trim().length < 10) throw new DomainError('invalid', 'Write a title and a message');
  await ctx.db.query('insert into insure.announcements(audience, title, body, published_at) values ($1,$2,$3,$4)', [input.audience, input.title, input.body, ctx.now.toISOString()]);
  audit(ctx, 'network.announcement', 'announcement', input.title, { audience: input.audience });
}

// ---------------------------------------------------------------- catastrophe mode and ops (A8)
export async function declareCatastrophe(ctx: Ctx, input: { code: string; name: string; perils: string[]; regions: string[]; days: number; relaxations: Record<string, unknown> }) {
  requireRole(ctx.actor, 'claims_manager', 'integration_admin');
  if (!input.regions.length || !input.perils.length) throw new DomainError('invalid', 'Choose the affected regions and perils');
  await ctx.db.query('insert into insure.catastrophe_events(code, name, perils, regions, declared_at, declared_by, ends_at, relaxations) values ($1,$2,$3,$4,$5,$6,$7,$8)',
    [input.code, input.name, input.perils, input.regions, ctx.now.toISOString(), ctx.actor.id, new Date(ctx.now.getTime() + input.days * 86400_000).toISOString(), JSON.stringify(input.relaxations)]);
  await ctx.db.query("update insure.settings set value = $1, updated_at = now(), updated_by = $2 where key = 'catastrophe_mode'", [JSON.stringify({ code: input.code, name: input.name }), ctx.actor.id]);
  emit(ctx, 'ops.catastrophe.declared', { recordRef: input.code }, { regions: input.regions });
  audit(ctx, 'ops.catastrophe.declared', 'catastrophe', input.code, input);
}

export async function endCatastrophe(ctx: Ctx, code: string, reason = '') {
  requireRole(ctx.actor, 'claims_manager', 'integration_admin');
  const active = await ctx.db.maybe('select 1 from insure.catastrophe_events where code = $1 and active', [code]);
  if (!active) throw new DomainError('state', 'This catastrophe event has already ended');
  await ctx.db.query('update insure.catastrophe_events set active = false, ends_at = $2 where code = $1', [code, ctx.now.toISOString()]);
  await ctx.db.query("update insure.settings set value = 'null', updated_at = now(), updated_by = $1 where key = 'catastrophe_mode'", [ctx.actor.id]);
  audit(ctx, 'ops.catastrophe.ended', 'catastrophe', code, {}, reason.trim() || null);
}

async function assertDemo(ctx: Ctx) {
  const row = await ctx.db.maybe<{ value: boolean }>("select value from insure.settings where key = 'demo_mode'");
  if (row?.value !== true || process.env.DEMO_MODE === 'false') throw new ForbiddenError('These controls are switched off in this environment');
}

/** Demo time travel: shifts insure.now() so clocks, ageing and the scheduler can be shown live. */
export async function setClockOffset(ctx: Ctx, seconds: number) {
  await assertDemo(ctx);
  if (!Number.isFinite(seconds) || Math.abs(seconds) > 400 * 86400) throw new DomainError('invalid', 'Up to 400 days either way');
  await ctx.db.query("update insure.settings set value = $1, updated_at = now(), updated_by = $2 where key = 'clock_offset_seconds'", [JSON.stringify(Math.round(seconds)), ctx.actor.id]);
  invalidateClock();
  audit(ctx, 'demo.time_travel', 'settings', 'clock_offset_seconds', { seconds });
}

export async function setFailureToggles(ctx: Ctx, toggles: Record<string, boolean>) {
  await assertDemo(ctx);
  if (ctx.actor.kind === 'user' && !hasRole(ctx.actor, 'integration_admin', 'security_admin', 'claims_manager', 'user_admin')) throw new ForbiddenError();
  const allowed = ['ocr_low_confidence', 'bank_returns_payment', 'payment_gateway_fails', 'issuance_fails', 'registry_down', 'whatsapp_down'];
  const clean = Object.fromEntries(Object.entries(toggles).filter(([k]) => allowed.includes(k)).map(([k, v]) => [k, Boolean(v)]));
  await ctx.db.query("update insure.settings set value = $1, updated_at = now(), updated_by = $2 where key = 'failure_toggles'", [JSON.stringify(clean), ctx.actor.id]);
  audit(ctx, 'demo.failure_toggles', 'settings', 'failure_toggles', clean);
}

/** Every unmask of a protected field is logged with its reason (§12.2, A7 who-saw-what). */
export async function logReveal(ctx: Ctx, input: { recordType: string; recordRef: string; field: string; reason: string }) {
  if (input.reason.trim().length < 5) throw new DomainError('invalid', 'Say why you need to see it');
  await ctx.db.query('insert into insure.reveal_log(user_id, record_type, record_ref, field, reason, at) values ($1,$2,$3,$4,$5,$6)',
    [ctx.actor.id, input.recordType, input.recordRef, input.field, input.reason, ctx.now.toISOString()]);
  audit(ctx, 'data.revealed', input.recordType, input.recordRef, { field: input.field }, input.reason);
}
