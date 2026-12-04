'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { ROLE_LABELS, type Role } from '@/server/core/types';
import { updateUserAttributes, requestRole, revokeRole } from '@/server/domain/admin';

const ROLE_VALUES = Object.keys(ROLE_LABELS) as [Role, ...Role[]];

const attrFields = z.object({
  userId: z.uuid(),
  title: z.string().trim().max(120).optional(),
  authorityLimitRupees: z.string().trim().optional(),
  active: z.enum(['true', 'false']).optional(),
});

export async function updateUserAttributesAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('admin', 'user_admin', 'security_admin');
  const parsed = attrFields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the user details.';
  const { userId, title, authorityLimitRupees, active } = parsed.data;

  let authorityLimitPaise: number | undefined;
  if (authorityLimitRupees && authorityLimitRupees.length) {
    const rupees = Number(authorityLimitRupees);
    if (!Number.isFinite(rupees) || rupees < 0) return 'Enter a valid authority limit in rupees.';
    authorityLimitPaise = Math.round(rupees * 100);
  }

  const result = await command('admin.update_user_attributes', (ctx) =>
    updateUserAttributes(ctx, userId, {
      title: title && title.length ? title : undefined,
      authorityLimitPaise,
      active: active === undefined ? undefined : active === 'true',
    }),
  );
  if (!result.ok) return result.error;
  revalidatePath('/admin/users');
  return null;
}

const roleReqFields = z.object({
  userId: z.uuid(),
  role: z.enum(ROLE_VALUES),
  reason: z.string().trim().min(5, 'Record why this access is needed (at least 5 characters).'),
  expiresAt: z.iso.date().optional().or(z.literal('')),
});

export async function requestUserRole(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('admin', 'user_admin', 'security_admin');
  const parsed = roleReqFields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the role request.';
  const { userId, role, reason, expiresAt } = parsed.data;
  const result = await command('admin.request_role', (ctx) => requestRole(ctx, userId, role, { reason, expiresAt: expiresAt || null }));
  if (!result.ok) return result.error;
  revalidatePath('/admin/users');
  return null;
}

const revokeFields = z.object({
  userId: z.uuid(),
  role: z.enum(ROLE_VALUES),
  reason: z.string().trim().min(5, 'Record why this role is being revoked (at least 5 characters).'),
});

export async function revokeUserRole(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('admin', 'user_admin', 'security_admin');
  const parsed = revokeFields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the revoke request.';
  const { userId, role, reason } = parsed.data;
  const result = await command('admin.revoke_role', (ctx) => revokeRole(ctx, userId, role, reason));
  if (!result.ok) return result.error;
  revalidatePath('/admin/users');
  return null;
}
