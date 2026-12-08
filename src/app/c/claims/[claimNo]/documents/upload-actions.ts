'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { command } from '@/server/command';
import { DomainError } from '@/server/db';
import { uploadDocument } from '@/server/domain/claims/documents';
import { readDocument } from '@/server/adapters/ocr';
import { loadClaimByNo } from '@/server/domain/claims/common';
import { afterDocumentArrived } from '@/server/domain/claims/queries';
import { requirePortal } from '@/server/portal';

const MAX = 5_500_000;
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain'];

export async function uploadClaimDocument(_prev: string | null, form: FormData): Promise<string | null> {
  const actor = await requirePortal('customer');
  const claimNo = String(form.get('claimNo') ?? '');
  const checklistCode = z.string().trim().min(1).max(60).safeParse(form.get('checklistCode'));
  const file = form.get('file');
  if (!checklistCode.success) return 'Choose what this document is.';
  if (!(file instanceof File) || file.size === 0) return 'Choose a file to upload.';
  if (file.size > MAX) return 'Files must be under 5 MB.';
  if (!ALLOWED.includes(file.type)) return 'Upload a photo (JPG, PNG, WebP), a PDF or a text file.';

  const bytes = new Uint8Array(await file.arrayBuffer());
  // Read the document before the transaction opens, so OCR time never holds a database connection.
  const reading = await readDocument(bytes, file.type);
  const result = await command('customer.upload_document', async (ctx) => {
    const claim = await loadClaimByNo(ctx, claimNo);
    if (claim.party_id !== actor.partyId) throw new DomainError('forbidden', 'This claim is not on your account.', 403);
    const receipt = await uploadDocument(ctx, {
      claimId: claim.id, checklistCode: checklistCode.data, fileName: file.name || 'document',
      mime: file.type, bytes, source: 'upload', reading,
    });
    // A new document moves the claim on: validation once the checklist is complete, or re-triage while in review.
    if (receipt.state !== 'rejected_infected') await afterDocumentArrived(ctx, claim.id);
    return receipt;
  }, { actor });
  if (!result.ok) return result.error;
  revalidatePath(`/c/claims/${claimNo}/documents`);
  revalidatePath(`/c/claims/${claimNo}`);
  return null;
}
