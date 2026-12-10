// Pause switches for automatic decisions (§6.6, §10). Each decision point has one name, used both by the screens that
// pause it and by the domain code that checks it. A paused point sends every case to a person; nothing is rejected.
// The screens list every point below, including one that has never been switched and so has no row yet. A claims
// manager pulls the switch from the manager dashboard (O12); the security admin can also do it from the console.
import type { Db } from '../db.ts';
import type { Actor, Role } from '../core/types.ts';

/** Who may pause or resume a decision point (checked in setKillSwitch). */
export const KILL_SWITCH_ROLES: Role[] = ['claims_manager', 'security_admin', 'model_owner', 'threshold_owner'];

export function canSetKillSwitch(actor: Actor): boolean {
  return actor.kind === 'user' && actor.roles.some((r) => KILL_SWITCH_ROLES.includes(r));
}

export const DECISION_POINTS = {
  claim_stp: {
    label: 'Claim approval by rules',
    effect: 'Straight-through claims, cash settlements, pre-authorisations and repair authorisations all go to a person.',
  },
  preauth_auto: {
    label: 'Pre-authorisation approval by rules',
    effect: 'Every hospital request goes to a medical officer.',
  },
  motor_auth: {
    label: 'Repair authorisation by rules',
    effect: 'Every garage estimate goes to a motor assessor.',
  },
  renewal_auto_debit: {
    label: 'Renewal auto-debit',
    effect: 'No mandate is charged. Customers pay through their renewal link.',
  },
} as const;

export type DecisionPoint = keyof typeof DECISION_POINTS;

export function isDecisionPoint(value: string): value is DecisionPoint {
  return Object.hasOwn(DECISION_POINTS, value);
}

/** True when any of the points is paused for all business, or for one of the given scopes (a product code or region). */
export async function isPaused(db: Pick<Db, 'maybe'>, points: DecisionPoint[], scopes: Array<string | null | undefined> = []): Promise<boolean> {
  const row = await db.maybe<{ active: boolean | null }>(
    'select bool_or(active) as active from insure.kill_switches where decision_point = any($1::text[]) and scope = any($2::text[])',
    [points, ['all', ...scopes.filter((s): s is string => Boolean(s))]],
  );
  return Boolean(row?.active);
}

export type KillSwitchRow = { decisionPoint: string; scope: string; active: boolean; reason: string | null; changedAt: string | null };
export type KillSwitchView = KillSwitchRow & { label: string; effect: string | null; whenPaused: string | null };

/** Every point with its current state, for a screen that shows or pulls the switches. */
export async function listKillSwitches(db: Pick<Db, 'query'>): Promise<KillSwitchView[]> {
  const rows = await db.query<KillSwitchRow>(
    `select decision_point as "decisionPoint", scope, active, reason, changed_at::text as "changedAt"
       from insure.kill_switches order by decision_point, scope`);
  return withKnownPoints(rows);
}

/** Every known point at scope "all" (running unless a row says otherwise), plus any other recorded rows. */
export function withKnownPoints(rows: KillSwitchRow[]): KillSwitchView[] {
  const known = (Object.keys(DECISION_POINTS) as DecisionPoint[]).map((point): KillSwitchRow =>
    rows.find((r) => r.decisionPoint === point && r.scope === 'all') ?? { decisionPoint: point, scope: 'all', active: false, reason: null, changedAt: null });
  const others = rows.filter((r) => !(isDecisionPoint(r.decisionPoint) && r.scope === 'all'));
  return [...known, ...others].map((r) => ({
    ...r,
    label: isDecisionPoint(r.decisionPoint) ? DECISION_POINTS[r.decisionPoint].label : r.decisionPoint.replace(/_/g, ' '),
    effect: isDecisionPoint(r.decisionPoint) ? DECISION_POINTS[r.decisionPoint].effect : null,
    whenPaused: isDecisionPoint(r.decisionPoint) ? `When paused, ${DECISION_POINTS[r.decisionPoint].effect.charAt(0).toLowerCase()}${DECISION_POINTS[r.decisionPoint].effect.slice(1)}` : null,
  }));
}
