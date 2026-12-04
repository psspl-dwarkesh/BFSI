// Read model for the "Messaging channels" panel: which providers are configured (never their secrets), the last
// 24 hours of outbound messages by channel and the outbox depth. Works before the messaging migration is applied
// (it then reports that delivery is waiting for it).
import type { Db } from '@/server/db';
import { failureToggles } from '@/server/adapters';
import { channelSummary, messagingConfig, type ChannelSummary } from '@/server/adapters/messaging';

export type ChannelHealth = ChannelSummary & { paused: boolean; sent: number; delivered: number; failed: number; queued: number };
export type MessagingHealth = {
  channels: ChannelHealth[];
  queueDepth: number;
  waiting: number;
  oldestQueuedAt: string | null;
  inbound24h: number | null;
  allowlist: boolean;
  publicUrl: boolean;
  migrationPending: boolean;
};

type Stat = { channel: string; sent: number; delivered: number; failed: number; queued: number };

function missingMigration(error: unknown): boolean {
  const code = (error as { code?: string })?.code;
  return code === '42703' || code === '42P01';
}

export async function messagingHealth(db: Db): Promise<MessagingHealth> {
  const cfg = messagingConfig();
  const toggles = await failureToggles(db);
  let stats: Stat[];
  let queue: { depth: number; waiting: number; oldest: string | null };
  let inbound: number | null = null;
  let migrationPending = false;
  try {
    const [s, q, i] = await Promise.all([
      db.query<Stat>(
        `select channel,
                count(*) filter (where status in ('sent', 'delivered', 'read'))::int as sent,
                count(*) filter (where status in ('delivered', 'read'))::int as delivered,
                count(*) filter (where status = 'failed')::int as failed,
                count(*) filter (where status = 'queued')::int as queued
           from insure.communications
          where channel in ('whatsapp', 'sms', 'email') and queued_at > now() - interval '24 hours'
          group by channel`),
      db.one<{ depth: number; waiting: number; oldest: string | null }>(
        `select count(*)::int as depth, count(*) filter (where next_attempt_at > now())::int as waiting, min(queued_at)::text as oldest
           from insure.communications where status = 'queued' and channel not in ('app', 'letter')`),
      db.one<{ n: number }>("select count(*)::int as n from insure.whatsapp_inbound where received_at > now() - interval '24 hours'"),
    ]);
    stats = s; queue = q; inbound = i.n;
  } catch (error) {
    if (!missingMigration(error)) throw error;
    migrationPending = true;
    [stats, queue] = await Promise.all([
      db.query<Stat>(
        `select channel,
                count(*) filter (where status in ('sent', 'delivered', 'read'))::int as sent,
                count(*) filter (where status in ('delivered', 'read'))::int as delivered,
                count(*) filter (where status = 'failed')::int as failed,
                count(*) filter (where status = 'queued')::int as queued
           from insure.communications
          where channel in ('whatsapp', 'sms', 'email') and sent_at > insure.now() - interval '24 hours'
          group by channel`),
      db.one<{ depth: number; waiting: number; oldest: string | null }>(
        `select count(*)::int as depth, 0 as waiting, min(sent_at)::text as oldest
           from insure.communications where status = 'queued' and channel not in ('app', 'letter')`),
    ]);
  }
  const byChannel = new Map(stats.map((s) => [s.channel, s]));
  return {
    channels: channelSummary(cfg).map((c) => {
      const s = byChannel.get(c.channel);
      return { ...c, paused: c.channel === 'whatsapp' && Boolean(toggles.whatsapp_down), sent: s?.sent ?? 0, delivered: s?.delivered ?? 0, failed: s?.failed ?? 0, queued: s?.queued ?? 0 };
    }),
    queueDepth: queue.depth,
    waiting: queue.waiting,
    oldestQueuedAt: queue.oldest,
    inbound24h: inbound,
    allowlist: Boolean(cfg.allowlist),
    publicUrl: Boolean(cfg.baseUrl),
    migrationPending,
  };
}
