// Tasks drive every queue (O1, P1): each hand-off ends in a named queue with a deadline (§19.5).
import type { Ctx } from '../db.ts';

export async function createTask(ctx: Ctx, t: {
  type: string; title: string; recordType: string; recordId?: string | null; recordRef?: string | null;
  assigneeId?: string | null; queueRole?: string | null; dueAt?: Date | null; priority?: number; payload?: unknown;
}): Promise<string> {
  const existing = await ctx.db.maybe<{ id: string }>(
    `select id from insure.tasks where type = $1 and record_id is not distinct from $2 and status in ('open','in_progress')
       and assignee_id is not distinct from $3 and queue_role is not distinct from $4`,
    [t.type, t.recordId ?? null, t.assigneeId ?? null, t.queueRole ?? null],
  );
  if (existing) return existing.id;
  const row = await ctx.db.one<{ id: string }>(
    `insert into insure.tasks(type, title, record_type, record_id, record_ref, assignee_id, queue_role, due_at, priority, created_by, created_at, payload)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`,
    [t.type, t.title, t.recordType, t.recordId ?? null, t.recordRef ?? null, t.assigneeId ?? null, t.queueRole ?? null,
      t.dueAt?.toISOString() ?? null, t.priority ?? 3, ctx.actor.id, ctx.now.toISOString(), JSON.stringify(t.payload ?? {})],
  );
  return row.id;
}

export async function completeTasks(ctx: Ctx, recordId: string, types: string[]) {
  await ctx.db.query(
    `update insure.tasks set status = 'done', completed_at = $3 where record_id = $1 and type = any($2::text[]) and status in ('open','in_progress')`,
    [recordId, types, ctx.now.toISOString()],
  );
}
