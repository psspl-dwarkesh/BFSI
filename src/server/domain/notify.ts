// Communications (§6.11 proactive status messages, §7.3 consent, quiet hours, language, channel fallback).
// Every send is an immutable row in insure.communications, which also feeds the customer notification centre (C17).
//
// notifyParty decides inside the domain transaction (consent, template approval, language, channel) and records an
// external send as 'queued' next to its in-app copy. Nothing leaves the system until that transaction commits: the
// outbox dispatcher below then claims queued rows (`for update skip locked`), holds back renewal and marketing
// messages during the customer's quiet hours, sends through the configured provider, retries with backoff and falls
// back WhatsApp → SMS → email. Each channel attempt is its own row; status moves to sent / delivered / read / failed
// with the reason, and delivery receipts from the providers move it further.

import type { Ctx } from '../db.ts';
import { emit, readDb, withTx } from '../db.ts';
import { liveConfig, maybeLiveConfig, type MessageTemplate } from '../config.ts';
import { systemActor } from '../core/types.ts';
import { now } from '../clock.ts';
import { failureToggles, type FailureToggles } from '../adapters/index.ts';
import {
  MAX_ATTEMPTS, MAX_QUEUE_AGE_MS, anyOutboundConfigured, backoffMs, fallbackChain, isAllowed, messagingConfig, nextAvailable,
  nextDeliveryStatus, quietHoursDeferral, scrub, sendEmail, sendSms, sendWhatsApp, templateFor, toE164Digits,
  type DeliveryChannel, type DeliveryStatus, type MessagingConfig, type SendOutcome,
} from '../adapters/messaging.ts';

/** A template variable: one value for both languages, or `{ en, hi }` when the wording differs by language. */
type Vars = Record<string, string | number | null | undefined | { en: string; hi: string }>;

export const MESSAGING_ACTOR = systemActor('system:messaging', 'Message delivery');

function render(text: string, vars: Vars, lang: 'en' | 'hi' = 'en'): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    const v = vars[key];
    if (v === null || v === undefined) return '';
    return typeof v === 'object' ? v[lang] : String(v);
  });
}

const PURPOSE_FOR_CATEGORY: Record<MessageTemplate['category'], string | null> = {
  service: null,          // service updates on an active claim are part of the contract
  transactional: null,
  statutory: null,
  renewal: 'renewal_reminders',
  marketing: 'marketing',
};

