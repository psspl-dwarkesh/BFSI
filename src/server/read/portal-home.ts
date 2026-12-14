import 'server-only';
import type { ClaimStatus, Line, UserActor } from '../core/types.ts';
import type { Db } from '../db.ts';
import { claimScope } from '../policy.ts';

export type HomeClaim = {
  number: string;
  line: Line;
  status: ClaimStatus;
  startedAt: string | null;
  dueAt: string | null;
  pausedAt: string | null;
};

export function homeClaims(db: Db, actor: UserActor, at: Date) {
  const scope = claimScope(actor, 3, at.toISOString());
  return db.query<HomeClaim>(
    `select c.claim_no as number, c.line, c.status, c.sla_started_at::text as "startedAt",
            c.sla_due_at::text as "dueAt", c.sla_paused_at::text as "pausedAt"
       from insure.claims c
       join insure.policies p on p.id = c.policy_id
       join insure.parties py on py.id = p.party_id
      where ${scope.sql}
        and c.claim_no is not null
        and c.status not in ('draft', 'closed', 'closed_awaiting_documents', 'paid', 'rejected', 'withdrawn')
        and ($1::boolean or c.assigned_to = $2::uuid or exists (
          select 1 from insure.tasks t
           where t.record_type = 'claim' and t.record_id = c.id
             and t.assignee_id = $2::uuid and t.status in ('open', 'in_progress')
        ))
      order by case when c.sla_paused_at is null then c.sla_due_at end nulls last, c.claim_no
      limit 20`,
    [actor.userKind === 'partner', actor.id, ...scope.params],
  );
}

/**
 * The partner home's claim queue. Announcements come from partnerOverview (one query, shown in the side rail) and
 * an agent's upcoming renewals live on /p/worklist, so neither is read here.
 */
export async function partnerHome(db: Db, actor: UserActor, at: Date) {
  return { claims: await homeClaims(db, actor, at) };
}

export function adminHomeTasks(db: Db, actor: UserActor) {
  return db.query<{ id: string; title: string; dueAt: string | null; status: 'open' | 'in_progress' }>(
    `select id, title, due_at::text as "dueAt", status from insure.tasks
      where status in ('open', 'in_progress')
        and (assignee_id = $1::uuid or (assignee_id is null and queue_role = any($2::text[])))
      order by due_at nulls last, priority, id limit 20`, [actor.id, actor.roles],
  );
}
