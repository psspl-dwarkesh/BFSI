// The single path for mutations from server actions and route handlers: resolve the actor, take the demo-aware
// clock, run the domain function in one transaction (events and audit flushed with it), and turn rule failures
// into plain messages. Unexpected errors are logged and reported without detail.
import 'server-only';
import type { Actor } from './core/types.ts';
import { DomainError, readDb, withTx, type Ctx, type Db } from './db.ts';
import { now } from './clock.ts';
import { getActor } from './session.ts';
import { maybeTick } from './scheduler.ts';

export type ActionResult<T = unknown> = { ok: true; data: T; message?: string } | { ok: false; error: string; code: string };

export async function command<T>(name: string, fn: (ctx: Ctx) => Promise<T>, opts: { actor?: Actor | null; message?: string } = {}): Promise<ActionResult<T>> {
  const actor = opts.actor === undefined ? await getActor() : opts.actor;
  if (!actor) return { ok: false, error: 'Your session has ended. Sign in again.', code: 'unauthenticated' };
  try {
    const data = await withTx(actor, await now(), fn);
    return { ok: true, data, message: opts.message };
  } catch (error) {
    if (error instanceof DomainError) return { ok: false, error: error.message, code: error.code };
    console.error(`Command ${name} failed`, error);
    return { ok: false, error: 'Something went wrong on our side. Nothing was saved — try again in a moment.', code: 'internal' };
  }
}

/** Read helper for server components: the pooled connection plus the demo clock; lets the scheduler catch up. */
export async function read<T>(fn: (db: Db, at: Date) => Promise<T>): Promise<T> {
  await maybeTick();
  return fn(readDb(), await now());
}

export function formError(result: ActionResult): string | null {
  return result.ok ? null : result.error;
}
