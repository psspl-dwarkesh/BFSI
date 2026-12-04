// Request-scoped identity for server components and actions. The Supabase session cookie names the auth user;
// the actor (roles, attributes, conflicts, break-glass) is loaded from insure.users on each request.
import 'server-only';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { createHash } from 'node:crypto';
import { createSessionClient } from '@/lib/supabase/server';
import { loadActor } from './actors.ts';
import { derivedPassword } from './auth/derive.ts';
import { readDb } from './db.ts';
import type { UserActor } from './core/types.ts';

export type SessionState = { status: 'ready'; actor: UserActor } | { status: 'signed-out' } | { status: 'unavailable' };

// React's cache() only memoises inside a render. A server action runs outside one, so an action that checks the
// page role and then runs a command would resolve the session twice. Actions therefore share one resolution
// per request (keyed on the request's headers object, then on its cookies so a sign-in or sign-out
// mid-action is seen). The render that follows an action still resolves afresh, as before.
const actionMemo = new WeakMap<object, Map<string, Promise<SessionState>>>();
const renderProbe = cache(() => ({}));

export const getSessionState = cache(async (): Promise<SessionState> => {
  const jar = await cookies();
  const all = jar.getAll();
  if (renderProbe() === renderProbe()) return resolveSession(all); // inside a render: cache() above dedupes
  const h = await headers();
  const key = all.map((c) => `${c.name}=${c.value}`).join(';');
  let memo = actionMemo.get(h);
  if (!memo) { memo = new Map(); actionMemo.set(h, memo); }
  let state = memo.get(key);
  if (!state) { state = resolveSession(all); memo.set(key, state); }
  return state;
});

async function resolveSession(all: Array<{ name: string; value: string }>): Promise<SessionState> {
  const client = await createSessionClient();
  if (!client) return { status: 'unavailable' };
  try {
    // The auth server stays the authority on who is signed in. The user id in the session cookie is only a hint
    // that lets the actor row load in parallel; it is used only when the auth server confirms the same id.
    const hint = sessionUserHint(all);
    const early = hint ? loadActor(hint) : null;
    early?.catch(() => undefined);
    const { data, error } = await client.auth.getUser();
    if (error && error.name !== 'AuthSessionMissingError' && (!error.status || error.status >= 500 || error.status === 429)) return { status: 'unavailable' };
    if (error || !data.user) return { status: 'signed-out' };
    const actor = early && hint === data.user.id ? await early : await loadActor(data.user.id);
    return actor ? { status: 'ready', actor } : { status: 'signed-out' };
  } catch {
    return { status: 'unavailable' };
  }
}

/** Unverified `sub` of the access token in the Supabase session cookie (possibly chunked, possibly base64-). */
function sessionUserHint(all: Array<{ name: string; value: string }>): string | null {
  try {
    const parts = all
      .map((c) => ({ c, m: /^sb-.+-auth-token(?:\.(\d+))?$/.exec(c.name) }))
      .filter((x): x is { c: { name: string; value: string }; m: RegExpExecArray } => Boolean(x.m))
      .sort((a, b) => Number(a.m[1] ?? -1) - Number(b.m[1] ?? -1));
    if (!parts.length) return null;
    let raw = parts.map((x) => x.c.value).join('');
    if (raw.startsWith('base64-')) raw = Buffer.from(raw.slice(7), 'base64url').toString('utf8');
    const token = (JSON.parse(raw) as { access_token?: unknown }).access_token;
    if (typeof token !== 'string') return null;
    const payload = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8')) as { sub?: unknown };
    return typeof payload.sub === 'string' && /^[0-9a-f-]{36}$/i.test(payload.sub) ? payload.sub : null;
  } catch {
    return null;
  }
}

export async function getActor(): Promise<UserActor | null> {
  const s = await getSessionState();
  return s.status === 'ready' ? s.actor : null;
}

/** Signs the browser in as an insure user (after OTP verification or a demo persona switch). */
export async function signInUser(userId: string, method: 'otp' | 'password' | 'persona_switch'): Promise<void> {
  const user = await readDb().one<{ email: string }>('select email from insure.users where id = $1 and active', [userId]);
  const client = await createSessionClient(true);
  if (!client) throw new Error('Sign-in service is not configured');
  await client.auth.signOut().catch(() => undefined);
  const { error } = await client.auth.signInWithPassword({ email: user.email, password: derivedPassword(userId) });
  if (error) throw new Error(`Sign-in failed: ${error.message}`);
  const h = await headers();
  const ua = h.get('user-agent') ?? 'unknown';
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '';
  await readDb().query('insert into insure.login_events(user_id, device, ip_hash, method, at) values ($1,$2,$3,$4,insure.now())',
    [userId, describeDevice(ua), ip ? createHash('sha256').update(ip).digest('hex').slice(0, 16) : null, method]);
}

export async function signOutUser(): Promise<void> {
  const client = await createSessionClient(true);
  await client?.auth.signOut().catch(() => undefined);
}

function describeDevice(ua: string): string {
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Device';
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  return `${browser} on ${os}`;
}
