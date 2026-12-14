// Admin changes that wait for the operations manager: configuration the admin wrote and tested, and roles the admin
// granted. The manager is the second person (maker-checker), so nothing the manager wrote or proposed shows here.
import 'server-only';
import type { Role, UserActor } from '../core/types.ts';
import type { ConfigKind } from '../config.ts';
import type { Db } from '../db.ts';

export type AdminConfigApproval = {
  id: string; kind: ConfigKind; key: string; version: number; reason: string | null; author: string;
  createdAt: string; testSummary: string | null; emergency: boolean;
};

export type AdminRoleApproval = {
  id: string; role: Role; person: string; personTitle: string | null; proposedBy: string; proposedAt: string; expiresAt: string | null;
};

export async function adminApprovalsFor(db: Db, actor: UserActor): Promise<{ configs: AdminConfigApproval[]; roles: AdminRoleApproval[] }> {
  if (!actor.roles.includes('claims_manager')) return { configs: [], roles: [] };
  const [configs, roles] = await Promise.all([
    db.query<{ id: string; kind: ConfigKind; key: string; version: number; reason: string | null; author: string; created_at: string; test_summary: string | null; emergency: boolean }>(
      `select ci.id, ci.kind, ci.key, ci.version, ci.reason, coalesce(u.display_name, ci.author) as author, ci.created_at::text as created_at,
              ci.test_report->>'summary' as test_summary, ci.emergency
         from insure.config_items ci left join insure.users u on u.id::text = ci.author
        where ci.state = 'tested' and ci.author <> $1::text
        order by ci.created_at`, [actor.id]),
    db.query<{ id: string; role: Role; person: string; person_title: string | null; proposed_by: string; granted_at: string; expires_at: string | null }>(
      `select ra.id, ra.role, u.display_name as person, u.title as person_title, g.display_name as proposed_by,
              ra.granted_at::text as granted_at, ra.expires_at::text as expires_at
         from insure.role_assignments ra
         join insure.users u on u.id = ra.user_id
         join insure.users g on g.id::text = ra.granted_by
        where ra.status = 'pending_approval' and g.kind = 'admin' and ra.granted_by <> $1::text and ra.user_id::text <> $1::text
        order by ra.granted_at`, [actor.id]),
  ]);
  return {
    configs: configs.map((c) => ({ id: c.id, kind: c.kind, key: c.key, version: c.version, reason: c.reason, author: c.author, createdAt: c.created_at, testSummary: c.test_summary, emergency: c.emergency })),
    roles: roles.map((r) => ({ id: r.id, role: r.role, person: r.person, personTitle: r.person_title, proposedBy: r.proposed_by, proposedAt: r.granted_at, expiresAt: r.expires_at })),
  };
}
