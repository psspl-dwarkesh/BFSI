'use server';

import { revalidatePath } from 'next/cache';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { addPerson } from '@/server/domain/people';
import { parseNewPerson, type AddPersonState } from './person-form';

/** A1 "Add a user": a console or operations account with its first role requested (needs a second person). */
export async function addPersonFromConsole(_previous: AddPersonState, form: FormData): Promise<AddPersonState> {
  await requirePageRole('admin', 'user_admin', 'security_admin');
  const parsed = parseNewPerson(form);
  if ('error' in parsed) return { ok: false, error: parsed.error };
  const result = await command('people.add_user', (ctx) => addPerson(ctx, parsed.input));
  if (!result.ok) return { ok: false, error: result.error };
  revalidatePath('/admin/users');
  revalidatePath('/admin/access');
  return { ok: true, name: parsed.input.displayName, roleLabel: result.data.roleLabel, kind: result.data.kind, at: Date.now() };
}
