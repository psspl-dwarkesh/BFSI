'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { DomainError, ForbiddenError } from '@/server/db';
import { draftConfig, editDraft } from '@/server/domain/admin';
import { applyThresholdEdits } from '@/server/domain/admin-config-form';

// A3 Change threshold values: a new draft from the live version, or an edit to the author's own draft. The draft then
// goes through the same lifecycle as every change: replay test, approval by the claims manager, schedule. Outer
// bounds and authorship are checked again in the domain layer.

export type DraftFormState = { error?: string; saved?: string } | null;

const fields = z.object({
  key: z.string().trim().regex(/^[a-z0-9_.-]{1,80}$/, 'Choose a threshold set.'),
  draftId: z.uuid().optional().or(z.literal('')),
  reason: z.string().trim().max(500).optional(),
});

export async function saveThresholdDraftAction(_previous: DraftFormState, form: FormData): Promise<DraftFormState> {
  await requirePageRole('admin', 'threshold_owner');
  const parsed = fields.safeParse({ key: form.get('key'), draftId: form.get('draftId') ?? '', reason: form.get('reason') ?? undefined });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Check the values.' };
  const { key, draftId, reason } = parsed.data;
  const input = Object.fromEntries([...form.entries()].filter(([k]) => k.startsWith('f:')).map(([k, v]) => [k, String(v)]));

  const result = await command('admin.config.draft_threshold', async (ctx) => {
    const base = draftId
      ? await ctx.db.maybe<{ body: Record<string, unknown>; author: string; state: string; kind: string; key: string }>(
          'select body, author, state, kind, key from insure.config_items where id = $1', [draftId])
      : await ctx.db.maybe<{ body: Record<string, unknown>; author: string; state: string; kind: string; key: string }>(
          "select body, author, state, kind, key from insure.config_items where kind = 'threshold' and key = $1 and state = 'live'", [key]);
    if (!base || base.kind !== 'threshold' || base.key !== key) throw new DomainError('state', 'There is no version of these thresholds to start from');
    if (draftId && base.author !== ctx.actor.id) throw new ForbiddenError('Only the author edits a draft');
    const edit = applyThresholdEdits(base.body, input);
    if (!edit.ok) throw new DomainError('invalid', edit.error);
    if (!edit.changed.length) throw new DomainError('invalid', 'Nothing has changed. Change a value first');
    if (draftId) {
      await editDraft(ctx, draftId, edit.body);
      return { changed: edit.changed.length, version: null as number | null };
    }
    const row = await draftConfig(ctx, { kind: 'threshold', key, body: edit.body, reason: reason ?? '' });
    return { changed: edit.changed.length, version: row.version };
  });
  if (!result.ok) return { error: result.error };
  revalidatePath('/admin/thresholds');
  const { changed, version } = result.data;
  return {
    saved: version
      ? `Saved as draft version ${version} with ${changed} ${changed === 1 ? 'change' : 'changes'}. Run the replay test next.`
      : `Draft updated with ${changed} ${changed === 1 ? 'change' : 'changes'}. Run the replay test next.`,
  };
}
