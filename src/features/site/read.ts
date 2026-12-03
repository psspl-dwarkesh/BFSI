import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { getSupabaseConfig } from '@/lib/supabase/config';

const siteContent = z.object({
  brand: z.string(), signInLabel: z.string(), headline: z.string(), description: z.string(), actionLabel: z.string(),
  sample: z.object({
    reference: z.string(), notice: z.string(), name: z.string(), productLabel: z.string(), product: z.string(),
    amountLabel: z.string(), amountMinor: z.string().regex(/^[0-9]+$/), currency: z.literal('INR'),
    stageLabel: z.string(), stage: z.string(), nextActionLabel: z.string(), nextAction: z.string(),
  }),
});

export async function readPublicSite() {
  const config = getSupabaseConfig();
  if (!config) throw new Error('Public site connection unavailable');
  const db = createClient(config.url, config.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
  });
  const { data, error } = await db.rpc('casefile_public_site');
  if (error) throw new Error('Public site content unavailable');
  return siteContent.parse(data);
}
