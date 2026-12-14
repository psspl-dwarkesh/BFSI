'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { command } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { DomainError, ForbiddenError } from '@/server/db';
import type { MessageTemplate } from '@/server/config';
import { draftConfig, editDraft } from '@/server/domain/admin';
import { applyTemplateEdits } from '@/server/domain/admin-config-form';

// A4 Change a message template's English and Hindi text: a new draft from the live version, or an edit to the
// author's own draft. Both languages and matching {{placeholders}} are checked in the domain layer; the claims
// manager approves before it goes live.

export type TemplateFormState = { error?: string; saved?: string } | null;

const fields = z.object({
  key: z.string().trim().regex(/^[a-z0-9_.-]{1,80}$/, 'Choose a template.'),
  draftId: z.uuid().optional().or(z.literal('')),
  reason: z.string().trim().max(500).optional(),
  enSubject: z.string().max(200),
  enBody: z.string().max(2000),
  hiSubject: z.string().max(200),
  hiBody: z.string().max(2000),
});

export async function saveTemplateDraftAction(_previous: TemplateFormState, form: FormData): Promise<TemplateFormState> {
  await requirePageRole('admin', 'template_admin');
  const parsed = fields.safeParse({
    key: form.get('key'), draftId: form.get('draftId') ?? '', reason: form.get('reason') ?? undefined,
    enSubject: form.get('enSubject') ?? '', enBody: form.get('enBody') ?? '', hiSubject: form.get('hiSubject') ?? '', hiBody: form.get('hiBody') ?? '',
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Check the message text.' };
  const { key, draftId, reason, ...text } = parsed.data;

  const result = await command('admin.config.draft_template', async (ctx) => {
    type Row = { body: MessageTemplate; author: string; kind: string; key: string };
    const base = draftId
      ? await ctx.db.maybe<Row>('select body, author, kind, key from insure.config_items where id = $1', [draftId])
      : await ctx.db.maybe<Row>("select body, author, kind, key from insure.config_items where kind = 'template' and key = $1 and state = 'live'", [key]);
    if (!base || base.kind !== 'template' || base.key !== key) throw new DomainError('state', 'There is no version of this template to start from');
    if (draftId && base.author !== ctx.actor.id) throw new ForbiddenError('Only the author edits a draft');
    const edit = applyTemplateEdits(base.body, text);
    if (!edit.ok) throw new DomainError('invalid', edit.error);
    if (!edit.changed) throw new DomainError('invalid', 'Nothing has changed. Edit the text first');
    if (draftId) {
      await editDraft(ctx, draftId, edit.body);
      return null;
    }
    const row = await draftConfig(ctx, { kind: 'template', key, body: edit.body, reason: reason ?? '' });
    return row.version;
  });
  if (!result.ok) return { error: result.error };
  revalidatePath('/admin/templates');
  return { saved: result.data ? `Saved as draft version ${result.data}. Run the test next to see both languages with sample values.` : 'Draft updated. Run the test next to see both languages with sample values.' };
}