export async function notifyParty(ctx: Ctx, input: {
  partyId: string;
  template: string;
  vars?: Vars;
  claimId?: string | null;
  renewalId?: string | null;
  recordRef?: string | null;
  channel?: 'whatsapp' | 'sms' | 'email' | 'app' | 'voice';
}): Promise<{ status: string; channel: string }> {
  const tpl = await maybeLiveConfig<MessageTemplate>('template', input.template, ctx.db);
  if (!tpl) return { status: 'skipped', channel: 'none' };
  // The party's preferences and its latest consent per purpose, in one round trip.
  const party = await ctx.db.one<{ language: 'en' | 'hi'; preferred_channel: string; marketing_opt_out: boolean; quiet_hours: { from: string; to: string }; consents: Array<{ purpose: string; action: string }> }>(
    `select p.language, p.preferred_channel, p.marketing_opt_out, p.quiet_hours,
            coalesce((select json_agg(json_build_object('purpose', c.purpose, 'action', c.action))
                        from (select distinct on (purpose) purpose, action from insure.consents where party_id = p.id order by purpose, id desc) c), '[]'::json) as consents
       from insure.parties p where p.id = $1`,
    [input.partyId],
  );
  const consents = party.consents;
  const granted = (purpose: string) => consents.find((c) => c.purpose === purpose)?.action === 'grant';
  const category = tpl.body.category;
  let status: 'sent' | 'suppressed' = 'sent';
  let suppressedReason: string | null = null;

  if (tpl.body.compliance !== 'approved') { status = 'suppressed'; suppressedReason = 'Template not approved by compliance'; }
  const purpose = PURPOSE_FOR_CATEGORY[category];
  if (status === 'sent' && purpose && !granted(purpose)) { status = 'suppressed'; suppressedReason = `No consent for ${purpose.replace('_', ' ')}`; }
  if (status === 'sent' && category === 'marketing' && party.marketing_opt_out) { status = 'suppressed'; suppressedReason = 'Customer opted out of offers'; }
  if (status === 'sent' && (category === 'marketing' || category === 'renewal') && input.renewalId) {
    const r = await ctx.db.maybe<{ reminders_suppressed: boolean; suppress_reason: string | null }>(
      'select reminders_suppressed, suppress_reason from insure.renewals where id = $1', [input.renewalId]);
    if (r?.reminders_suppressed && category === 'marketing') { status = 'suppressed'; suppressedReason = r.suppress_reason ?? 'Sales messages paused'; }
  }
  if (status === 'sent' && category === 'marketing') {
    const open = await ctx.db.maybe<{ n: number }>(
      "select count(*)::int as n from insure.grievances where party_id = $1 and status not in ('resolved','closed')", [input.partyId]);
    if ((open?.n ?? 0) > 0) { status = 'suppressed'; suppressedReason = 'Open complaint: no promotional messages (§7.10)'; }
  }
  if (status === 'sent' && purpose === null && category !== 'statutory' && consents.some((c) => c.purpose === 'claims_service' && c.action === 'withdraw')) {
    // Claim service consent withdrawn: in-app only.
    input.channel = 'app';
  }

  const whatsappAllowed = granted('whatsapp');
  const preferred = input.channel ?? (party.preferred_channel === 'whatsapp' && !whatsappAllowed ? 'sms' : party.preferred_channel);
  const channel = tpl.body.channels.includes(preferred as never) ? preferred : (tpl.body.channels[0] ?? 'app');
  const lang = party.language === 'hi' ? 'hi' : 'en';
  const text = tpl.body[lang];

  // An external send waits in the outbox until this transaction commits; the in-app copy is there at once.
  const external = status === 'sent' && channel !== 'app';
  const rowStatus: 'sent' | 'suppressed' | 'queued' = external ? 'queued' : status;
  await ctx.db.query(
    `insert into insure.communications(party_id, template_key, template_version, channel, language, subject, body, record_ref, claim_id, renewal_id, category, status, suppressed_reason, sent_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)${external ? `,
            ($1,$2,$3,'app',$5,$6,$7,$8,$9,$10,$11,'delivered',null,$14)` : ''}`,
    [input.partyId, input.template, tpl.version, channel, lang, render(text.subject, input.vars ?? {}, lang), render(text.body, input.vars ?? {}, lang),
      input.recordRef ?? null, input.claimId ?? null, input.renewalId ?? null, category, rowStatus, suppressedReason, ctx.now.toISOString()],
  );
  emit(ctx, status === 'sent' ? 'communication.sent' : 'communication.suppressed', { partyId: input.partyId, claimId: input.claimId, renewalId: input.renewalId, recordRef: input.recordRef }, { template: input.template, channel, reason: suppressedReason });
  if (external) requestDispatchAfterCommit(ctx);
  return { status: rowStatus, channel };
}

/** A policyholder opened their notifications: their in-app messages count as read. Only read_at changes (the trigger keeps the rest). */
export async function markAppMessagesRead(ctx: Ctx): Promise<number> {
  if (ctx.actor.kind !== 'user' || !ctx.actor.partyId) return 0;
  const rows = await ctx.db.query<{ id: string }>(
    "update insure.communications set read_at = $2 where party_id = $1 and channel = 'app' and read_at is null and status in ('sent','delivered') returning id",
    [ctx.actor.partyId, ctx.now.toISOString()]);
  return rows.length;
}

