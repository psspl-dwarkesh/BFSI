'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import type { Role } from '@/server/core/types';
import { testConfig, approveConfig, rejectConfig, scheduleConfig, withdrawConfig } from '@/server/domain/admin';

// Shared configuration lifecycle (draft → tested → approved → scheduled → live) for the rules, thresholds and
// template studios. The same domain functions drive all three; only the kind, the page gate and the revalidated
// path differ. The author withdraws their own draft; anyone else rejects it. Four-eyes, outer bounds and one-live-config are enforced in the domain layer and surfaced as errors.

type ConfigKind = 'rule_set' | 'threshold' | 'template';

const GATE: Record<ConfigKind, Role[]> = {
  rule_set: ['rules_configurator', 'compliance_auditor', 'claims_manager'],
  threshold: ['threshold_owner', 'claims_manager'],
  template: ['template_admin', 'compliance_auditor'],
};

const PATH: Record<ConfigKind, string> = {
  rule_set: '/admin/rules',
  threshold: '/admin/thresholds',
  template: '/admin/templates',
};

const lifecycleFields = z.object({
  kind: z.enum(['rule_set', 'threshold', 'template']),
  id: z.uuid(),
  op: z.enum(['test', 'approve', 'reject', 'schedule', 'withdraw']),
  note: z.string().trim().max(500).optional(),
  effectiveFrom: z.string().trim().optional(),
});

export async function configLifecycleAction(_previous: string | null, form: FormData): Promise<string | null> {
  const parsed = lifecycleFields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Choose an action.';
  const { kind, id, op, note, effectiveFrom } = parsed.data;
  await requirePageRole('admin', ...GATE[kind]);

  const result = await command(`admin.config.${op}`, async (ctx) => {
    switch (op) {
      case 'test': await testConfig(ctx, id); return;
      case 'approve': await approveConfig(ctx, id, note ?? ''); return;
      case 'reject': await rejectConfig(ctx, id, note ?? ''); return;
      case 'withdraw': await withdrawConfig(ctx, id, note ?? ''); return;
      case 'schedule': await scheduleConfig(ctx, id, effectiveFrom ?? ''); return;
      default: throw new Error('unreachable');
    }
  });
  if (!result.ok) return result.error;
  revalidatePath(PATH[kind]);
  return null;
}
