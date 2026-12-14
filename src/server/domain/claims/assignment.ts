// Who may take a claim (O2, TODO item 4). Pure, so the rule is tested without a database: the person is active staff,
// holds a role that handles claims on the claim's line, works that line, and covers the claim's region when they work by
// region. The manager moves only claims inside their own lines and regions. reassignClaim (decisions.ts) enforces both;
// the claim page and the team page list people with the same rule, and automatic assignment (pipeline.ts) picks from
// the people it allows.
import type { Role } from '../../core/types.ts';

/** Claim statuses that need no more work. A claim in one of these is not assigned or moved. */
export const CLOSED_CLAIM_STATUSES: readonly string[] = ['paid', 'closed', 'rejected', 'withdrawn', 'closed_awaiting_documents'];

const HANDLERS: Record<'health' | 'motor', readonly Role[]> = {
  health: ['claims_processor', 'senior_processor', 'medical_officer', 'claims_manager'],
  motor: ['claims_processor', 'senior_processor', 'motor_assessor', 'claims_manager'],
};

/** The roles that work claims on a line. */
export function handlerRoles(line: string): readonly Role[] {
  return line === 'health' || line === 'motor' ? HANDLERS[line] : [];
}

export type AssignTarget = { kind: string; active: boolean; roles: readonly string[]; lines: readonly string[]; regions: readonly string[] };
export type AssignClaim = { line: string; region: string | null; status: string };

/** Why this person cannot take the claim, or null when they can. */
export function assignBlock(person: AssignTarget, claim: AssignClaim): string | null {
  if (CLOSED_CLAIM_STATUSES.includes(claim.status)) return 'This claim is closed, so it is not assigned to anyone';
  if (person.kind !== 'staff' || !person.active) return 'That person is not an active member of staff';
  const handlers = handlerRoles(claim.line);
  if (!person.roles.some((r) => handlers.includes(r as Role))) return `That person does not handle ${claim.line} claims`;
  if (!person.lines.includes(claim.line)) return `That person does not work on ${claim.line} claims`;
  if (claim.region && person.regions.length && !person.regions.includes(claim.region)) return `That person does not cover the ${claim.region} region`;
  return null;
}

/** The manager's own reach: claims on their lines, and in their regions when they have any. */
export function managerCovers(manager: { lines: readonly string[]; regions: readonly string[] }, claim: { line: string; region: string | null }): boolean {
  if (!manager.lines.includes(claim.line)) return false;
  return !manager.regions.length || !claim.region || manager.regions.includes(claim.region);
}

/** Version of the automatic assignment rule, stored with every automated assignment (rule 5). */
export const AUTO_ASSIGN_RULE = 'rule:ASSIGN@2026.12';

export type AutoCandidate = AssignTarget & { id: string; name: string; openClaims: number; coversAmount: boolean };

/**
 * The person automatic assignment gives a new claim to, or null when nobody fits and the claim waits in the claims
 * manager's queue. Only processors are picked: a senior processor for complex and suspicious claims, otherwise a claims
 * processor, either one when the preferred role has nobody free. Among them, people whose approval limit covers the
 * amount come first, then the fewest open claims, then the name. People with a declared conflict, and whoever filed the
 * claim, are left out before this is called.
 */
export function pickAutoAssignee(people: readonly AutoCandidate[], claim: AssignClaim, lane: string): AutoCandidate | null {
  const preferred = lane === 'complex' || lane === 'suspicious' ? 'senior_processor' : 'claims_processor';
  const ranked = people
    .filter((p) => (p.roles.includes('claims_processor') || p.roles.includes('senior_processor')) && !assignBlock(p, claim))
    .sort((a, b) =>
      Number(b.roles.includes(preferred)) - Number(a.roles.includes(preferred))
      || Number(b.coversAmount) - Number(a.coversAmount)
      || a.openClaims - b.openClaims
      || a.name.localeCompare(b.name));
  return ranked[0] ?? null;
}

// ---------------------------------------------------------------- rules the claims manager sets (TODO item 4, step 4)
// "Motor claims in the west region go to Asha and Bina." The rule set is live configuration (insure.config_items,
// kind rule_set, key claim_assignment): the claims manager drafts a change, the administrator tests and approves it.
// A rule only narrows who automatic assignment looks at first. Every check above still applies to the people it
// names, and when nobody in the group can take the claim, the whole team is considered as before.

/** Configuration key of the claims manager's assignment rules. */
export const CLAIM_ASSIGNMENT_KEY = 'claim_assignment';

/** The live rule set used before anyone has drafted one: no rules, so every claim goes to the whole team. */
export const DEFAULT_ASSIGNMENT_RULES: AssignmentRuleSet = { rules: [] };

