'use server';

import { z } from 'zod';
import { command } from '@/server/command';
import { systemActor } from '@/server/core/types';
import { reportThirdParty } from '@/server/domain/claims/intake';

const PUBLIC = systemActor('system:public-report', 'Public accident report');

const schema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(120),
  mobile: z.string().trim().regex(/^\d{10}$/, 'Enter a 10-digit mobile number'),
  vehicleNo: z.string().trim().min(4, 'Enter the vehicle number').max(20),
  incidentDate: z.iso.date(),
  place: z.string().trim().min(2, 'Where did it happen?').max(160),
  description: z.string().trim().min(10, 'Tell us briefly what happened').max(2000),
  injury: z.enum(['yes', 'no']).optional(),
});

export type ReportState = { ok: true; reportNo: string } | { ok: false; error: string } | null;

export async function submitThirdPartyReport(_prev: ReportState, form: FormData): Promise<ReportState> {
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the details' };
  const d = parsed.data;
  const result = await command('public.third_party_report', (ctx) => reportThirdParty(ctx, {
    name: d.name, mobile: d.mobile, vehicleNo: d.vehicleNo, place: d.place, description: d.description,
    incidentAt: new Date(`${d.incidentDate}T00:00:00+05:30`).toISOString(), injury: d.injury === 'yes',
  }), { actor: PUBLIC });
  if (!result.ok) return { ok: false, error: result.error };
  return { ok: true, reportNo: result.data.reportNo };
}
