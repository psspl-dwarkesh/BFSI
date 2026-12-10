'use server';

import { createHash } from 'node:crypto';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { command, wording } from '@/server/command';
import type { Line } from '@/server/core/types';
import { DomainError, idempotent } from '@/server/db';
import { createDraft, saveDraft, submitClaim } from '@/server/domain/claims/intake';
import { completePhotoFill, planPhotoFill, type PhotoChoice } from '@/server/domain/claims/photo-fill';
import { afterDocumentArrived } from '@/server/domain/claims/queries';
import { loadClaim } from '@/server/domain/claims/common';
import { requirePortal } from '@/server/portal';
import { rupeesToPaise } from '@/server/domain/claims/bill-lines';
import { PANEL_KEYS } from './panels';

const DAMAGE_LIMIT = 20;

const fields = z.object({
  key: z.uuid(),
  policyId: z.uuid(),
  claimType: z.enum(['reimbursement', 'own_damage', 'theft']),
  incidentDate: z.iso.date(),
  place: z.string().trim().min(2).max(160),
  description: z.string().trim().min(5).max(2000),
  lateReason: z.string().trim().max(500),
  claimedRupees: z.string().trim().max(20).optional(),
  panelsJson: z.string().max(4000).optional(),
  hospitalNo: z.string().trim().max(40).optional(),
  garageNo: z.string().trim().max(40).optional(),
  dischargeDate: z.union([z.iso.date(), z.literal('')]).optional(),
  // Fill from photos (photo-fill.ts): the photos staged on this form and the damage suggestion the customer saw.
  photosJson: z.string().max(2000).optional(),
  photoFillId: z.union([z.uuid(), z.literal('')]).optional(),
  photoConfirmed: z.literal('on').optional(),
});

const photoList = z.array(z.strictObject({ id: z.uuid(), docType: z.enum(['final_bill', 'discharge_summary', 'damage']) })).max(6);

const panelList = z.array(z.object({
  panel: z.string().refine((key) => PANEL_KEYS.has(key)),
  severity: z.enum(['minor', 'moderate', 'severe']),
})).max(DAMAGE_LIMIT);

