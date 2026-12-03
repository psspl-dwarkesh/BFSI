'use server';

import { revalidatePath } from 'next/cache';
import { executeCase, caseRef, workspaceSlug } from '@/features/cases/http';
import { getSession } from '@/lib/supabase/server';
import type { ActionState } from './actions';

export async function evidenceAction(slug: string, reference: string, version: number, _previous: ActionState, form: FormData): Promise<ActionState> {
  if (!workspaceSlug.safeParse(slug).success || !caseRef.safeParse(reference).success) return { message: 'Invalid case link.' };
  const session = await getSession();
  if (session.status !== 'ready') return { message: session.status === 'signed-out' ? 'Sign in again to continue.' : 'The workspace is temporarily unavailable.' };
  const type = form.get('intent');
  const payload: Record<string, string> = {};
  if (type === 'addEvidence') {
    for (const name of ['slot', 'title', 'content']) payload[name] = String(form.get(name) ?? '').trim();
  } else if (type === 'requestEvidence') {
    for (const name of ['slot', 'reason']) payload[name] = String(form.get(name) ?? '').trim();
  } else if (type === 'verifyEvidence') {
    payload.evidenceId = String(form.get('evidenceId') ?? '');
  }
  const result = await executeCase(session.db, slug, reference, form.get('retryKey'), { type, expectedVersion: version, payload });
  if (result instanceof Response) {
    const { error } = await result.json();
    return { message: error.message, fields: error.fieldErrors, conflict: result.status === 409 };
  }
  revalidatePath(`/app/${slug}/cases`);
  revalidatePath(`/app/${slug}/cases/${reference}`);
  return { message: 'Evidence update saved.', saved: true };
}