export async function notifyUser(ctx: Ctx, input: { userId: string; template: string; vars?: Vars; claimId?: string | null; recordRef?: string | null }) {
  const tpl = await liveConfig<MessageTemplate>('template', input.template, ctx.db).catch(() => null);
  const subject = tpl ? render(tpl.body.en.subject, input.vars ?? {}) : input.template;
  const body = tpl ? render(tpl.body.en.body, input.vars ?? {}) : JSON.stringify(input.vars ?? {});
  await ctx.db.query(
    `insert into insure.communications(user_id, template_key, template_version, channel, language, subject, body, record_ref, claim_id, category, status, sent_at)
     values ($1,$2,$3,'app','en',$4,$5,$6,$7,'service','delivered',$8)`,
    [input.userId, input.template, tpl?.version ?? 1, subject, body, input.recordRef ?? null, input.claimId ?? null, ctx.now.toISOString()],
  );
}

// ================================================================================================ outbox dispatch

const kicked = new WeakSet<object>();

/** Once per transaction: after it commits, deliver what it queued (after the response where Next.js allows it). */
function requestDispatchAfterCommit(ctx: Ctx) {
  if (kicked.has(ctx.after)) return;
  kicked.add(ctx.after);
  ctx.after.push(() => scheduleDispatch());
}

/**
 * Runs the dispatcher once the current response is sent (`after()` from next/server). Outside a request (scripts,
 * tests) or with no provider configured it does nothing; the `messaging.dispatch` scheduler job picks rows up.
 */
export async function scheduleDispatch(): Promise<void> {
  if (!anyOutboundConfigured(messagingConfig())) return;
  try {
    const { after } = await import('next/server');
    after(async () => { await dispatchOutbox({ limit: 25 }).catch((error) => console.error('Message dispatch failed', error)); });
  } catch {
    // no request scope: the scheduler job delivers it
  }
}

type OutboxRow = {
  id: string; party_id: string | null; user_id: string | null; channel: DeliveryChannel | 'app' | 'letter'; category: string;
  subject: string | null; body: string; language: string; template_key: string; attempts: number; queued_at: string;
  /** The lease this dispatcher holds (next_attempt_at as written when the row was claimed). */
  lease: string | null;
};

const OUTBOX_COLUMNS = 'c.id, c.party_id, c.user_id, c.channel, c.category, c.subject, c.body, c.language, c.template_key, c.attempts, c.queued_at::text, c.next_attempt_at::text as lease';
const LEASE = "interval '3 minutes'";

type Recipient = {
  mobile: string | null; email: string | null; language: 'en' | 'hi'; quiet_hours: { from?: string; to?: string } | null;
  wa_consent: string | null; last_inbound_at: string | null;
};

export type DispatchSummary = { claimed: number; sent: number; deferred: number; retrying: number; failed: number; fellBack: number; skipped?: string };

function isMissingMigration(error: unknown): boolean {
  const code = (error as { code?: string })?.code;
  return code === '42703' || code === '42P01';
}

let running: Promise<DispatchSummary> | null = null;

/**
 * Claims due rows and delivers them. Rows are leased for three minutes while a send is in flight, so two
 * dispatchers never send the same row and a crashed one is retried. Safe to call often.
 */
export async function dispatchOutbox(opts: { limit?: number } = {}): Promise<DispatchSummary> {
  if (running) return running;
  running = runDispatch(opts.limit ?? 50).finally(() => { running = null; });
  return running;
}

async function runDispatch(limit: number): Promise<DispatchSummary> {
  const summary: DispatchSummary = { claimed: 0, sent: 0, deferred: 0, retrying: 0, failed: 0, fellBack: 0 };
  const db = readDb();
  let rows: OutboxRow[];
  try {
    rows = await db.query<OutboxRow>(
      `update insure.communications c set next_attempt_at = now() + ${LEASE}
        where c.id = any(array(
          select id from insure.communications
           where status = 'queued' and channel not in ('app', 'letter') and (next_attempt_at is null or next_attempt_at <= now())
           order by queued_at limit $1 for update skip locked))
        returning ${OUTBOX_COLUMNS}`, [limit]);
  } catch (error) {
    if (isMissingMigration(error)) return { ...summary, skipped: 'Apply migration 20261206000200_messaging.sql to start delivery' };
    throw error;
  }
  summary.claimed = rows.length;
  if (!rows.length) return summary;
  const cfg = messagingConfig();
  const toggles = await failureToggles(db);
  const work = [...rows];
  while (work.length) {
    const row = work.shift()!;
    try {
      const out = await deliverOne(row, cfg, toggles);
      if (!out) continue; // the lease ran out and another dispatcher took the row
      summary[out.result] += 1;
      if (out.fallback) { summary.fellBack += 1; work.push(out.fallback); }
    } catch (error) {
      // Leave the lease to expire: the row is retried on a later run.
      console.error(`Message ${row.id} could not be processed`, error instanceof Error ? error.message : error);
    }
  }
  return summary;
}

