// Delivers queued WhatsApp, SMS and email messages now. For a cron that runs more often than the full scheduler tick
// (the tick also runs this as its messaging.dispatch job). Protected by CRON_SECRET when it is set, like /api/cron/tick.
import { dispatchOutbox } from '@/server/domain/notify';
import { databaseConfigured } from '@/server/db';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get('authorization') !== `Bearer ${secret}`) {
    return Response.json({ error: 'unauthorised' }, { status: 401 });
  }
  if (!databaseConfigured()) return Response.json({ error: 'database not configured' }, { status: 503 });
  const summary = await dispatchOutbox({ limit: 100 });
  return Response.json({ ranAt: new Date().toISOString(), ...summary }, { headers: { 'Cache-Control': 'no-store' } });
}
