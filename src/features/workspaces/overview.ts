import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

const overview = z.object({
  asOf: z.iso.datetime({ offset: true }), total: z.number().int(), overdue: z.number().int(), assigned: z.number().int(), stages: z.record(z.string(), z.number().int()),
});
const auditRow = z.object({
  id: z.uuid(), caseRef: z.string(), action: z.string(), stage: z.string(), version: z.number().int(), createdAt: z.iso.datetime({ offset: true }),
});
const auditRows = auditRow.array();

export type Overview = z.infer<typeof overview>;
export type AuditEvent = z.infer<typeof auditRow>;

export async function readOverview(db: SupabaseClient, slug: string) {
  const { data, error } = await db.rpc('casefile_workspace_overview', { p_slug: slug });
  if (error) throw new Error('Overview unavailable');
  return overview.parse(data);
}

export async function readAudit(db: SupabaseClient, slug: string) {
  const { data, error } = await db.rpc('casefile_audit', { p_slug: slug });
  if (error) throw new Error('Audit unavailable');
  return auditRows.parse(data);
}
