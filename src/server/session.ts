// Request-scoped identity for server components and actions. The Supabase session cookie names the auth user;
// the actor (roles, attributes, conflicts, break-glass) is loaded from insure.users on each request.
import 'server-only';
import { cache } from 'react';
import { headers } from 'next/headers';
import { createHash } from 'node:crypto';
import { createSessionClient } from '@/lib/supabase/server';
import { loadActor } from './actors.ts';
import { derivedPassword } from './auth/derive.ts';
import { readDb } from './db.ts';
import type { UserActor } from './core/types.ts';

export type SessionState = { status: 'ready'; actor: UserActor } | { status: 'signed-out' } | { status: 'unavailable' };

export const getSessionState = cache(async (): Promise<SessionState> => {
  const client = await createSessionClient();
  if (!client) return { status: 'unavailable' };
  try {
    const { data, error } = await client.auth.getUser();
    if (error && error.name !== 'AuthSessionMissingError' && (!error.status || error.status >= 500 || error.status === 429)) return { status: 'unavailable' };
    if (error || !data.user) return { status: 'signed-out' };
    const actor = await loadActor(data.user.id);
    return actor ? { status: 'ready', actor } : { status: 'signed-out' };
  } catch {
    return { status: 'unavailable' };
  }
});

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
