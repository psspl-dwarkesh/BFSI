'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createSessionClient } from '@/lib/supabase/server';

const demoRole = z.enum(['intake', 'analyst', 'approver', 'auditor']);

export async function enterDemo(_previous: string, form: FormData) {
  const role = demoRole.safeParse(form.get('role'));
  if (!role.success) return 'Choose a demo role.';
  try {
    const accounts = JSON.parse(process.env.CASEFILE_DEMO_CREDENTIALS ?? '{}');
    const credential = z.object({ email: z.email().endsWith('@casefile.example.test'), password: z.string().min(12) }).safeParse(accounts[role.data]);
    const db = await createSessionClient(true);
    if (!credential.success || !db) return 'Demo access is temporarily unavailable.';
    const { error } = await db.auth.signInWithPassword(credential.data);
    if (error) return 'Demo sign-in is temporarily unavailable. Please try again shortly.';
    const { data, error: membershipError } = await db.rpc('casefile_list_workspaces');
    if (membershipError || !Array.isArray(data) || !data.some((workspace) => workspace.slug === 'sample')) {
      await db.auth.signOut({ scope: 'local' });
      return 'The demo workspace is temporarily unavailable.';
    }
  } catch {
    return 'Demo access is temporarily unavailable. Please try again shortly.';
  }
  redirect('/app/sample/home');
}
