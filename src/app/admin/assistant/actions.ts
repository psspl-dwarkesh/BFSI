'use server';

// Data assistant (control console): one question in, one typed answer out. Read-only. The asker's areas come
// from their roles on the server; answerAdminQuestion() refuses anything outside them before reading.
import { z } from 'zod';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { answerAdminQuestion } from '@/server/read/admin-assistant';
import { areasFor, matchIntent, type AssistantAnswer } from '@/server/read/admin-assistant-intents';

export type AdminAssistantReply =
  | { ok: true; question: string; answer: AssistantAnswer }
  | { ok: false; question: string; error: string };

const schema = z.object({ message: z.string().trim().min(1).max(300) });

export async function askAdminAssistant(_prev: AdminAssistantReply | null, form: FormData): Promise<AdminAssistantReply> {
  const actor = await requirePortal('admin');
  const raw = String(form.get('message') ?? '');
  const parsed = schema.safeParse({ message: raw });
  if (!parsed.success) return { ok: false, question: raw.trim(), error: raw.trim() ? 'Keep the question under 300 characters.' : 'Type a question first.' };
  const question = parsed.data.message;
  try {
    const areas = areasFor(actor.roles);
    const intent = matchIntent(question);
    const answer = await read((db, at) => answerAdminQuestion(db, at.toISOString(), intent, areas));
    return { ok: true, question, answer };
  } catch (error) {
    console.error('Data assistant read failed', error);
    return { ok: false, question, error: 'The records could not be read just now. Try again in a moment.' };
  }
}
