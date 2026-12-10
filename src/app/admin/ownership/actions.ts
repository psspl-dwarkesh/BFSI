'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import type { Role } from '@/server/core/types';
import { proposeOwnerChange } from '@/server/domain/owner-change';

// A new business owner is a new drafted version, so only the people who may draft that kind can propose it. The
// approval is a different person's, through the normal lifecycle on the same page.
const AUTHORS: Record<'rule_set' | 'threshold' | 'template', Role[]> = {
  rule_set: ['rules_configurator'],
  threshold: ['threshold_owner'],
  template: ['template_admin'],
};
const PATH = { rule_set: '/admin/rules', threshold: '/admin/thresholds', template: '/admin/templates' } as const;

const fields = z.object({
  kind: z.enum(['rule_set', 'threshold', 'template']),
  key: z.string().trim().min(1).max(200),
  businessOwnerId: z.uuid('Choose the business owner.'),
  reason: z.string().trim().min(10, 'Say why the owner changes (at least 10 characters).').max(500),
});

export async function proposeOwnerAction(_previous: string | null, form: FormData): Promise<string | null> {
  const parsed = fields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the change.';
  const { kind, key, businessOwnerId, reason } = parsed.data;
  await requirePageRole('admin', ...AUTHORS[kind]);
  const result = await command('admin.config.owner_change', (ctx) => proposeOwnerChange(ctx, { kind, key, businessOwnerId, reason }));
  if (!result.ok) return result.error;
  revalidatePath(PATH[kind]);
  return null;
}
