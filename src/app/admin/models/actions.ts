'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { promoteModel, endorseModel } from '@/server/domain/admin';

const promoteFields = z.object({
  modelId: z.uuid(),
  stage: z.enum(['shadow', 'challenger', 'champion', 'retired']),
  note: z.string().trim().min(5, 'Record why this model is being promoted (at least 5 characters).'),
});

export async function promoteModelAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('admin', 'model_owner');
  const parsed = promoteFields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the promotion.';
  const { modelId, stage, note } = parsed.data;
  const result = await command('admin.promote_model', (ctx) => promoteModel(ctx, modelId, stage, note));
  if (!result.ok) return result.error;
  revalidatePath('/admin/models');
  return null;
}

const endorseFields = z.object({
  modelId: z.uuid(),
  note: z.string().trim().min(5, 'Record the basis for this endorsement (at least 5 characters).'),
});

/** The compliance auditor, or a model owner who does not own the model, endorses a promotion (checked in endorseModel). */
export async function endorseModelAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('admin', 'model_owner', 'compliance_auditor');
  const parsed = endorseFields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Add a short note.';
  const { modelId, note } = parsed.data;
  const result = await command('admin.endorse_model', (ctx) => endorseModel(ctx, modelId, note));
  if (!result.ok) return result.error;
  revalidatePath('/admin/models');
  return null;
}