async function recipientFor(partyId: string): Promise<Recipient | null> {
  return readDb().maybe<Recipient>(
    `select p.mobile, p.email, p.language, p.quiet_hours,
            (select c.action from insure.consents c where c.party_id = p.id and c.purpose = 'whatsapp' order by c.id desc limit 1) as wa_consent,
            (select max(s.last_inbound_at)::text from insure.whatsapp_sessions s where s.party_id = p.id) as last_inbound_at
       from insure.parties p where p.id = $1`, [partyId]);
}

const CHANNEL_NAME: Record<string, string> = { whatsapp: 'WhatsApp', sms: 'SMS', email: 'Email', voice: 'Voice' };

function insideSessionWindow(r: Recipient): boolean {
  return Boolean(r.last_inbound_at && Date.parse(r.last_inbound_at) > Date.now() - 24 * 60 * 60_000);
}

/** Why this channel cannot take the message right now, or null when it can. */
function unavailableReason(channel: DeliveryChannel, r: Recipient, cfg: MessagingConfig, toggles: FailureToggles, templateKey: string): string | null {
  const name = CHANNEL_NAME[channel] ?? channel;
  if (channel === 'voice') return 'Voice calls are not connected';
  if (channel === 'whatsapp') {
    if (!cfg.whatsapp) return `${name} is not configured`;
    if (toggles.whatsapp_down) return `${name} is switched off (whatsapp_down)`;
    if (r.wa_consent !== 'grant') return 'No WhatsApp consent on file';
    const to = toE164Digits(r.mobile, cfg.countryCode);
    if (!to) return 'No mobile number on file';
    if (!isAllowed(cfg, to)) return 'Recipient is not on the delivery allowlist';
    if (!insideSessionWindow(r) && !templateFor(cfg.whatsapp.templates, templateKey)) return 'No approved WhatsApp template for this message outside the 24-hour window';
    return null;
  }
  if (channel === 'sms') {
    if (!cfg.sms) return `${name} is not configured`;
    const to = toE164Digits(r.mobile, cfg.countryCode);
    if (!to) return 'No mobile number on file';
    if (!isAllowed(cfg, to)) return 'Recipient is not on the delivery allowlist';
    return null;
  }
  if (!cfg.email) return `${name} is not configured`;
  if (!r.email || !r.email.includes('@')) return 'No email address on file';
  if (!isAllowed(cfg, r.email)) return 'Recipient is not on the delivery allowlist';
  return null;
}

async function send(row: OutboxRow, r: Recipient, cfg: MessagingConfig): Promise<SendOutcome> {
  const lang = row.language === 'hi' ? 'hi' : 'en';
  if (row.channel === 'whatsapp' && cfg.whatsapp) {
    const to = toE164Digits(r.mobile, cfg.countryCode)!;
    const text = row.subject ? `*${row.subject}*\n${row.body}` : row.body;
    if (insideSessionWindow(r)) return sendWhatsApp(cfg.whatsapp, { to, text });
    const template = templateFor(cfg.whatsapp.templates, row.template_key)!;
    return sendWhatsApp(cfg.whatsapp, { to, template, lang, param: row.body });
  }
  if (row.channel === 'sms' && cfg.sms) {
    const to = toE164Digits(r.mobile, cfg.countryCode)!;
    const statusCallback = cfg.sms.provider === 'twilio' && cfg.baseUrl ? `${cfg.baseUrl}/api/messaging/twilio/status` : null;
    return sendSms(cfg.sms, { to, body: row.body, statusCallback });
  }
  if (row.channel === 'email' && cfg.email && r.email) {
    const subject = row.subject?.trim() || (lang === 'hi' ? 'अभय इंश्योरेंस से सूचना' : 'An update from Abhaya Insurance');
    return sendEmail(cfg.email, { to: r.email, subject, text: row.body, idempotencyKey: row.id });
  }
  return { ok: false, provider: 'none', retryable: false, error: `${CHANNEL_NAME[row.channel] ?? row.channel} is not configured` };
}

