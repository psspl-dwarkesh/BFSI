// Admin changes that wait for the operations manager: configuration the admin wrote and tested, roles the admin
// granted, and policyholder files the admin uploaded. The manager is the second person (maker-checker), so nothing the manager wrote or proposed shows here.
// Configuration written by operations staff (the claim assignment rules) goes the other way: the administrator approves it.
import 'server-only';
import type { Role, UserActor } from '../core/types.ts';
import type { ConfigKind } from '../config.ts';
import type { Db } from '../db.ts';
import { formatINR } from '../core/money.ts';

export type AdminConfigApproval = {
  id: string; kind: ConfigKind; key: string; version: number; reason: string | null; author: string;
  createdAt: string; testSummary: string | null; emergency: boolean;
  /** Each value that differs from the live version, as dotted paths, so the checker sees exactly what they approve. */
  changes: Array<{ path: string; before: string; after: string }>;
};

/** Flattens a config body to dotted paths with printable leaf values. Arrays of scalars print as one value. */
function flatten(value: unknown, prefix = '', out: Record<string, string> = {}): Record<string, string> {
  if (value === null || value === undefined) { if (prefix) out[prefix] = '(empty)'; return out; }
  if (Array.isArray(value)) {
    if (value.every((v) => v === null || typeof v !== 'object')) { out[prefix] = value.join(', ') || '(none)'; return out; }
    value.forEach((v, i) => flatten(v, `${prefix}[${i + 1}]`, out));
    return out;
  }
  if (typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
    return out;
  }
  // Amounts are stored in paise: show them in rupees, as everywhere else.
  out[prefix] = /Paise$/.test(prefix) && typeof value === 'number' ? formatINR(value) : String(value);
  return out;
}

export function configChanges(live: unknown, proposed: unknown): Array<{ path: string; before: string; after: string }> {
  const a = flatten(live);
  const b = flatten(proposed);
  return [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .filter((k) => a[k] !== b[k])
    .map((k) => ({ path: fieldLabel(k), before: a[k] ?? '(not set)', after: b[k] ?? '(removed)' }));
}

/** "stpCap.ownDamagePaise" becomes "STP cap: own damage"; "samplingRatePercent" becomes "Sampling rate percent". */
export function fieldLabel(path: string): string {
  const words = (part: string) => part
    .replace(/Paise$/, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b(stp|idv|ifsc|ocr|sla|otp|ncb|tpa|upi)\b/g, (m) => m.toUpperCase())
    .replace(/\ben\b/, 'English').replace(/\bhi\b/, 'Hindi')
    .trim();
  const label = path.split('.').map(words).join(': ');
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export type AdminRoleApproval = {
  id: string; role: Role; person: string; personTitle: string | null; proposedBy: string; proposedAt: string; expiresAt: string | null;
};

export type AdminImportApproval = {
  batchNo: string; fileName: string; rowCount: number; readyCount: number; errorCount: number; fromCore: boolean; uploadedBy: string; uploadedAt: string;
};

export type AdminApprovals = { configs: AdminConfigApproval[]; roles: AdminRoleApproval[]; imports: AdminImportApproval[] };

export async function adminApprovalsFor(db: Db, actor: UserActor): Promise<AdminApprovals> {
  if (!actor.roles.includes('claims_manager')) return { configs: [], roles: [], imports: [] };
  const [configs, roles, imports] = await Promise.all([
    db.query<{ id: string; kind: ConfigKind; key: string; version: number; reason: string | null; author: string; created_at: string; test_summary: string | null; emergency: boolean; body: unknown; live_body: unknown }>(
      `select ci.id, ci.kind, ci.key, ci.version, ci.reason, coalesce(u.display_name, ci.author) as author, ci.created_at::text as created_at,
              ci.test_report->>'summary' as test_summary, ci.emergency, ci.body,
              (select l.body from insure.config_items l where l.kind = ci.kind and l.key = ci.key and l.state = 'live' order by l.version desc limit 1) as live_body
         from insure.config_items ci left join insure.users u on u.id::text = ci.author
        where ci.state = 'tested' and ci.author <> $1::text and u.kind is distinct from 'staff'
        order by ci.created_at`, [actor.id]),
    db.query<{ id: string; role: Role; person: string; person_title: string | null; proposed_by: string; granted_at: string; expires_at: string | null }>(
      `select ra.id, ra.role, u.display_name as person, u.title as person_title, g.display_name as proposed_by,
              ra.granted_at::text as granted_at, ra.expires_at::text as expires_at
         from insure.role_assignments ra
         join insure.users u on u.id = ra.user_id
         join insure.users g on g.id::text = ra.granted_by
        where ra.status = 'pending_approval' and g.kind = 'admin' and ra.granted_by <> $1::text and ra.user_id::text <> $1::text
        order by ra.granted_at`, [actor.id]),
    db.query<{ batch_no: string; file_name: string; row_count: number; ready_count: number; error_count: number; core_source: string; uploaded_by: string; uploaded_at: string }>(
      `select b.batch_no, b.file_name, b.row_count, b.ready_count, b.error_count, b.core_source, u.display_name as uploaded_by, b.uploaded_at::text as uploaded_at
         from insure.import_batches b join insure.users u on u.id = b.uploaded_by
        where b.status = 'pending_approval' and b.ready_count > 0 and b.uploaded_by::text <> $1::text
        order by b.uploaded_at`, [actor.id]),
  ]);
  return {
    configs: configs.map((c) => ({ id: c.id, kind: c.kind, key: c.key, version: c.version, reason: c.reason, author: c.author, createdAt: c.created_at, testSummary: c.test_summary, emergency: c.emergency, changes: configChanges(c.live_body, c.body) })),
    roles: roles.map((r) => ({ id: r.id, role: r.role, person: r.person, personTitle: r.person_title, proposedBy: r.proposed_by, proposedAt: r.granted_at, expiresAt: r.expires_at })),
    imports: imports.map((b) => ({ batchNo: b.batch_no, fileName: b.file_name, rowCount: b.row_count, readyCount: b.ready_count, errorCount: b.error_count, fromCore: b.core_source === 'core', uploadedBy: b.uploaded_by, uploadedAt: b.uploaded_at })),
  };
}
