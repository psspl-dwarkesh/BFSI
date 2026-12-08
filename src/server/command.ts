// The single path for mutations from server actions and route handlers: resolve the actor, take the demo-aware
// clock, run the domain function in one transaction (events and audit flushed with it), and turn rule failures
// into plain messages. Unexpected errors are logged and reported without detail.
import 'server-only';
import { after } from 'next/server';
import type { Actor } from './core/types.ts';
import { DomainError, readDb, withTx, type Ctx, type Db } from './db.ts';
import { now } from './clock.ts';
import { getActor } from './session.ts';
import { maybeTick } from './scheduler.ts';
import { getLocale } from '@/i18n';

export type ActionResult<T = unknown> = { ok: true; data: T; message?: string } | { ok: false; error: string; code: string };

const SESSION_ENDED = { en: 'Your session has ended. Sign in again.', hi: 'आपका सत्र समाप्त हो गया है। फिर से साइन इन करें।' };
const INTERNAL = { en: 'Something went wrong on our side. Nothing was saved. Try again in a moment.', hi: 'हमारी ओर से कुछ गड़बड़ हुई। कुछ भी सेव नहीं हुआ। थोड़ी देर में फिर कोशिश करें।' };

/** Whether the visitor chose Hindi (the `lang` cookie). Outside a request, as in jobs and tests, English. */
async function prefersHindi(): Promise<boolean> {
  try {
    return (await getLocale()) === 'hi';
  } catch {
    return false;
  }
}

/**
 * The visitor's language for messages a server action writes itself:
 * `const say = await wording(); return say('Choose a file to upload.', 'अपलोड करने के लिए फ़ाइल चुनें।')`.
 */
export async function wording(): Promise<(en: string, hi: string) => string> {
  const hi = await prefersHindi();
  return (en, hiText) => (hi ? hiText : en);
}

export async function command<T>(name: string, fn: (ctx: Ctx) => Promise<T>, opts: { actor?: Actor | null; message?: string } = {}): Promise<ActionResult<T>> {
  // The session and the clock are independent lookups: resolve them together.
  const clock = now();
  clock.catch(() => undefined); // awaited inside the try below
  const actor = opts.actor === undefined ? await getActor() : opts.actor;
  if (!actor) return { ok: false, error: (await prefersHindi()) ? SESSION_ENDED.hi : SESSION_ENDED.en, code: 'unauthenticated' };
  try {
    const data = await withTx(actor, await clock, fn);
    return { ok: true, data, message: opts.message };
  } catch (error) {
    const hi = await prefersHindi();
    // Customer-facing errors carry Hindi; staff-only ones fall back to English.
    if (error instanceof DomainError) return { ok: false, error: hi && error.hi ? error.hi : error.message, code: error.code };
    console.error(`Command ${name} failed`, error);
    return { ok: false, error: hi ? INTERNAL.hi : INTERNAL.en, code: 'internal' };
  }
}

/**
 * Read helper for server components: the pooled connection plus the demo clock. The scheduler's lazy catch-up
 * runs after the response is sent, so a page never waits for the time-driven jobs.
 */
export async function read<T>(fn: (db: Db, at: Date) => Promise<T>): Promise<T> {
  try {
    after(maybeTick);
  } catch {
    void maybeTick(); // outside a request scope there is no response to wait for
  }
  return fn(readDb(), await now());
}

export function formError(result: ActionResult): string | null {
  return result.ok ? null : result.error;
}