export async function registerCustomerClaim(_previous: string | null, form: FormData): Promise<string | null> {
  const actor = await requirePortal('customer');
  const say = await wording();
  const parsed = fields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return say('Check the policy, claim type, date and incident details.', 'पॉलिसी, क्लेम का प्रकार, तारीख और घटना का विवरण जाँचें।');
  const { key, policyId, claimType, incidentDate, place, description, lateReason, claimedRupees, panelsJson, hospitalNo, garageNo, photosJson, photoFillId, photoConfirmed } = parsed.data;
  const dischargeDate = claimType === 'reimbursement' && parsed.data.dischargeDate ? parsed.data.dischargeDate : '';
  if (dischargeDate && dischargeDate < incidentDate) return say('The discharge date cannot be before the admission date.', 'डिस्चार्ज की तारीख भर्ती की तारीख से पहले नहीं हो सकती।');
  const claimedPaise = claimType === 'reimbursement' ? rupeesToPaise(claimedRupees ?? '') : null;
  if (claimType === 'reimbursement' && !claimedPaise) return say('Enter the final hospital bill total in rupees.', 'अस्पताल के अंतिम बिल की कुल राशि रुपयों में भरें।');
  let panels: z.infer<typeof panelList> = [];
  if (claimType === 'own_damage' && panelsJson) {
    let raw: unknown = null;
    try { raw = JSON.parse(panelsJson); } catch { /* reported below */ }
    const checked = panelList.safeParse(raw);
    if (!checked.success) return say('Check the damaged parts you marked.', 'आपने जिन हिस्सों पर नुकसान बताया है, उन्हें जाँचें।');
    panels = checked.data;
  }
  let photos: PhotoChoice[] = [];
  if (photosJson && claimType !== 'theft') {
    let raw: unknown = null;
    try { raw = JSON.parse(photosJson); } catch { /* reported below */ }
    const checked = photoList.safeParse(raw);
    const want = claimType === 'reimbursement' ? 'health' : 'motor';
    if (!checked.success || checked.data.some((p) => (p.docType === 'damage') !== (want === 'motor'))) return say('Check the photos you added.', 'आपकी जोड़ी फ़ोटो जाँचें।');
    photos = checked.data;
  }
  const signature = createHash('sha256').update(JSON.stringify(parsed.data)).digest('hex');

  const result = await command('customer.register_claim', (ctx) => idempotent(ctx, 'customer.register_claim', key, signature, async () => {
    const policy = await ctx.db.maybe<{ line: Line }>('select line from insure.policies where id = $1 and party_id = $2', [policyId, actor.partyId]);
    if (!policy) throw new DomainError('policy', { en: 'Choose a policy listed on your account.', hi: 'अपने खाते में दिख रही कोई पॉलिसी चुनें।' });
    if ((policy.line === 'health') !== (claimType === 'reimbursement')) {
      throw new DomainError('claim_type', { en: 'Choose a claim type that matches the policy.', hi: 'पॉलिसी से मेल खाता क्लेम का प्रकार चुनें।' });
    }
    const incidentAt = new Date(`${incidentDate}T00:00:00+05:30`).toISOString();
    if (Date.parse(incidentAt) > ctx.now.getTime()) throw new DomainError('incident_date', { en: 'The incident date cannot be in the future.', hi: 'घटना की तारीख भविष्य की नहीं हो सकती।' });
    // The network hospital (health) or garage (own damage) the customer chose. Optional; checked here, never trusted.
    const partnerNo = claimType === 'reimbursement' ? hospitalNo : claimType === 'own_damage' ? garageNo : '';
    let partnerId: string | null = null;
    if (partnerNo) {
      const want = claimType === 'reimbursement' ? 'hospital' : 'garage';
      const partner = await ctx.db.maybe<{ id: string; type: string; cashless_status: string }>(
        "select id, type, cashless_status from insure.partners where partner_no = $1 and empanelment_status = 'active'", [partnerNo]);
      if (!partner || partner.type !== want) {
        throw new DomainError('partner', want === 'hospital'
          ? { en: 'Choose a hospital from the list.', hi: 'सूची में से कोई अस्पताल चुनें।' }
          : { en: 'Choose a garage from the list.', hi: 'सूची में से कोई गैराज चुनें।' });
      }
      if (want === 'garage' && partner.cashless_status !== 'live') {
        throw new DomainError('partner', { en: 'This garage is not taking cashless repairs right now. Choose another, or choose later.', hi: 'यह गैराज अभी कैशलेस मरम्मत नहीं ले रहा है। कोई दूसरा गैराज चुनें, या बाद में चुनें।' });
      }
      partnerId = partner.id;
    }
    const { claimId } = await createDraft(ctx, {
      policyId, claimType, channel: 'web',
      hospitalId: claimType === 'reimbursement' ? partnerId : null, garageId: claimType === 'own_damage' ? partnerId : null,
    });
    if (dischargeDate && Date.parse(`${dischargeDate}T00:00:00+05:30`) > ctx.now.getTime()) {
      throw new DomainError('discharge_date', { en: 'The discharge date cannot be in the future.', hi: 'डिस्चार्ज की तारीख भविष्य की नहीं हो सकती।' });
    }
    // Photos added on this form: which values came from them, checked against what the customer submitted.
    const plan = await planPhotoFill(ctx, {
      purpose: claimType === 'reimbursement' ? 'health' : 'motor', photos: claimType === 'theft' ? [] : photos,
      fillId: claimType === 'own_damage' && photoFillId ? photoFillId : null, confirmedByCustomer: photoConfirmed === 'on',
      health: claimType === 'reimbursement' ? { admissionDate: incidentDate, dischargeDate, description, claimedPaise, place, hospitalNo: hospitalNo ?? '' } : undefined,
      panels: claimType === 'own_damage' ? panels : undefined,
    });
    await saveDraft(ctx, claimId, {
      incidentAt, place, description, lateReason: lateReason || null, claimedPaise, ...(panels.length ? { panels } : {}),
      ...(dischargeDate ? { dischargeDate } : {}), ...plan.draft,
    });
    const { claimNo } = await submitClaim(ctx, claimId);
    // The photos join the claim's documents through the documents page's own upload path, then the claim moves on as
    // it does when a customer uploads there.
    if (plan.photos.length || plan.fill) {
      const claim = await loadClaim(ctx, claimId);
      const { attachedClean } = await completePhotoFill(ctx, claim, plan);
      if (attachedClean) await afterDocumentArrived(ctx, claimId);
    }
    return claimNo;
  }), { actor });
  if (!result.ok) return result.error;
  redirect(`/c/claims/${result.data}`);
}
