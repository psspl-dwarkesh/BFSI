'use server';
// C1 and the partner/ops/admin front doors: one-time code to the mobile on file, then a server-side sign-in.
// The demo shows the code on screen (no SMS gateway); the persona switcher is demo-only and audited.

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { command, type ActionResult } from '../command.ts';
import { systemActor, type UserActor } from '../core/types.ts';
import { audit, readDb } from '../db.ts';
import { checkOtp, issueOtp } from '../domain/otp.ts';
import { signInUser, signOutUser, getActor } from '../session.ts';
import { maskMobile } from '../policy.ts';

const AUTH = systemActor('system:auth', 'Sign-in service');
const portalKey = z.enum(['c', 'p', 'ops', 'admin']);
export type PortalKey = z.infer<typeof portalKey>;
const KIND_FOR_PORTAL: Record<PortalKey, UserActor['userKind']> = { c: 'customer', p: 'partner', ops: 'staff', admin: 'admin' };
const HOME: Record<UserActor['userKind'], string> = { customer: '/c', partner: '/p', staff: '/ops', admin: '/admin' };

export type CodeState = { challengeId: string; demoCode: string; sentTo: string; portal: PortalKey } | null;

const requestSchema = z.object({
  portal: portalKey,
  identifier: z.string().trim().min(3, 'Enter your mobile number or work email').max(120),
});

export async function requestLoginCode(_prev: ActionResult<CodeState> | null, form: FormData): Promise<ActionResult<CodeState>> {
  const parsed = requestSchema.safeParse({ portal: form.get('portal'), identifier: form.get('identifier') });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the details', code: 'invalid' };
  const { portal, identifier } = parsed.data;
  const isEmail = identifier.includes('@');
  const digits = identifier.replace(/\D/g, '').slice(-10);
  if (!isEmail && digits.length !== 10) return { ok: false, error: 'Enter a 10-digit mobile number', code: 'invalid' };

  return command('auth.request_code', async (ctx) => {
    const identifierFilter = isEmail ? 'lower(email) = lower($1)' : "right(regexp_replace(mobile, '\\D', '', 'g'), 10) = $1";
    const accounts = await ctx.db.query<{ id: string; mobile: string | null }>(
      `with portal_accounts as (
         select u.id, u.email, coalesce(nullif(u.mobile, ''), p.mobile) as mobile
           from insure.users u
           left join insure.parties p on u.kind = 'customer' and p.id = u.party_id
          where u.active and u.kind = $2
       )
       select id, mobile from portal_accounts where ${identifierFilter} limit 2`,
      [isEmail ? identifier : digits, KIND_FOR_PORTAL[portal]]);
    const account = accounts.length === 1 ? accounts[0] : null;
    const mobile = account?.mobile ?? (isEmail ? null : digits);
    if (!mobile) {
      // Same answer whether or not the email exists: no account enumeration.
      return { challengeId: '', demoCode: '', sentTo: 'the mobile number on file, if this account exists', portal };
    }
    const otp = await issueOtp(ctx, { mobile, purpose: 'login', context: { userId: account?.id ?? null, portal } });
    return { challengeId: otp.challengeId, demoCode: otp.demoCode, sentTo: maskMobile(mobile), portal };
  }, { actor: AUTH });
}