type DeliverResult = { result: 'sent' | 'deferred' | 'retrying' | 'failed'; fallback?: OutboxRow };

async function deliverOne(row: OutboxRow, cfg: MessagingConfig, toggles: FailureToggles): Promise<DeliverResult | null> {
  const db = readDb();
  // A batch is worked through one send at a time, so a late row's lease may have run out and another dispatcher
  // may have claimed it. Renew the lease only if it is still ours; otherwise leave the row to that dispatcher.
  const renewed = await db.maybe<{ id: string }>(
    `update insure.communications set next_attempt_at = now() + ${LEASE}
      where id = $1 and status = 'queued' and next_attempt_at is not distinct from $2::timestamptz returning id`, [row.id, row.lease]);
  if (!renewed) return null;
  if (Date.parse(row.queued_at) < Date.now() - MAX_QUEUE_AGE_MS) {
    await failAndFallBack(row, null, cfg, toggles, 'Not delivered within 72 hours', false);
    return { result: 'failed' };
  }
  const r = row.party_id ? await recipientFor(row.party_id) : null;
  if (!r) {
    await failAndFallBack(row, null, cfg, toggles, 'No recipient on file', false);
    return { result: 'failed' };
  }
  const deferUntil = quietHoursDeferral(new Date(), r.quiet_hours, row.category);
  if (deferUntil) {
    await db.query("update insure.communications set next_attempt_at = $2, last_error = 'Held for the customer''s quiet hours' where id = $1 and status = 'queued'", [row.id, deferUntil.toISOString()]);
    return { result: 'deferred' };
  }
  const channel = row.channel as DeliveryChannel;
  const blocked = unavailableReason(channel, r, cfg, toggles, row.template_key);
  if (blocked) {
    const fallback = await failAndFallBack(row, r, cfg, toggles, blocked, true);
    return { result: 'failed', fallback: fallback ?? undefined };
  }
  const outcome = await send(row, r, cfg);
  const attempts = row.attempts + 1;
  if (outcome.ok) {
    await db.query(
      `update insure.communications set status = 'sent', provider = $2, provider_message_id = $3, attempts = $4, next_attempt_at = null, last_error = null
        where id = $1 and status = 'queued'`, [row.id, outcome.provider, outcome.providerMessageId, attempts]);
    return { result: 'sent' };
  }
  if (outcome.retryable && attempts < MAX_ATTEMPTS) {
    await db.query(
      `update insure.communications set attempts = $2, next_attempt_at = now() + ($3::int * interval '1 millisecond'), provider = $4, last_error = $5
        where id = $1 and status = 'queued'`, [row.id, attempts, backoffMs(attempts), outcome.provider, outcome.error]);
    return { result: 'retrying' };
  }
  await db.query('update insure.communications set attempts = $2, provider = $3 where id = $1', [row.id, attempts, outcome.provider]);
  const fallback = await failAndFallBack(row, r, cfg, toggles, attempts >= MAX_ATTEMPTS && outcome.retryable ? `${outcome.error}; gave up after ${attempts} attempts` : outcome.error, true);
  return { result: 'failed', fallback: fallback ?? undefined };
}

/**
 * Marks a row failed with its reason and, when allowed, queues the same message on the next channel that can take
 * it. The new row keeps the original sent_at (one logical send) and points back through fallback_of.
 */
