'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { addPerson } from '@/server/domain/people';
import { reassignClaim } from '@/server/domain/claims/decisions';
import { loadClaimByNo } from '@/server/domain/claims/common';
import { parseNewPerson, type AddPersonState } from '@/app/admin/users/person-form';

/** O "Add a team member": a claims manager adds someone to the claims team below them. The administrator approves the role. */
export async function addTeamMember(_previous: AddPersonState, form: FormData): Promise<AddPersonState> {
  await requirePageRole('ops', 'claims_manager');
  const parsed = parseNewPerson(form);
  if ('error' in parsed) return { ok: false, error: parsed.error };
  const result = await command('people.add_team_member', (ctx) => addPerson(ctx, parsed.input));
  if (!result.ok) return { ok: false, error: result.error };
  revalidatePath('/ops/team');
  return { ok: true, name: parsed.input.displayName, roleLabel: result.data.roleLabel, kind: result.data.kind, at: Date.now() };
}

/** On an error the entries come back, so the form shows them again instead of clearing. */
export type AssignState = { error?: string; done?: string; userId?: string; reason?: string } | null;

/** O "Claims waiting for a person": the manager gives a claim to someone on the team, with a reason. */
export async function assignClaimAction(_previous: AssignState, form: FormData): Promise<AssignState> {
  await requirePageRole('ops', 'claims_manager');
  const parsed = z.object({
    claimNo: z.string().trim().min(1),
    userId: z.uuid('Choose who takes the claim.'),
    reason: z.string().trim().min(5, 'Say why, in a few words.').max(500),
  }).safeParse(Object.fromEntries(form));
  const entered = { userId: String(form.get('userId') ?? ''), reason: String(form.get('reason') ?? '') };
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Check the assignment.', ...entered };
  const { claimNo, userId, reason } = parsed.data;
  const result = await command('ops.claim.assign', async (ctx) => reassignClaim(ctx, (await loadClaimByNo(ctx, claimNo)).id, userId, reason));
  if (!result.ok) return { error: result.error, ...entered };
  revalidatePath('/ops/team');
  revalidatePath(`/ops/claims/${claimNo}`);
  return { done: `${claimNo} assigned.` };
}
