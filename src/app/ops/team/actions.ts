'use server';

import { revalidatePath } from 'next/cache';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { addPerson } from '@/server/domain/people';
import { parseNewPerson, type AddPersonState } from '@/app/admin/users/person-form';

/** O "Add a team member": a claims manager adds someone to the claims team below them. A security administrator approves the role. */
export async function addTeamMember(_previous: AddPersonState, form: FormData): Promise<AddPersonState> {
  await requirePageRole('ops', 'claims_manager');
  const parsed = parseNewPerson(form);
  if ('error' in parsed) return { ok: false, error: parsed.error };
  const result = await command('people.add_team_member', (ctx) => addPerson(ctx, parsed.input));
  if (!result.ok) return { ok: false, error: result.error };
  revalidatePath('/ops/team');
  return { ok: true, name: parsed.input.displayName, roleLabel: result.data.roleLabel, kind: result.data.kind, at: Date.now() };
}