async function failAndFallBack(row: Pick<OutboxRow, 'id' | 'party_id' | 'channel' | 'template_key'>, r: Recipient | null, cfg: MessagingConfig, toggles: FailureToggles, reason: string, allowFallback: boolean, leased = true): Promise<OutboxRow | null> {
  const next = allowFallback && r
    ? nextAvailable(fallbackChain(row.channel), row.channel as DeliveryChannel, (c) => unavailableReason(c, r, cfg, toggles, row.template_key))
    : { channel: null, skipped: [] };
  const detail = [reason, ...next.skipped.map((s) => `${CHANNEL_NAME[s.channel] ?? s.channel}: ${s.reason}`)].join('; ');
  return withTx(MESSAGING_ACTOR, await now(), async (ctx) => {
    await ctx.db.query(
      `update insure.communications set status = 'failed', next_attempt_at = null, last_error = $2
        where id = $1 and status in ('queued', 'sent')`, [row.id, scrub(detail, 500)]);
    let fallback: OutboxRow | null = null;
    if (next.channel) {
      fallback = await ctx.db.maybe<OutboxRow>(
        `insert into insure.communications(party_id, user_id, template_key, template_version, channel, language, subject, body, record_ref, claim_id, renewal_id,
                                           category, status, sent_at, fallback_of, next_attempt_at)
         select o.party_id, o.user_id, o.template_key, o.template_version, $2, o.language, o.subject, o.body, o.record_ref, o.claim_id, o.renewal_id,
                o.category, 'queued', o.sent_at, o.id, case when $3 then now() + ${LEASE} else null end
           from insure.communications o
          where o.id = $1 and not exists (select 1 from insure.communications f where f.fallback_of = o.id)
         returning id, party_id, user_id, channel, category, subject, body, language, template_key, attempts, queued_at::text, next_attempt_at::text as lease`,
        [row.id, next.channel, leased]);
    }
    emit(ctx, fallback ? 'communication.fallback' : 'communication.failed', { partyId: row.party_id },
      { communicationId: row.id, channel: row.channel, next: fallback?.channel ?? null, reason: scrub(reason, 200) });
    return fallback;
  });
}

// ================================================================================================ delivery receipts

/**
 * Applies a provider receipt to the row it belongs to. Status only moves forward; a failure on a message that had
 * not yet been delivered queues the next channel (except chat replies, which belong to the WhatsApp conversation).
 */
export async function applyDeliveryReceipt(input: { provider: string; providerMessageId: string; status: DeliveryStatus | null; error?: string | null }): Promise<'updated' | 'ignored' | 'unknown'> {
  if (!input.status || !input.providerMessageId) return 'ignored';
  const db = readDb();
  let row: { id: string; status: string; party_id: string | null; channel: DeliveryChannel; template_key: string } | null;
  try {
    row = await db.maybe(
      'select id, status, party_id, channel, template_key from insure.communications where provider = $1 and provider_message_id = $2',
      [input.provider, input.providerMessageId]);
  } catch (error) {
    if (isMissingMigration(error)) return 'unknown';
    throw error;
  }
  if (!row) return 'unknown';
  const next = nextDeliveryStatus(row.status, input.status);
  if (!next) return 'ignored';
  const at = (await now()).toISOString();
  const updated = await db.maybe<{ id: string }>(
    `update insure.communications
        set status = $3,
            delivered_at = case when $3 in ('delivered', 'read') then coalesce(delivered_at, $4::timestamptz) else delivered_at end,
            read_at = case when $3 = 'read' then coalesce(read_at, $4::timestamptz) else read_at end,
            last_error = case when $3 = 'failed' then $5 else last_error end
      where id = $1 and status = $2 returning id`,
    [row.id, row.status, next, at, input.error ? scrub(input.error) : 'Provider reported the message as not delivered']);
  if (!updated) return 'ignored';
  if (next === 'failed' && !row.template_key.startsWith('whatsapp.') && row.party_id) {
    const cfg = messagingConfig();
    const [r, toggles] = await Promise.all([recipientFor(row.party_id), failureToggles(db)]);
    const fallback = await failAndFallBack(row, r, cfg, toggles, input.error ? scrub(input.error) : 'Provider reported the message as not delivered', true, false);
    if (fallback) await scheduleDispatch();
  }
  return 'updated';
}
