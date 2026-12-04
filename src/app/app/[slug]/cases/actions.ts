'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { caseRef, executeCase, workspaceSlug } from '@/features/cases/http';
import { getSession } from '@/lib/supabase/server';

export type ActionState = { message: string; fields?: Record<string, string[]>; conflict?: boolean; saved?: boolean };

const MAX_AMOUNT_MINOR = 1000000000n; // ₹1,00,00,000.00 — matches the server and database cap.

function readAmount(value: string) {
  if (!value) return null;
  const match = /^(\d{1,8})(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) return undefined;
  const minor = BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'));
  if (minor < 1n || minor > MAX_AMOUNT_MINOR) return undefined;
  return minor.toString();
}

export async function caseAction(slug: string, reference: string | null, version: number | null, _state: ActionState, form: FormData): Promise<ActionState> {
  if (!workspaceSlug.safeParse(slug).success || (reference !== null && !caseRef.safeParse(reference).success)) {
    return { message: 'This case link is invalid.' };
  }
  const session = await getSession();
  if (session.status === 'signed-out') return { message: 'Your session has ended. Open sign-in in another tab to continue.' };
  if (session.status === 'unavailable') return { message: 'The workspace is temporarily unavailable. Try again shortly.' };

  const command = form.get('intent');
  const isDraft = command === 'saveDraft' || reference === null;
  const amount = isDraft ? readAmount(String(form.get('amount') ?? '').trim()) : null;
  if (amount === undefined) return { message: 'Check the amount.', fields: { 'payload.amountMinor': ['Enter an amount in rupees between 1 and 1,00,00,000, with up to two decimal places.'] } };

  const payload = isDraft ? {
    applicantName: String(form.get('name') ?? '').trim() || null,
    amountMinor: amount,
    purpose: String(form.get('purpose') ?? '').trim() || null,
  } : {};
  const input = reference === null ? { payload } : { type: command, expectedVersion: version, payload };
  const result = await executeCase(session.db, slug, reference, form.get('retryKey'), input);
  if (result instanceof Response) {
    const { error } = await result.json();
    return { message: error.message, fields: error.fieldErrors, conflict: result.status === 409 };
  }

  revalidatePath(`/app/${slug}`, 'layout');
  if (reference === null) redirect(`/app/${slug}/cases/${result.caseRef}`);
  return { message: command === 'claimCase' ? 'Case claimed.' : command === 'submitIntake' ? 'Case submitted for review.' : 'Draft saved.', saved: true };
}
