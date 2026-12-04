'use server';

// Partner Hub P10 mutations (investigator): add a finding to an open casefile and record the outcome. Both domain
// functions load the case through loadCase(), which rejects any case not assigned to the signed-in field partner —
// scope and state are enforced in the domain layer. extendCase is a claims-manager action, not a partner one, so it
// is not wired here.

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { DomainError, type Ctx } from '@/server/db';
import { addFinding, recordOutcome } from '@/server/domain/claims/fraud-cases';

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
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the finding.';
  const { caseNo, text, costRupees } = parsed.data;
  const result = await command('partner.case.finding', async (ctx) =>
    addFinding(ctx, await caseIdFor(ctx, caseNo), { text, costPaise: costRupees != null ? Math.round((costRupees as number) * 100) : undefined }));
  if (!result.ok) return result.error;
  revalidatePath('/p/cases');
  return null;
}

export async function recordOutcomeAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('partner', 'investigator');
  const parsed = z.object({
    caseNo: z.string().trim().min(1),
    outcome: z.enum(['genuine', 'suspected', 'proven']),
    category: z.string().trim().max(120).optional(),
    note: z.string().trim().min(20, 'Summarise the evidence (at least 20 characters).').max(4000),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the outcome.';
  const { caseNo, outcome, category, note } = parsed.data;
  if (outcome !== 'genuine' && !(category ?? '').trim()) return 'Choose the fraud category (for FMR-1 reporting).';
  const result = await command('partner.case.outcome', async (ctx) =>
    recordOutcome(ctx, await caseIdFor(ctx, caseNo), { outcome, category: category || undefined, note }));
  if (!result.ok) return result.error;
  revalidatePath('/p/cases');
  return null;
}
