'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { addPerson } from '@/server/domain/people';
import { reassignClaim } from '@/server/domain/claims/decisions';
import { loadClaimByNo } from '@/server/domain/claims/common';
import { draftAssignmentRules, withdrawAssignmentRules } from '@/server/domain/claims/assignment-rules';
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

/** On an error the entries come back, so the form shows them again instead of clearing. */
export type RulesState = { error?: string; done?: string; entered?: Record<string, string | string[]> } | null;

const ruleFields = z.object({
  line: z.enum(['', 'health', 'motor']),
  region: z.string().trim().max(60),
  claimType: z.string().trim().max(40),
  lane: z.enum(['', 'fast', 'standard', 'complex', 'suspicious']),
  reason: z.string().trim().min(10, 'Say what changes and why, in a sentence.').max(1000),
});

/** "Assignment rules": the claims manager drafts a change for the administrator to test and approve. */
export async function draftAssignmentRulesAction(_previous: RulesState, form: FormData): Promise<RulesState> {
  await requirePageRole('ops', 'claims_manager');
  const remove = form.getAll('remove').map(String).filter(Boolean);
  const people = form.getAll('people').map(String).filter(Boolean);
  const entered = {
    line: String(form.get('line') ?? ''), region: String(form.get('region') ?? ''), claimType: String(form.get('claimType') ?? ''),
    lane: String(form.get('lane') ?? ''), reason: String(form.get('reason') ?? ''), remove, people,
  };
  const parsed = ruleFields.safeParse(entered);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Check the rule.', entered };
  if (!people.every((id) => z.uuid().safeParse(id).success) || !remove.every((id) => /^[\w-]{1,40}$/.test(id))) return { error: 'Reload the page and try again.', entered };
  const { line, region, claimType, lane, reason } = parsed.data;
  if (!line && people.length) return { error: 'Choose the line the new rule is for.', entered };
  if (line && !people.length) return { error: 'Choose at least one person for the new rule.', entered };
  const add = line ? { line, region: region || null, claimType: claimType || null, lane: lane || null, people } : null;
  const result = await command('ops.assignment_rules.draft', (ctx) => draftAssignmentRules(ctx, { remove, add, reason }));
  if (!result.ok) return { error: result.error, entered };
  revalidatePath('/ops/team');
  return { done: `Version ${result.data.version} is with the administrator to test and approve.` };
}

/** The manager takes back their own draft before it is approved. */
export async function withdrawAssignmentRulesAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('ops', 'claims_manager');
  const parsed = z.object({ id: z.uuid() }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return 'Reload the page and try again.';
  const result = await command('ops.assignment_rules.withdraw', (ctx) => withdrawAssignmentRules(ctx, parsed.data.id));
  if (!result.ok) return result.error;
  revalidatePath('/ops/team');
  return null;
}
