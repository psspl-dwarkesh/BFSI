'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { command, wording } from '@/server/command';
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
  const say = await wording();
  const claimNo = String(form.get('claimNo') ?? '');
  const checklistCode = z.string().trim().min(1).max(60).safeParse(form.get('checklistCode'));
  const file = form.get('file');
  if (!checklistCode.success) return say('Choose what this document is.', 'चुनें कि यह कौन सा दस्तावेज़ है।');
  if (!(file instanceof File) || file.size === 0) return say('Choose a file to upload.', 'अपलोड करने के लिए फ़ाइल चुनें।');
  if (file.size > MAX) return say('Files must be under 5 MB.', 'फ़ाइल 5 MB से छोटी होनी चाहिए।');
  if (!ALLOWED.includes(file.type)) return say('Upload a photo (JPG, PNG, WebP), a PDF or a text file.', 'फ़ोटो (JPG, PNG, WebP), PDF या टेक्स्ट फ़ाइल अपलोड करें।');

  const bytes = new Uint8Array(await file.arrayBuffer());
  // Read the document before the transaction opens, so OCR time never holds a database connection.
  const reading = await readDocument(bytes, file.type);
  const result = await command('customer.upload_document', async (ctx) => {
    const claim = await loadClaimByNo(ctx, claimNo);
    if (claim.party_id !== actor.partyId) throw new DomainError('forbidden', { en: 'This claim is not on your account.', hi: 'यह क्लेम आपके खाते में नहीं है।' }, 403);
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
