import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { authCookieOptions, getSupabaseConfig } from './config';

export async function createSessionClient(writable = false) {
  const config = getSupabaseConfig();
  if (!config) return null;
  const jar = await cookies();
  return createServerClient(config.url, config.publishableKey, {
    cookieOptions: authCookieOptions,
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (updates) => {
        if (writable) {
          for (const { name, value, options } of updates) jar.set(name, value, options);
        }
      },
    },
  });
}

export const getSession = cache(async () => {
  const db = await createSessionClient();
  if (!db) return { status: 'unavailable' } as const;
  try {
    const { data, error } = await db.auth.getUser();
    if (error?.name === 'AuthSessionMissingError') return { status: 'signed-out' } as const;
    if (error && (!error.status || error.status >= 500 || error.status === 429)) return { status: 'unavailable' } as const;
    if (error || !data.user) return { status: 'signed-out' } as const;
    return { status: 'ready', db } as const;
  } catch {
    return { status: 'unavailable' } as const;
  }
});