const verifySchema = z.object({ challengeId: z.string().uuid('Request a new code'), code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code') });

export async function verifyLoginCode(_prev: ActionResult<null> | null, form: FormData): Promise<ActionResult<null>> {
  const parsed = verifySchema.safeParse({ challengeId: form.get('challengeId'), code: form.get('code') });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the code', code: 'invalid' };
  const result = await command('auth.verify_code', async (ctx) => checkOtp(ctx, parsed.data.challengeId, parsed.data.code, 'login'), { actor: AUTH });
  if (!result.ok) return { ok: false, error: result.error, code: result.code };
  if (!result.data.ok) return { ok: false, error: result.data.message, code: 'otp' };
  const userId = typeof result.data.context.userId === 'string' ? result.data.context.userId : null;
  if (!userId) return { ok: false, error: 'We could not find an account for this number on this front door. Check you chose the right portal.', code: 'not_found' };
  const kind = await readDb().one<{ kind: UserActor['userKind'] }>('select kind from insure.users where id = $1', [userId]);
  try {
    await signInUser(userId, 'otp');
  } catch (error) {
    console.error('Sign-in failed after OTP', error);
    return { ok: false, error: 'Sign-in is unavailable right now. Try again in a minute.', code: 'unavailable' };
  }
  const next = String(form.get('next') ?? '');
  // Only same-portal relative paths: never an open redirect.
  redirect(/^\/[\w\-/]*$/.test(next) && next.startsWith(`${HOME[kind.kind]}/`) ? next : HOME[kind.kind]);
}

const passwordSchema = z.object({
  identifier: z.string().trim().min(3, 'Enter your email or mobile number').max(120),
  password: z.string().min(1, 'Enter your password').max(200),
});

/** ID and password sign-in. The ID is a work email or a 10-digit mobile; the portal comes from the account itself. */
export async function signInWithPassword(_prev: ActionResult<null> | null, form: FormData): Promise<ActionResult<null>> {
  const parsed = passwordSchema.safeParse({ identifier: form.get('identifier'), password: form.get('password') });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the details', code: 'invalid' };
  const { identifier, password } = parsed.data;
  const isEmail = identifier.includes('@');
  const digits = identifier.replace(/\D/g, '').slice(-10);
  if (!isEmail && digits.length !== 10) return { ok: false, error: 'Enter your work email or a 10-digit mobile number', code: 'invalid' };

  const matches = await readDb().query<{ id: string; kind: UserActor['userKind']; persona: string | null }>(
    `select u.id, u.kind, u.persona
       from insure.users u
       join insure.user_passwords pw on pw.user_id = u.id
       left join insure.parties p on u.kind = 'customer' and p.id = u.party_id
      where u.active
        and ${isEmail ? 'lower(u.email) = lower($1)' : "right(regexp_replace(coalesce(nullif(u.mobile, ''), p.mobile, ''), '\\D', '', 'g'), 10) = $1"}
        and pw.hash = extensions.crypt($2, pw.hash)
      limit 2`,
    [isEmail ? identifier : digits, password]);
  // One answer for an unknown ID and a wrong password: no account enumeration.
  if (matches.length !== 1) {
    await command('auth.password_failed', async (ctx) => { audit(ctx, 'auth.password_failed', 'user', null, { via: isEmail ? 'email' : 'mobile' }); }, { actor: AUTH });
    return { ok: false, error: 'That ID and password do not match an account.', code: 'not_found' };
  }
  const user = matches[0];
  try {
    await signInUser(user.id, 'password');
  } catch (error) {
    console.error('Password sign-in failed', error);
    return { ok: false, error: 'Sign-in is unavailable right now. Try again in a minute.', code: 'unavailable' };
  }
  await command('auth.password_sign_in', async (ctx) => { audit(ctx, 'auth.signed_in', 'user', user.persona ?? user.id, { method: 'password' }); }, { actor: AUTH });
  const next = String(form.get('next') ?? '');
  // Only a relative path inside this user's own portal, never an open redirect.
  redirect(/^\/[\w\-/]*$/.test(next) && next.startsWith(`${HOME[user.kind]}/`) ? next : HOME[user.kind]);
}

async function demoEnabled(): Promise<boolean> {
  if (process.env.DEMO_MODE === 'false') return false;
  const row = await readDb().maybe<{ value: unknown }>("select value from insure.settings where key = 'demo_mode'");
  return row?.value === true;
}

/** Demo persona switcher (§8 demo essentials): disabled when demo mode is off; every switch is audited. */
export async function switchPersona(form: FormData): Promise<void> {
  const userId = String(form.get('userId') ?? '');
  const portal = portalKey.safeParse(form.get('portal'));
  const signIn = `/sign-in?${portal.success ? `portal=${portal.data}&` : ''}`;
  if (!(await demoEnabled())) redirect(`${signIn}error=demo-off`);
  const user = await readDb().maybe<{ id: string; kind: UserActor['userKind']; persona: string | null }>(
    'select id, kind, persona from insure.users where id = $1 and active and persona is not null', [userId]);
  if (!user) redirect(`${signIn}error=persona`);
  const previous = await getActor();
  try {
    await signInUser(user.id, 'persona_switch');
  } catch (error) {
    console.error('Persona switch failed', error);
    redirect(`${signIn}error=unavailable`);
  }
  await command('auth.persona_switch', async (ctx) => { audit(ctx, 'auth.persona_switched', 'user', user.persona, { from: previous?.persona ?? null, to: user.persona }); }, { actor: AUTH });
  const next = String(form.get('next') ?? '');
  // Same rule as code sign-in: only a relative path inside this user's own portal, never an open redirect.
  redirect(/^\/[\w\-/]*$/.test(next) && next.startsWith(`${HOME[user.kind]}/`) ? next : HOME[user.kind]);
}

export async function signOut(): Promise<void> {
  const actor = await getActor();
  await signOutUser();
  if (actor) await command('auth.sign_out', async (ctx) => { audit(ctx, 'auth.signed_out', 'user', actor.persona ?? actor.id, {}); }, { actor: AUTH });
  redirect('/');
}