export const ASSIGNMENT_LANES: readonly string[] = ['fast', 'standard', 'complex', 'suspicious'];

/** Claim types a rule can name, by line. */
export const ASSIGNMENT_CLAIM_TYPES: Record<'health' | 'motor', readonly string[]> = {
  health: ['cashless', 'reimbursement', 'death'],
  motor: ['own_damage', 'theft', 'third_party', 'death'],
};

const MAX_RULES = 50;
const MAX_PEOPLE = 20;

export type AssignmentRulePerson = { id: string; name: string };

/** Which claims a rule covers (null means any) and the people it gives them to. */
export type AssignmentRule = {
  id: string;
  line: 'health' | 'motor';
  region: string | null;
  claimType: string | null;
  lane: string | null;
  people: AssignmentRulePerson[];
};

export type AssignmentRuleSet = { rules: AssignmentRule[] };

export type RuleClaim = { line: string; region: string | null; claimType: string; lane: string };

/** What is wrong with one rule, in plain words. Empty when it is sound. */
export function assignmentRuleProblems(rule: AssignmentRule): string[] {
  const problems: string[] = [];
  if (!rule.id) problems.push('Each rule needs an id');
  if (rule.line !== 'health' && rule.line !== 'motor') problems.push('Choose health or motor');
  const knownLine = rule.line === 'health' || rule.line === 'motor';
  if (rule.region !== null && !rule.region.trim()) problems.push('Choose a region or any region');
  if (rule.claimType !== null && (!knownLine || !ASSIGNMENT_CLAIM_TYPES[rule.line].includes(rule.claimType))) {
    problems.push(`A ${rule.line} rule cannot name ${rule.claimType.replace(/_/g, ' ')} claims`);
  }
  if (rule.lane !== null && !ASSIGNMENT_LANES.includes(rule.lane)) problems.push('Choose a known lane or any lane');
  if (!rule.people.length) problems.push('Name at least one person');
  if (rule.people.length > MAX_PEOPLE) problems.push(`Name at most ${MAX_PEOPLE} people in one rule`);
  if (new Set(rule.people.map((p) => p.id)).size !== rule.people.length) problems.push('A person is named twice');
  return problems;
}

/**
 * The rules in a stored body, leaving out anything malformed, so a bad row can never stop a claim from being assigned.
 * Drafts are checked with assignmentRuleProblems before they are saved, so nothing is dropped in practice.
 */
export function parseAssignmentRules(body: unknown): AssignmentRule[] {
  const rules = (body as { rules?: unknown } | null | undefined)?.rules;
  if (!Array.isArray(rules)) return [];
  const out: AssignmentRule[] = [];
  for (const raw of rules) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
    const people = Array.isArray(r.people)
      ? r.people.flatMap((p) => {
        const id = text((p as Record<string, unknown> | null)?.id);
        return id ? [{ id, name: text((p as Record<string, unknown>).name) ?? id }] : [];
      })
      : [];
    const rule: AssignmentRule = {
      id: text(r.id) ?? '', line: r.line as 'health' | 'motor', region: text(r.region), claimType: text(r.claimType), lane: text(r.lane), people,
    };
    if (!assignmentRuleProblems(rule).length) out.push(rule);
  }
  return out;
}

/** How narrow a rule is: one point for each of region, claim type and lane it names. */
export function ruleSpecificity(rule: AssignmentRule): number {
  return Number(rule.region !== null) + Number(rule.claimType !== null) + Number(rule.lane !== null);
}

/** Whether a rule covers a claim. */
export function ruleMatches(rule: AssignmentRule, claim: RuleClaim): boolean {
  return rule.line === claim.line
    && (rule.region === null || rule.region === claim.region)
    && (rule.claimType === null || rule.claimType === claim.claimType)
    && (rule.lane === null || rule.lane === claim.lane);
}

/** The rule that applies to a claim: the narrowest one that covers it, the earliest in the list on a tie. */
export function matchAssignmentRule(rules: readonly AssignmentRule[], claim: RuleClaim): AssignmentRule | null {
  let best: AssignmentRule | null = null;
  for (const rule of rules) {
    if (!ruleMatches(rule, claim)) continue;
    if (!best || ruleSpecificity(rule) > ruleSpecificity(best)) best = rule;
  }
  return best;
}

const TYPE_WORDS: Record<string, string> = { cashless: 'cashless', reimbursement: 'reimbursement', death: 'death', own_damage: 'own damage', theft: 'theft', third_party: 'third party' };
const LANE_WORDS: Record<string, string> = { fast: 'fast lane', standard: 'standard', complex: 'complex', suspicious: 'suspicious' };

