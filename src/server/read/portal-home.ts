import 'server-only';
import type { ClaimStatus, Line, RenewalStatus, UserActor } from '../core/types.ts';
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

export async function partnerHome(db: Db, actor: UserActor, at: Date) {
  const [claims, announcements, renewals] = await Promise.all([
    homeClaims(db, actor, at),
    db.query<{ id: string; title: string; body: string }>(
      `select id, title, body from insure.announcements
        where published_at <= $1::timestamptz and (audience = 'all_partners' or audience = (
          select type from insure.partners where id = $2::uuid
        ))
        order by published_at desc, id limit 5`, [at.toISOString(), actor.partnerId],
    ),
    actor.roles.includes('agent') ? db.query<{ number: string; dueDate: string; status: RenewalStatus }>(
      `select r.renewal_no as number, r.due_date::text as "dueDate", r.status
         from insure.renewals r join insure.policies p on p.id = r.policy_id
        where p.agent_user_id = $1::uuid
          and r.status not in ('declined', 'issued', 'lapsed', 'lost', 'ported_out', 'cancelled')
        order by r.due_date, r.renewal_no limit 10`, [actor.id],
    ) : null,
  ]);
  return { claims, announcements, renewals };
}

export function adminHomeTasks(db: Db, actor: UserActor) {
  return db.query<{ id: string; title: string; dueAt: string | null; status: 'open' | 'in_progress' }>(
    `select id, title, due_at::text as "dueAt", status from insure.tasks
      where status in ('open', 'in_progress')
        and (assignee_id = $1::uuid or (assignee_id is null and queue_role = any($2::text[])))
      order by due_at nulls last, priority, id limit 20`, [actor.id, actor.roles],
  );
}
