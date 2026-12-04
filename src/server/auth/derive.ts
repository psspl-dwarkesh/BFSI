// Identity plumbing shared by the app and the seed script (runs under plain Node: no Next imports).
// Identity lives in Supabase Auth; every portal signs in with a one-time code, after which the server signs the
// auth user in with a password derived from a server secret. Users never see or type that password, so it is
// not a credential anyone can phish; rotating the secret logs everyone out on next sign-in.

import { createHmac } from 'node:crypto';
import type { Db } from '../db.ts';

function secret(): string {
  const s = process.env.AUTH_DERIVATION_SECRET ?? process.env.DATABASE_URL;
  if (!s) throw new Error('AUTH_DERIVATION_SECRET (or DATABASE_URL) must be set on the server');
  return s;
}

export function derivedPassword(userId: string): string {
  return `In1!${createHmac('sha256', secret()).update(`insure-auth:${userId}`).digest('base64url').slice(0, 40)}`;
}

/** Creates or re-keys the Supabase Auth user that backs an insure.users row. Only touches accounts this app created. */
export async function ensureAuthUser(db: Db, input: { id: string; email: string }) {
  const existing = await db.maybe<{ id: string; mine: boolean }>(
    "select id, coalesce(raw_user_meta_data->>'insure_portal', 'false') = 'true' as mine from auth.users where email = $1", [input.email]);
  if (existing && !existing.mine) throw new Error(`The email ${input.email} belongs to an account this app did not create`);
  if (existing && existing.id !== input.id) throw new Error(`Auth user id mismatch for ${input.email}`);
  const password = derivedPassword(input.id);
  if (existing) {
    await db.query('update auth.users set encrypted_password = extensions.crypt($2, extensions.gen_salt(\'bf\')), updated_at = now() where id = $1', [input.id, password]);
    return;
  }
  await db.query(
    `insert into auth.users(id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, confirmation_token, recovery_token, email_change, email_change_token_new,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
     values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, extensions.crypt($3, extensions.gen_salt('bf')), now(), '', '', '', '',
        '{"provider":"email","providers":["email"]}', '{"insure_portal":true}', now(), now())`,
    [input.id, input.email, password]);
  await db.query(
    `insert into auth.identities(provider_id, user_id, identity_data, provider, created_at, updated_at)
     values ($1::text, $1::uuid, jsonb_build_object('sub', $1::text, 'email', $2::text, 'email_verified', true), 'email', now(), now())`,
    [input.id, input.email]);
}