/** Which claims a rule covers, in plain words: "Motor own damage claims, complex, in the west region". */
export function describeRuleScope(rule: Pick<AssignmentRule, 'line' | 'region' | 'claimType' | 'lane'>): string {
  const line = rule.line === 'health' ? 'Health' : 'Motor';
  const type = rule.claimType ? ` ${TYPE_WORDS[rule.claimType] ?? rule.claimType.replace(/_/g, ' ')}` : '';
  const lane = rule.lane ? `, ${LANE_WORDS[rule.lane] ?? rule.lane}` : '';
  const region = rule.region ? ` in the ${rule.region} region` : ' in any region';
  return `${line}${type} claims${lane},${region}`;
}

/** A whole rule in plain words: "Motor claims, in the west region, go to Asha Rao or Bina Shah." */
export function describeAssignmentRule(rule: AssignmentRule, nameOf: (p: AssignmentRulePerson) => string = (p) => p.name): string {
  const names = rule.people.map(nameOf);
  const who = names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}` : names[0] ?? 'nobody';
  return `${describeRuleScope(rule)}, go to ${who}.`;
}

/** Whether a rule sits inside the manager's own lines and regions. A regional manager cannot write an any-region rule. */
export function managerCoversRule(manager: { lines: readonly string[]; regions: readonly string[] }, rule: Pick<AssignmentRule, 'line' | 'region'>): boolean {
  if (!manager.lines.includes(rule.line)) return false;
  return !manager.regions.length || (rule.region !== null && manager.regions.includes(rule.region));
}

/**
 * The rule set after a manager's change: the rules they remove are taken out and the rule they add goes in. Rules
 * outside the manager's lines and regions stay as they are, and the manager may neither remove nor add one there.
 */
export function changeAssignmentRules(
  current: readonly AssignmentRule[],
  change: { remove: readonly string[]; add: AssignmentRule | null },
  manager: { lines: readonly string[]; regions: readonly string[] },
): { rules: AssignmentRule[] } | { error: string } {
  for (const id of change.remove) {
    const rule = current.find((r) => r.id === id);
    if (!rule) return { error: 'One of the rules you removed is no longer live. Reload the page and try again' };
    if (!managerCoversRule(manager, rule)) return { error: 'You can only remove rules in your own lines and regions' };
  }
  if (!change.remove.length && !change.add) return { error: 'Remove a rule or add one' };
  const kept = current.filter((r) => !change.remove.includes(r.id));
  if (!change.add) return { rules: kept };
  const problems = assignmentRuleProblems(change.add);
  if (problems.length) return { error: problems.join('. ') };
  if (!managerCoversRule(manager, change.add)) {
    return { error: manager.regions.length ? `Choose one of your regions: ${manager.regions.join(', ')}` : 'That line is not one of yours' };
  }
  const same = kept.find((r) => r.line === change.add!.line && r.region === change.add!.region && r.claimType === change.add!.claimType && r.lane === change.add!.lane);
  if (same) return { error: 'A rule for these claims already exists. Remove it in the same change to replace it' };
  if (kept.length >= MAX_RULES) return { error: `Keep to ${MAX_RULES} rules or fewer` };
  return { rules: [...kept, change.add] };
}

export type AutoAssignResult = {
  picked: AutoCandidate | null;
  /** The rule that covered the claim, if any. */
  rule: AssignmentRule | null;
  /** rule: someone the rule names took it. fallback: a rule covered it but nobody it names could, so the whole team was considered. team: no rule covered it. */
  via: 'rule' | 'fallback' | 'team';
  /** How many of the rule's people could take the claim. */
  inGroup: number;
};

/**
 * Automatic assignment with the manager's rules: the people named by the narrowest rule that covers the claim are
 * considered first, under every check pickAutoAssignee makes. When no rule covers the claim, or nobody it names can
 * take it, the whole team is considered as before.
 */
export function autoAssign(people: readonly AutoCandidate[], claim: AssignClaim & { claimType: string }, lane: string, rules: readonly AssignmentRule[]): AutoAssignResult {
  const rule = matchAssignmentRule(rules, { line: claim.line, region: claim.region, claimType: claim.claimType, lane });
  if (!rule) return { picked: pickAutoAssignee(people, claim, lane), rule: null, via: 'team', inGroup: 0 };
  const named = new Set(rule.people.map((p) => p.id));
  const group = people.filter((p) => named.has(p.id));
  const fromGroup = pickAutoAssignee(group, claim, lane);
  const inGroup = group.filter((p) => (p.roles.includes('claims_processor') || p.roles.includes('senior_processor')) && !assignBlock(p, claim)).length;
  if (fromGroup) return { picked: fromGroup, rule, via: 'rule', inGroup };
  return { picked: pickAutoAssignee(people, claim, lane), rule, via: 'fallback', inGroup };
}
