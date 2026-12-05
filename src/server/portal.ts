// Front-door guards for server components (§5.1 four front doors, §5.3). Each portal layout calls requirePortal();
// pages that need a specific role call requirePageRole(). A person is only ever let into their own front door.
import 'server-only';
import { forbidden, redirect } from 'next/navigation';
import { headers } from 'next/headers';
import type { Portal, Role, UserActor } from './core/types.ts';
import { getSessionState } from './session.ts';
import { readDb } from './db.ts';
import { runtimeSettings } from './clock.ts';

export const PORTAL_PATH: Record<Portal, string> = { customer: '/c', partner: '/p', ops: '/ops', admin: '/admin' };
export const PORTAL_KEY: Record<Portal, 'c' | 'p' | 'ops' | 'admin'> = { customer: 'c', partner: 'p', ops: 'ops', admin: 'admin' };
const PORTAL_OF_KIND: Record<UserActor['userKind'], Portal> = { customer: 'customer', partner: 'partner', staff: 'ops', admin: 'admin' };

export function portalOf(actor: UserActor): Portal {
  return PORTAL_OF_KIND[actor.userKind];
}

async function currentPath(): Promise<string> {
  const h = await headers();
  return h.get('x-invoke-path') ?? h.get('next-url') ?? '';
}

/** Signed-in user of this front door, or a redirect to sign in (or to their own front door). */
export async function requirePortal(portal: Portal): Promise<UserActor> {
  // Warm the clock and demo flag while the session is checked: every portal page needs them next.
  runtimeSettings().catch(() => undefined);
  const state = await getSessionState();
  if (state.status === 'unavailable') redirect(`/sign-in?portal=${PORTAL_KEY[portal]}&error=unavailable`);
  if (state.status === 'signed-out') {
    const next = await currentPath();
    redirect(`/sign-in?portal=${PORTAL_KEY[portal]}${next.startsWith(PORTAL_PATH[portal]) ? `&next=${encodeURIComponent(next)}` : ''}`);
  }
  const own = portalOf(state.actor);
  if (own !== portal) redirect(PORTAL_PATH[own]);
  return state.actor;
}

/** For pages inside a portal that only some roles may open (renders the 403 page otherwise). */
export async function requirePageRole(portal: Portal, ...roles: Role[]): Promise<UserActor> {
  const actor = await requirePortal(portal);
  if (roles.length && !actor.roles.some((r) => roles.includes(r)) && !actor.roles.includes('compliance_auditor')) forbidden();
  return actor;
}

export type DemoState = { enabled: boolean; clockOffsetMs: number; personas: Array<{ id: string; name: string; persona: string; portal: Portal; roleLabel: string; loginId: string }> };

/** What the person types at sign-in: customers use their mobile, everyone else their work email. */
function loginIdOf(kind: UserActor['userKind'], email: string, mobile: string | null): string {
  if (kind === 'customer' && mobile) return mobile.replace(/^(\d{5})(\d{5})$/, '$1 $2');
  return email;
}

/** Demo strip data: whether demo controls are on, the time-travel offset and the persona list for the switcher. */
export async function demoState(): Promise<DemoState> {
  const settings = await runtimeSettings();
  const enabled = settings.demoMode && process.env.DEMO_MODE !== 'false';
  if (!enabled) return { enabled: false, clockOffsetMs: 0, personas: [] };
  return { enabled, clockOffsetMs: settings.clockOffsetMs, personas: await personaList() };
}

/**
 * One-click role cards on the sign-in page. Kept apart from the demo controls (time travel, header role switcher), so a
 * deployment can offer the cards while those stay off. On unless QUICK_SIGN_IN=false.
 */
export async function quickSignInState(): Promise<{ enabled: boolean; personas: DemoState['personas'] }> {
  if (process.env.QUICK_SIGN_IN === 'false') return { enabled: false, personas: [] };
  return { enabled: true, personas: await personaList() };
}

async function personaList(): Promise<DemoState['personas']> {
  const rows = await readDb().query<{ id: string; name: string; persona: string; kind: UserActor['userKind']; title: string | null; email: string; mobile: string | null }>(
    "select id, display_name as name, persona, kind, title, email, mobile from insure.users where persona is not null and active order by array_position(array['customer','partner','staff','admin'], kind), display_name");
  return rows.map((r) => ({ id: r.id, name: r.name, persona: r.persona, portal: PORTAL_OF_KIND[r.kind], roleLabel: r.title ?? r.kind, loginId: loginIdOf(r.kind, r.email, r.mobile) }));
}
