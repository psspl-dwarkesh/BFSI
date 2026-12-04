'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { decideAccessReview, decideRole } from '@/server/domain/admin';

const reviewFields = z.object({
  id: z.uuid(),
  decision: z.enum(['confirm', 'revoke']),
  note: z.string().trim().max(500).optional(),
});

export async function decideAccessReviewAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('admin', 'security_admin', 'user_admin');
  const parsed = reviewFields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Choose confirm or revoke.';
  const { id, decision, note } = parsed.data;
  const result = await command('admin.decide_access_review', (ctx) => decideAccessReview(ctx, id, decision, note ?? ''));
  if (!result.ok) return result.error;
  revalidatePath('/admin/access');
  return null;
}

const roleFields = z.object({
  assignmentId: z.uuid(),
  decision: z.enum(['approve', 'reject']),
  note: z.string().trim().max(500).optional(),
});

export async function decideRoleAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('admin', 'security_admin', 'user_admin');
  const parsed = roleFields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Choose approve or reject.';
  const { assignmentId, decision, note } = parsed.data;
  const result = await command('admin.decide_role', (ctx) => decideRole(ctx, assignmentId, decision === 'approve', note ?? ''));
  if (!result.ok) return result.error;
  revalidatePath('/admin/access');
  return null;
}
