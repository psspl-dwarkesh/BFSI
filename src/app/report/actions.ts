'use server';

import { z } from 'zod';
import { command, wording } from '@/server/command';
import { systemActor } from '@/server/core/types';
import { reportThirdParty } from '@/server/domain/claims/intake';

const PUBLIC = systemActor('system:public-report', 'Public accident report');

const schema = z.object({
  name: z.string().trim().min(2).max(120),
  mobile: z.string().trim().regex(/^\d{10}$/),
  vehicleNo: z.string().trim().min(4).max(20),
  incidentDate: z.iso.date(),
  place: z.string().trim().min(2).max(160),
  description: z.string().trim().min(10).max(2000),
  injury: z.enum(['yes', 'no']).optional(),
});

/** What to fix, by the first field that failed, in English and Hindi. */
const FIELD_HELP: Record<string, [string, string]> = {
  name: ['Enter your name', 'अपना नाम भरें'],
  mobile: ['Enter a 10-digit mobile number', '10 अंकों का मोबाइल नंबर भरें'],
  vehicleNo: ['Enter the vehicle number', 'वाहन नंबर भरें'],
  incidentDate: ['Enter the date of the accident', 'दुर्घटना की तारीख भरें'],
  place: ['Where did it happen?', 'यह कहाँ हुआ?'],
  description: ['Tell us briefly what happened', 'संक्षेप में बताएँ कि क्या हुआ'],
};

export type ReportState = { ok: true; reportNo: string } | { ok: false; error: string } | null;

export async function submitThirdPartyReport(_prev: ReportState, form: FormData): Promise<ReportState> {
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    const say = await wording();
    const help = FIELD_HELP[String(parsed.error.issues[0]?.path[0] ?? '')] ?? ['Check the details', 'विवरण जाँचें'];
    return { ok: false, error: say(help[0], help[1]) };
  }
  const d = parsed.data;
  const result = await command('public.third_party_report', (ctx) => reportThirdParty(ctx, {
    name: d.name, mobile: d.mobile, vehicleNo: d.vehicleNo, place: d.place, description: d.description,
    incidentAt: new Date(`${d.incidentDate}T00:00:00+05:30`).toISOString(), injury: d.injury === 'yes',
  }), { actor: PUBLIC });
  if (!result.ok) return { ok: false, error: result.error };
  return { ok: true, reportNo: result.data.reportNo };
}
