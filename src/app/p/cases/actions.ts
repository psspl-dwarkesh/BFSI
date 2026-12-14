'use server';

// Partner Hub P10 mutation (investigator): add a finding to an open casefile, optionally ticking the checklist task
// it completes. The domain loads the case through
// loadCase(), which rejects any case not assigned to the signed-in field partner. The field agency reports findings
// only: the SIU records the outcome on /ops/fraud and a claims manager approves it (§5, §6.10).

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { DomainError, type Ctx } from '@/server/db';
import { addFinding } from '@/server/domain/claims/fraud-cases';

const optionalRupees = z.preprocess((v) => (v === '' || v == null ? undefined : Number(v)), z.number().positive().optional());

async function caseIdFor(ctx: Ctx, caseNo: string): Promise<string> {
  const row = await ctx.db.maybe<{ id: string }>('select id from insure.investigations where case_no = $1', [caseNo]);
  if (!row) throw new DomainError('not_found', 'That casefile could not be found.');
  return row.id;
}

export async function addFindingAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('partner', 'investigator');
  const parsed = z.object({
    caseNo: z.string().trim().min(1),
    text: z.string().trim().min(10, 'Describe the finding (at least 10 characters).').max(4000),
    costRupees: optionalRupees,
    // The checklist task this finding completes, if any. addFinding ticks only a task on this case with that id.
    taskId: z.string().trim().max(64).optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the finding.';
  const { caseNo, text, costRupees, taskId } = parsed.data;
  const result = await command('partner.case.finding', async (ctx) =>
    addFinding(ctx, await caseIdFor(ctx, caseNo), { text, taskId: taskId || null, costPaise: costRupees != null ? Math.round((costRupees as number) * 100) : undefined }));
  if (!result.ok) return result.error;
  revalidatePath('/p/cases');
  return null;
}
