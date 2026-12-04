// Scheduler entry point for Vercel Cron (and manual runs): every time-driven job in one tick (§12.1 clocks).
// Protected by CRON_SECRET when it is set; Vercel sends it as a bearer token.
import { tick } from '@/server/scheduler';
import { databaseConfigured } from '@/server/db';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get('authorization') !== `Bearer ${secret}`) {
    return Response.json({ error: 'unauthorised' }, { status: 401 });
  }
  if (!databaseConfigured()) return Response.json({ error: 'database not configured' }, { status: 503 });
  const results = await tick();
  const failed = results.filter((r) => !r.ok).length;
  return Response.json({ ranAt: new Date().toISOString(), jobs: results.length, failed, results }, { status: failed ? 207 : 200, headers: { 'Cache-Control': 'no-store' } });
}
