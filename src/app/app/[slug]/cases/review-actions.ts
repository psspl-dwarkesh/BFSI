'use server';

import { revalidatePath } from 'next/cache';
import { caseRef, executeCase, workspaceSlug } from '@/features/cases/http';
import { getSession } from '@/lib/supabase/server';
import type { ActionState } from './actions';

export async function reviewAction(slug: string, reference: string, version: number, _state: ActionState, form: FormData): Promise<ActionState> {
  if (!workspaceSlug.safeParse(slug).success || !caseRef.safeParse(reference).success) return { message: 'Invalid case link.' };
  const session = await getSession();
  if (session.status !== 'ready') return { message: 'Sign in again or retry when the workspace is available.' };
  const type = String(form.get('intent') ?? '');
  const payload: Record<string, string> = {};
  if (type === 'saveAssessmentDraft' || type === 'recordDecision') {
    for (const field of ['outcome', 'reason', 'rationale']) payload[field] = String(form.get(field) ?? '').trim();
  } else if (type === 'returnForReassessment') payload.rationale = String(form.get('rationale') ?? '').trim();
  const result = await executeCase(session.db, slug, reference, form.get('retryKey'), { type, expectedVersion: version, payload });
  if (result instanceof Response) {
    const { error } = await result.json();
    return { message: error.message, fields: error.fieldErrors, conflict: result.status === 409 };
  }
  revalidatePath(`/app/${slug}`,'layout');
  return { message: 'Review saved.', saved: true };
}
