import 'server-only';
import { type SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

const membership = z.object({
  slug: z.string().regex(/^[a-z0-9][a-z0-9-]{0,62}$/),
  name: z.string(),
  roles: z.enum(['intake', 'analyst', 'approver', 'auditor', 'admin']).array(),
});

export type Membership = z.infer<typeof membership>;

export async function listWorkspaces(db: SupabaseClient) {
  const { data, error } = await db.rpc('casefile_list_workspaces');
  if (error) return null;
  const parsed = membership.array().safeParse(data);
  return parsed.success ? parsed.data : null;
}

export function canReadCases(member: Membership) {
  return member.roles.some((role) => role === 'intake' || role === 'analyst' || role === 'approver');
}

export const roleLabels: Record<Membership['roles'][number], string> = {
  intake: 'Intake officer', analyst: 'Credit analyst', approver: 'Approver', auditor: 'Auditor', admin: 'Administrator',
};
