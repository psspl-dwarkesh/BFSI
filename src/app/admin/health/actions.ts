'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { setKillSwitch, setClockOffset, declareCatastrophe, endCatastrophe } from '@/server/domain/admin';
import { killSwitchPhrase } from './phrase';

const killFields = z.object({
  decisionPoint: z.string().trim().min(1),
  scope: z.string().trim().min(1),
  active: z.enum(['true', 'false']),
  confirmation: z.string(),
  reason: z.string().trim().min(10, 'Say why, in at least a short sentence.').max(500),
});

/** Pause or resume a decision point, with the typed confirmation and the reason the person gave. Errors come back to the dialog. */
export async function setKillSwitchAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('admin', 'integration_admin', 'security_admin');
  const parsed = killFields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the details.';
  const { decisionPoint, scope, active, confirmation, reason } = parsed.data;
  const willPause = active === 'true';
  if (confirmation.trim() !== killSwitchPhrase(willPause)) return `Type ${killSwitchPhrase(willPause)} to confirm.`;
  const result = await command('admin.set_kill_switch', (ctx) => setKillSwitch(ctx, { decisionPoint, scope, active: willPause, reason }));
  if (!result.ok) return result.error;
  revalidatePath('/admin/health');
  return null;
}

const clockFields = z.object({ days: z.coerce.number() });

export async function setClockOffsetAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('admin', 'integration_admin', 'security_admin');
  const parsed = clockFields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return 'Enter a number of days (up to 400 either way).';
  const seconds = Math.round(parsed.data.days * 86400);
  const result = await command('admin.set_clock_offset', (ctx) => setClockOffset(ctx, seconds));
  if (!result.ok) return result.error;
  revalidatePath('/admin/health');
  return null;
}

const catFields = z.object({
  code: z.string().trim().min(2, 'Give a short code.').max(32),
  name: z.string().trim().min(3, 'Name the event.').max(120),
  perils: z.string().trim().min(1, 'List at least one peril.'),
  regions: z.string().trim().min(1, 'List at least one region.'),
  days: z.coerce.number().int().min(1).max(365),
  confirm: z.literal('on'),
});

export async function declareCatastropheAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('admin', 'integration_admin', 'security_admin');
  const parsed = catFields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the catastrophe details and confirm.';
  const { code, name, perils, regions, days } = parsed.data;
  const toList = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
  const result = await command('admin.declare_catastrophe', (ctx) =>
    declareCatastrophe(ctx, { code, name, perils: toList(perils), regions: toList(regions), days, relaxations: {} }),
  );
  if (!result.ok) return result.error;
  revalidatePath('/admin/health');
  return null;
}

const endFields = z.object({
  code: z.string().trim().min(1),
  reason: z.string().trim().min(10, 'Say why the event is over, in at least a short sentence.').max(500),
});

export async function endCatastropheAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('admin', 'integration_admin', 'security_admin');
  const parsed = endFields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Check the details.';
  const result = await command('admin.end_catastrophe', (ctx) => endCatastrophe(ctx, parsed.data.code, parsed.data.reason));
  if (!result.ok) return result.error;
  revalidatePath('/admin/health');
  return null;
}
