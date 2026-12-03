'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createSessionClient } from '@/lib/supabase/server';

const credentials = z.object({ email: z.email().max(254), password: z.string().min(1).max(1024) });

export async function signIn(_previous: string, form: FormData) {
  const input = credentials.safeParse({ email: form.get('email'), password: form.get('password') });
  if (!input.success) return 'Enter a valid email address and your password.';
  const db = await createSessionClient(true);
  if (!db) return 'Sign-in is unavailable. Ask your workspace administrator to check the connection.';
  try {
    const { error } = await db.auth.signInWithPassword(input.data);
    if (error?.status === 429) return 'Too many sign-in attempts. Wait a moment and try again.';
    if (error && (!error.status || error.status >= 500)) return 'Sign-in is temporarily unavailable. Try again shortly.';
    if (error) return 'The email or password did not match. Try again or contact your workspace administrator.';
  } catch {
    return 'Sign-in is temporarily unavailable. Try again shortly.';
  }
  const destination = form.get('next');
  redirect(typeof destination === 'string'
    && /^\/app(?:\/[a-z0-9][a-z0-9-]{0,62}(?:\/(?:home|reports|audit|cases(?:\/(?:new|LC-[1-9][0-9]{0,18}))?))?)?$/.test(destination)
    ? destination : '/app');
}

export async function signOut() {
  const db = await createSessionClient(true);
  if (db) await db.auth.signOut({ scope: 'local' });
  redirect('/sign-in');
}
