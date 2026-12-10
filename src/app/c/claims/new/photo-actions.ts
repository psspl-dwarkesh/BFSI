'use server';

// Fill a claim from photos (C3). Photos are read before any transaction opens (OCR and the vision model can take
// seconds), then held for the customer until the claim is submitted. Rules and records: domain/claims/photo-fill.ts.

import { z } from 'zod';
import { command, read, wording } from '@/server/command';
import { DomainError } from '@/server/db';
import { readDocument } from '@/server/adapters/ocr';
import { suggestDamagePanels, visionConfigured } from '@/server/adapters/vision';
import {
  MAX_HEALTH_PHOTOS, MAX_MOTOR_PHOTOS, MAX_STAGED_BYTES, STAGED_MIME, assertSuggestionAllowance, healthFillFor, recordDamageSuggestion, stagePhoto,
  stagedDamageImages, type DamageSuggestionView, type HealthFillView, type PhotoPurpose,
} from '@/server/domain/claims/photo-fill';
import { requirePortal } from '@/server/portal';
import { DAMAGE_PANELS } from './panels';

export type PhotoResult<T> = { ok: true; data: T } | { ok: false; error: string };

const ids = (max: number) => z.array(z.uuid()).max(max);

async function fileFrom(form: FormData, purpose: PhotoPurpose, say: (en: string, hi: string) => string): Promise<{ file: File; bytes: Uint8Array } | string> {
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) return say('Choose a photo.', 'कोई फ़ोटो चुनें।');
  if (file.size > MAX_STAGED_BYTES) return say('This file is too large. Use a photo, or a PDF under 1 MB.', 'यह फ़ाइल बहुत बड़ी है। फ़ोटो लें, या 1 MB से छोटी PDF चुनें।');
  if (!STAGED_MIME[purpose].includes(file.type)) {
    return purpose === 'health' ? say('Use a photo (JPG, PNG or WebP) or a PDF.', 'फ़ोटो (JPG, PNG या WebP) या PDF चुनें।') : say('Use a photo (JPG, PNG or WebP).', 'फ़ोटो (JPG, PNG या WebP) चुनें।');
  }
  return { file, bytes: new Uint8Array(await file.arrayBuffer()) };
}

/** Adds a hospital bill or discharge summary photo, reads it, and returns the fill for all the form's photos. */
export async function addHealthPhoto(form: FormData): Promise<PhotoResult<{ id: string; fill: HealthFillView }>> {
  const actor = await requirePortal('customer');
  const say = await wording();
  let kept: unknown = null;
  try { kept = JSON.parse(String(form.get('keep') ?? '[]')); } catch { /* reported below */ }
  const keep = ids(MAX_HEALTH_PHOTOS - 1).safeParse(kept);
  if (!keep.success) return { ok: false, error: say('Remove a photo before adding another.', 'दूसरी फ़ोटो जोड़ने से पहले एक हटाएँ।') };
  const got = await fileFrom(form, 'health', say);
  if (typeof got === 'string') return { ok: false, error: got };
  // Read before the transaction opens, so OCR time never holds a database connection.
  const reading = await readDocument(got.bytes, got.file.type);
  const result = await command('customer.photo_fill.add', async (ctx) => {
    const staged = await stagePhoto(ctx, { purpose: 'health', fileName: got.file.name, mime: got.file.type, bytes: got.bytes, reading });
    return { id: staged.id, fill: await healthFillFor(ctx.db, actor, [...keep.data, staged.id], ctx.now) };
  }, { actor });
  return result.ok ? { ok: true, data: result.data } : { ok: false, error: result.error };
}

/** The fill again for the photos still on the form (after one is removed). */
export async function refreshHealthFill(photoIds: string[]): Promise<PhotoResult<HealthFillView>> {
  const actor = await requirePortal('customer');
  const say = await wording();
  const parsed = ids(MAX_HEALTH_PHOTOS).safeParse(photoIds);
  if (!parsed.success) return { ok: false, error: say('Check the photos you added.', 'आपकी जोड़ी फ़ोटो जाँचें।') };
  try {
    return { ok: true, data: await read((db, at) => healthFillFor(db, actor, parsed.data, at)) };
  } catch (error) {
    if (error instanceof DomainError) return { ok: false, error: say(error.message, error.hi ?? error.message) };
    throw error;
  }
}

/** Adds one photo of the vehicle damage. Offered only when the photo suggestion is available. */
export async function addDamagePhoto(form: FormData): Promise<PhotoResult<{ id: string }>> {
  const actor = await requirePortal('customer');
  const say = await wording();
  if (!visionConfigured()) return { ok: false, error: say('Photo suggestions are not available. Mark the damaged parts yourself.', 'फ़ोटो से सुझाव अभी उपलब्ध नहीं है। नुकसान वाले हिस्से खुद चुनें।') };
  const got = await fileFrom(form, 'motor', say);
  if (typeof got === 'string') return { ok: false, error: got };
  // Read like any damage photo on the documents page (the number plate), before the transaction opens.
  const reading = await readDocument(got.bytes, got.file.type);
  const result = await command('customer.photo_fill.add', async (ctx) => {
    const staged = await stagePhoto(ctx, { purpose: 'motor', fileName: got.file.name, mime: got.file.type, bytes: got.bytes, reading });
    return { id: staged.id };
  }, { actor });
  return result.ok ? { ok: true, data: result.data } : { ok: false, error: result.error };
}

/** Asks the vision model which listed panels look damaged. The answer is validated and recorded before it is shown. */
export async function suggestDamage(photoIds: string[]): Promise<PhotoResult<DamageSuggestionView>> {
  const actor = await requirePortal('customer');
  const say = await wording();
  if (!visionConfigured()) return { ok: false, error: say('Photo suggestions are not available. Mark the damaged parts yourself.', 'फ़ोटो से सुझाव अभी उपलब्ध नहीं है। नुकसान वाले हिस्से खुद चुनें।') };
  const parsed = ids(MAX_MOTOR_PHOTOS).min(1).safeParse(photoIds);
  if (!parsed.success) return { ok: false, error: say(`Add 1 to ${MAX_MOTOR_PHOTOS} photos of the damage.`, `नुकसान की 1 से ${MAX_MOTOR_PHOTOS} फ़ोटो जोड़ें।`) };
  let images: Awaited<ReturnType<typeof stagedDamageImages>>;
  try {
    images = await read(async (db, at) => {
      await assertSuggestionAllowance(db, actor, at);
      return stagedDamageImages(db, actor, parsed.data, at);
    });
  } catch (error) {
    if (error instanceof DomainError) return { ok: false, error: say(error.message, error.hi ?? error.message) };
    throw error;
  }
  const panels = DAMAGE_PANELS.map((p) => ({ key: p.key, label: p.en }));
  const outcome = await suggestDamagePanels(images.map((i) => ({ mime: i.mime, bytes: i.bytes })), panels);
  const result = await command('customer.photo_fill.suggest', (ctx) => recordDamageSuggestion(ctx, { photos: images.map((i) => ({ id: i.id, sha256: i.sha256 })), outcome, panels }), { actor });
  return result.ok ? { ok: true, data: result.data } : { ok: false, error: result.error };
}
