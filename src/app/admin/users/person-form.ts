// Reads the "Add a user" form for both front doors that offer it (console Users & roles, ops Team & access).
// Only shape is checked here; the role ladder, scope, authority caps and duplicates are checked by the domain
// (domain/people.ts addPerson), so the rules hold however the request arrives.
import 'server-only';
import { z } from 'zod';
import { ROLE_LABELS, type Line, type Role } from '@/server/core/types';
import type { NewPersonInput } from '@/server/domain/people';

const ROLE_VALUES = Object.keys(ROLE_LABELS) as [Role, ...Role[]];

export type AddPersonState = { ok: true; name: string; roleLabel: string; kind: 'staff' | 'admin'; at: number } | { ok: false; error: string } | null;

const fields = z.object({
  displayName: z.string().trim().min(2, 'Enter the person\'s full name.').max(120, 'Keep the name under 120 characters.'),
  email: z.string().trim().min(3, 'Enter a work email.').max(254),
  mobile: z.string().trim().min(10, 'Enter a 10-digit mobile number.').max(20),
  title: z.string().trim().max(120).optional(),
  role: z.enum(ROLE_VALUES, { error: 'Choose a role.' }),
  regions: z.string().trim().max(200).optional(),
  authorityLimitRupees: z.string().trim().max(20).optional(),
  reason: z.string().trim().min(5, 'Record why this person needs access (at least 5 characters).').max(500),
  expiresAt: z.iso.date().optional().or(z.literal('')),
});

export function parseNewPerson(form: FormData): { input: NewPersonInput } | { error: string } {
  const parsed = fields.safeParse({
    displayName: form.get('displayName') ?? undefined, email: form.get('email') ?? undefined, mobile: form.get('mobile') ?? undefined,
    title: form.get('title') ?? undefined, role: form.get('role') ?? undefined, regions: form.get('regions') ?? undefined,
    authorityLimitRupees: form.get('authorityLimitRupees') ?? undefined, reason: form.get('reason') ?? undefined, expiresAt: form.get('expiresAt') ?? undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Check the details.' };
  const d = parsed.data;
  const lines = form.getAll('lines').map(String).filter((l): l is Line => l === 'health' || l === 'motor');
  if (!lines.length) return { error: 'Choose at least one line of business.' };
  let authorityLimitPaise = 0;
  if (d.authorityLimitRupees) {
    const rupees = Number(d.authorityLimitRupees.replace(/[,\s₹]/g, ''));
    if (!Number.isFinite(rupees) || rupees < 0) return { error: 'Enter the approval authority as an amount in rupees.' };
    authorityLimitPaise = Math.round(rupees * 100);
  }
  return {
    input: {
      displayName: d.displayName, email: d.email, mobile: d.mobile, title: d.title || null, role: d.role, lines,
      regions: (d.regions ?? '').split(',').map((r) => r.trim()).filter(Boolean), authorityLimitPaise,
      reason: d.reason, expiresAt: d.expiresAt || null,
    },
  };
}
