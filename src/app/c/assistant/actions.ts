'use server';

import { z } from 'zod';
import { command, wording } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { getLocale } from '@/i18n';
import { askAssistant, requestHuman } from '@/server/domain/assistant';

export type AssistantTurn =
  | { ok: true; conversationId: string; question: string; answer: string; sources: Array<{ ref?: string | null; label?: string }>; handedOff: boolean; engine: string | null }
  | { ok: false; error: string };

export async function askCustomerAssistant(_prev: AssistantTurn | null, form: FormData): Promise<AssistantTurn> {
  await requirePortal('customer');
  const parsed = z.object({ message: z.string().trim().min(1).max(1000), conversationId: z.string().optional(), claimNo: z.string().optional() }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, error: (await wording())('Type a question first.', 'पहले अपना सवाल लिखें।') };
  const lang = await getLocale();
  const result = await command('customer.assistant_ask', (ctx) => askAssistant(ctx, { message: parsed.data.message, conversationId: parsed.data.conversationId || null, claimNo: parsed.data.claimNo || null, lang }));
  if (!result.ok) return { ok: false, error: result.error };
  const r = result.data;
  return { ok: true, conversationId: r.conversationId, question: parsed.data.message, answer: r.answer, sources: (r.sources as Array<{ ref?: string | null; label?: string }>) ?? [], handedOff: r.handedOff, engine: r.engine };
}

export async function askForHuman(conversationId: string): Promise<{ ok: boolean }> {
  await requirePortal('customer');
  if (!conversationId) return { ok: false };
  const result = await command('customer.assistant_handoff', (ctx) => requestHuman(ctx, { conversationId }));
  return { ok: result.ok };
}
