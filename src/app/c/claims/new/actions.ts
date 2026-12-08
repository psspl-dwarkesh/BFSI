'use server';

import { createHash } from 'node:crypto';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { command } from '@/server/command';
import type { Line } from '@/server/core/types';
import { DomainError, idempotent } from '@/server/db';
import { createDraft, saveDraft, submitClaim } from '@/server/domain/claims/intake';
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
});

const panelList = z.array(z.object({
  panel: z.string().refine((key) => PANEL_KEYS.has(key)),
  severity: z.enum(['minor', 'moderate', 'severe']),
})).max(DAMAGE_LIMIT);

export async function registerCustomerClaim(_previous: string | null, form: FormData): Promise<string | null> {
  const actor = await requirePortal('customer');
  const parsed = fields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return 'Check the policy, claim type, date and incident details.';
  const { key, policyId, claimType, incidentDate, place, description, lateReason, claimedRupees, panelsJson, hospitalNo, garageNo } = parsed.data;
  const claimedPaise = claimType === 'reimbursement' ? rupeesToPaise(claimedRupees ?? '') : null;
  if (claimType === 'reimbursement' && !claimedPaise) return 'Enter the final hospital bill total in rupees.';
  let panels: z.infer<typeof panelList> = [];
  if (claimType === 'own_damage' && panelsJson) {
    let raw: unknown = null;
    try { raw = JSON.parse(panelsJson); } catch { /* reported below */ }
    const checked = panelList.safeParse(raw);
    if (!checked.success) return 'Check the damaged parts you marked.';
    panels = checked.data;
  }
  const signature = createHash('sha256').update(JSON.stringify(parsed.data)).digest('hex');

  const result = await command('customer.register_claim', (ctx) => idempotent(ctx, 'customer.register_claim', key, signature, async () => {
    const policy = await ctx.db.maybe<{ line: Line }>('select line from insure.policies where id = $1 and party_id = $2', [policyId, actor.partyId]);
    if (!policy) throw new DomainError('policy', 'Choose a policy listed on your account.');
    if ((policy.line === 'health') !== (claimType === 'reimbursement')) {
      throw new DomainError('claim_type', 'Choose a claim type that matches the policy.');
    }
    const incidentAt = new Date(`${incidentDate}T00:00:00+05:30`).toISOString();
    if (Date.parse(incidentAt) > ctx.now.getTime()) throw new DomainError('incident_date', 'The incident date cannot be in the future.');
    // The network hospital (health) or garage (own damage) the customer chose. Optional; checked here, never trusted.
    const partnerNo = claimType === 'reimbursement' ? hospitalNo : claimType === 'own_damage' ? garageNo : '';
    let partnerId: string | null = null;
    if (partnerNo) {
      const want = claimType === 'reimbursement' ? 'hospital' : 'garage';
      const partner = await ctx.db.maybe<{ id: string; type: string; cashless_status: string }>(
        "select id, type, cashless_status from insure.partners where partner_no = $1 and empanelment_status = 'active'", [partnerNo]);
      if (!partner || partner.type !== want) throw new DomainError('partner', want === 'hospital' ? 'Choose a hospital from the list.' : 'Choose a garage from the list.');
      if (want === 'garage' && partner.cashless_status !== 'live') throw new DomainError('partner', 'This garage is not taking cashless repairs right now. Choose another, or choose later.');
      partnerId = partner.id;
    }
    const { claimId } = await createDraft(ctx, {
      policyId, claimType, channel: 'web',
      hospitalId: claimType === 'reimbursement' ? partnerId : null, garageId: claimType === 'own_damage' ? partnerId : null,
    });
    await saveDraft(ctx, claimId, { incidentAt, place, description, lateReason: lateReason || null, claimedPaise, ...(panels.length ? { panels } : {}) });
    const { claimNo } = await submitClaim(ctx, claimId);
    return claimNo;
  }), { actor });
  if (!result.ok) return result.error;
  redirect(`/c/claims/${result.data}`);
}
