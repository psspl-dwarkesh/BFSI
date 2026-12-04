// Outbound message providers (§6.11, §7.3) and the pure rules around them: which channels are configured, the
// fallback order, quiet hours, retry backoff, delivery-receipt status moves and webhook signature checks.
// Plain TypeScript over fetch and node:crypto (no SDKs), importable from route handlers, the scheduler and tests.
//
// A provider is enabled only when its environment variables are set. Nothing here logs tokens, full phone
// numbers or email addresses: errors carry masked text only.

import { createHmac, timingSafeEqual } from 'node:crypto';

// ------------------------------------------------------------------------------------------------ configuration

export type Lang = 'en' | 'hi';
export type ExternalChannel = 'whatsapp' | 'sms' | 'email';
export type DeliveryChannel = ExternalChannel | 'voice';

export type TemplateRef = { name: string; language: Record<Lang, string> };
export type TemplateMap = Record<string, TemplateRef>;

export type WhatsAppConfig = {
  token: string;
  phoneNumberId: string;
  apiVersion: string;
  appSecret: string | null;
  verifyToken: string | null;
  templates: TemplateMap;
};
export type SmsConfig =
  | { provider: 'twilio'; accountSid: string; authToken: string; from: string }
  | { provider: 'msg91'; authKey: string; templateId: string; sender: string | null; bodyVar: string };
export type EmailConfig = { provider: 'resend'; apiKey: string; from: string; webhookSecret: string | null };

export type MessagingConfig = {
  whatsapp: WhatsAppConfig | null;
  sms: SmsConfig | null;
  email: EmailConfig | null;
  /** When set, only these recipients get external messages (staging safety). Numbers as E.164 digits, emails lower-case. */
  allowlist: Set<string> | null;
  /** Public origin used for links in replies and provider callbacks, without a trailing slash. */
  baseUrl: string | null;
  countryCode: string;
};

type Env = Record<string, string | undefined>;

const val = (env: Env, key: string): string | null => {
  const v = env[key]?.trim();
  return v ? v : null;
};

export function parseTemplateMap(raw: string | null | undefined): TemplateMap {
  if (!raw) return {};
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return {}; }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  const out: TemplateMap = {};
  for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (typeof value === 'string' && value.trim()) {
      out[key] = { name: value.trim(), language: { en: 'en', hi: 'hi' } };
    } else if (value && typeof value === 'object' && typeof (value as { name?: unknown }).name === 'string') {
      const v = value as { name: string; language?: unknown };
      const lang = v.language;
      const language: Record<Lang, string> = typeof lang === 'string'
        ? { en: lang, hi: lang }
        : lang && typeof lang === 'object'
          ? { en: String((lang as Record<string, unknown>).en ?? 'en'), hi: String((lang as Record<string, unknown>).hi ?? (lang as Record<string, unknown>).en ?? 'hi') }
          : { en: 'en', hi: 'hi' };
      out[key] = { name: v.name.trim(), language };
    }
  }
  return out;
}

/** The approved business-initiated template for a message key, or the catch-all `*` entry. */
export function templateFor(map: TemplateMap, templateKey: string): TemplateRef | null {
  return map[templateKey] ?? map['*'] ?? null;
}

export function messagingConfig(env: Env = process.env): MessagingConfig {
  const countryCode = (val(env, 'MESSAGING_COUNTRY_CODE') ?? '91').replace(/\D/g, '') || '91';

  const waToken = val(env, 'WHATSAPP_TOKEN');
  const waPhone = val(env, 'WHATSAPP_PHONE_NUMBER_ID');
  const whatsapp: WhatsAppConfig | null = waToken && waPhone ? {
    token: waToken,
    phoneNumberId: waPhone,
    apiVersion: val(env, 'WHATSAPP_API_VERSION') ?? 'v23.0',
    appSecret: val(env, 'WHATSAPP_APP_SECRET'),
    verifyToken: val(env, 'WHATSAPP_VERIFY_TOKEN'),
    templates: parseTemplateMap(val(env, 'WHATSAPP_TEMPLATE_MAP')),
  } : null;

  let sms: SmsConfig | null = null;
  const sid = val(env, 'TWILIO_ACCOUNT_SID');
  const twToken = val(env, 'TWILIO_AUTH_TOKEN');
  const twFrom = val(env, 'TWILIO_FROM');
  const m91Key = val(env, 'MSG91_AUTH_KEY');
  const m91Template = val(env, 'MSG91_TEMPLATE_ID');
  if (sid && twToken && twFrom) sms = { provider: 'twilio', accountSid: sid, authToken: twToken, from: twFrom };
  else if (m91Key && m91Template) sms = { provider: 'msg91', authKey: m91Key, templateId: m91Template, sender: val(env, 'MSG91_SENDER'), bodyVar: val(env, 'MSG91_BODY_VAR') ?? 'body' };

  const resendKey = val(env, 'RESEND_API_KEY');
  const mailFrom = val(env, 'MAIL_FROM');
  const email: EmailConfig | null = resendKey && mailFrom ? { provider: 'resend', apiKey: resendKey, from: mailFrom, webhookSecret: val(env, 'RESEND_WEBHOOK_SECRET') } : null;

  const allowRaw = val(env, 'MESSAGING_ALLOWLIST');
  const allowlist = allowRaw
    ? new Set(allowRaw.split(',').map((s) => s.trim()).filter(Boolean).map((s) => (s.includes('@') ? s.toLowerCase() : toE164Digits(s, countryCode) ?? s)))
    : null;

  const explicit = val(env, 'PUBLIC_APP_URL');
  const vercel = val(env, 'VERCEL_PROJECT_PRODUCTION_URL');
  const baseUrl = (explicit ?? (vercel ? `https://${vercel}` : null))?.replace(/\/+$/, '') ?? null;

  return { whatsapp, sms, email, allowlist, baseUrl, countryCode };
}

export function anyOutboundConfigured(cfg: MessagingConfig): boolean {
  return Boolean(cfg.whatsapp || cfg.sms || cfg.email);
}

export type ChannelSummary = { channel: ExternalChannel; configured: boolean; provider: string | null; inbound: boolean | null; receipts: boolean };

/** What the admin health page shows: configured or not and which provider. Never any secret or sender value. */
export function channelSummary(cfg: MessagingConfig): ChannelSummary[] {
  return [
    { channel: 'whatsapp', configured: Boolean(cfg.whatsapp), provider: cfg.whatsapp ? 'Meta WhatsApp Cloud API' : null, inbound: Boolean(cfg.whatsapp?.appSecret && cfg.whatsapp?.verifyToken), receipts: Boolean(cfg.whatsapp?.appSecret) },
    { channel: 'sms', configured: Boolean(cfg.sms), provider: cfg.sms ? (cfg.sms.provider === 'twilio' ? 'Twilio' : 'MSG91') : null, inbound: null, receipts: cfg.sms?.provider === 'twilio' && Boolean(cfg.baseUrl) },
    { channel: 'email', configured: Boolean(cfg.email), provider: cfg.email ? 'Resend' : null, inbound: null, receipts: Boolean(cfg.email?.webhookSecret) },
  ];
}

// ------------------------------------------------------------------------------------------------ addresses

/** Phone number as E.164 digits without the plus (what Meta and MSG91 take). Ten-digit numbers get the default country code. */
export function toE164Digits(raw: string | null | undefined, countryCode = '91'): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return null;
  if (trimmed.startsWith('+')) return digits.length >= 8 && digits.length <= 15 ? digits : null;
  if (digits.length === 10) return `${countryCode}${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `${countryCode}${digits.slice(1)}`;
  if (digits.startsWith('00') && digits.length >= 10) return digits.slice(2);
  if (digits.length > 10 && digits.length <= 15) return digits;
  return null;
}

/** The last ten digits, used to match an inbound sender against parties.mobile however it was typed. */
export function mobileMatchKey(raw: string | null | undefined): string | null {
  const digits = (raw ?? '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : null;
}

export function maskNumber(raw: string | null | undefined): string {
  const digits = (raw ?? '').replace(/\D/g, '');
  return digits.length >= 4 ? `••••${digits.slice(-4)}` : '••••';
}

/** Removes anything that looks like a phone number, account number or email from provider error text. */
export function scrub(text: string, max = 300): string {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]')
    .replace(/\+?\d[\d\s-]{6,}\d/g, (m) => maskNumber(m))
    .slice(0, max);
}

export function isAllowed(cfg: MessagingConfig, address: string): boolean {
  if (!cfg.allowlist) return true;
  return cfg.allowlist.has(address.includes('@') ? address.toLowerCase() : address);
}

// ------------------------------------------------------------------------------------------------ fallback, quiet hours, retries

export const FALLBACK_ORDER: readonly ExternalChannel[] = ['whatsapp', 'sms', 'email'];

/** The channels a message may try, in order, starting from the one notifyParty chose. */
export function fallbackChain(start: string): DeliveryChannel[] {
  if (start === 'voice') return ['voice', 'sms', 'email'];
  const i = FALLBACK_ORDER.indexOf(start as ExternalChannel);
  return i < 0 ? [] : FALLBACK_ORDER.slice(i);
}

/**
 * The next channel after `current` that can take the message. `reasonFor` returns why a channel cannot (not
 * configured, switched off, no contact, no consent) or null when it can. Skipped channels come back with reasons.
 */
export function nextAvailable(chain: readonly DeliveryChannel[], current: DeliveryChannel, reasonFor: (c: DeliveryChannel) => string | null): {
  channel: DeliveryChannel | null; skipped: Array<{ channel: DeliveryChannel; reason: string }>;
} {
  const skipped: Array<{ channel: DeliveryChannel; reason: string }> = [];
  const start = chain.indexOf(current);
  for (const channel of chain.slice(start + 1)) {
    const reason = reasonFor(channel);
    if (!reason) return { channel, skipped };
    skipped.push({ channel, reason });
  }
  return { channel: null, skipped };
}

/** Categories held back during the customer's quiet hours. Service, transactional and statutory messages still go. */
export const QUIET_HOURS_CATEGORIES: ReadonlySet<string> = new Set(['renewal', 'marketing']);
const IST_OFFSET_MINUTES = 330;

function minutesOfDay(hhmm: string | null | undefined): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm ?? '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
}

/**
 * When a message of this category must wait for the end of the customer's quiet hours, the moment it may go;
 * otherwise null. Quiet hours are local clock times (India Standard Time by default) and may cross midnight.
 */
export function quietHoursDeferral(at: Date, quiet: { from?: string; to?: string } | null | undefined, category: string, offsetMinutes = IST_OFFSET_MINUTES): Date | null {
  if (!QUIET_HOURS_CATEGORIES.has(category) || !quiet) return null;
  const from = minutesOfDay(quiet.from);
  const to = minutesOfDay(quiet.to);
  if (from === null || to === null || from === to) return null;
  const localMs = at.getTime() + offsetMinutes * 60_000;
  const local = new Date(localMs);
  const minute = local.getUTCHours() * 60 + local.getUTCMinutes();
  const inside = from < to ? minute >= from && minute < to : minute >= from || minute < to;
  if (!inside) return null;
  let wait = to - minute;
  if (wait <= 0) wait += 1440;
  const startOfMinute = localMs - (local.getUTCSeconds() * 1000 + local.getUTCMilliseconds());
  return new Date(startOfMinute + wait * 60_000 - offsetMinutes * 60_000);
}

export const MAX_ATTEMPTS = 4;

/** Wait before retry number `attempt` (1-based): 1, 5, 25 minutes, capped at two hours. */
export function backoffMs(attempt: number): number {
  return Math.min(2 * 60 * 60_000, 60_000 * 5 ** Math.max(0, attempt - 1));
}

/** A queued message older than this is failed rather than sent late. */
export const MAX_QUEUE_AGE_MS = 72 * 60 * 60_000;

// ------------------------------------------------------------------------------------------------ delivery receipts

export type DeliveryStatus = 'suppressed' | 'queued' | 'sent' | 'delivered' | 'read' | 'failed';
const RANK: Record<string, number> = { queued: 0, sent: 1, delivered: 2, read: 3 };

/** Receipts only move a message forward (sent, delivered, read). A failure after delivery is ignored. */
export function nextDeliveryStatus(current: string, incoming: DeliveryStatus | null): DeliveryStatus | null {
  if (!incoming || current === 'suppressed' || current === incoming) return null;
  if (incoming === 'failed') return current === 'queued' || current === 'sent' ? 'failed' : null;
  if (incoming === 'queued' || incoming === 'suppressed') return null;
  if (current === 'failed') return incoming === 'delivered' || incoming === 'read' ? incoming : null;
  return (RANK[incoming] ?? -1) > (RANK[current] ?? -1) ? incoming : null;
}

export function mapProviderStatus(provider: 'whatsapp' | 'twilio' | 'resend', raw: string | null | undefined): DeliveryStatus | null {
  const s = String(raw ?? '').toLowerCase();
  if (provider === 'whatsapp') return s === 'sent' || s === 'delivered' || s === 'read' || s === 'failed' ? s : null;
  if (provider === 'twilio') {
    if (s === 'sent' || s === 'delivered' || s === 'read') return s;
    if (s === 'undelivered' || s === 'failed' || s === 'canceled') return 'failed';
    return null;
  }
  switch (s) {
    case 'email.sent': return 'sent';
    case 'email.delivered': return 'delivered';
    case 'email.opened': case 'email.clicked': return 'read';
    case 'email.bounced': case 'email.complained': case 'email.failed': return 'failed';
    default: return null;
  }
}

// ------------------------------------------------------------------------------------------------ webhook signatures

/** Constant-time string comparison (different lengths fail without leaking where). */
export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Meta webhooks: `X-Hub-Signature-256: sha256=<hex HMAC-SHA256 of the raw body with the app secret>`. */
export function verifyMetaSignature(rawBody: string | Buffer, header: string | null | undefined, appSecret: string): boolean {
  if (!header || !appSecret) return false;
  const m = /^sha256=([0-9a-f]{64})$/i.exec(header.trim());
  if (!m) return false;
  const expected = createHmac('sha256', appSecret).update(rawBody).digest('hex');
  return safeEqual(expected, m[1].toLowerCase());
}

/** Twilio: `X-Twilio-Signature` is base64 HMAC-SHA1 of the full URL followed by each POST field (sorted by name) as name+value. */
export function twilioSignature(url: string, params: Array<[string, string]> | Record<string, string>, authToken: string): string {
  const entries = (Array.isArray(params) ? [...params] : Object.entries(params))
    .sort(([a, av], [b, bv]) => (a < b ? -1 : a > b ? 1 : av < bv ? -1 : av > bv ? 1 : 0));
  const data = url + entries.map(([k, v]) => `${k}${v}`).join('');
  return createHmac('sha1', authToken).update(Buffer.from(data, 'utf8')).digest('base64');
}

export function verifyTwilioSignature(url: string, params: Array<[string, string]> | Record<string, string>, header: string | null | undefined, authToken: string): boolean {
  if (!header || !authToken) return false;
  return safeEqual(twilioSignature(url, params, authToken), header.trim());
}

/**
 * Resend (Svix) webhooks: `svix-signature` holds space-separated `v1,<base64>` entries, each an HMAC-SHA256 of
 * `${svix-id}.${svix-timestamp}.${body}` keyed with the base64 part of the `whsec_` secret. Stale timestamps fail.
 */
export function verifySvixSignature(input: { id: string | null; timestamp: string | null; signature: string | null; body: string; secret: string; now?: Date; toleranceSeconds?: number }): boolean {
  const { id, timestamp, signature, body, secret } = input;
  if (!id || !timestamp || !signature || !secret) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return false;
  const nowS = Math.floor((input.now ?? new Date()).getTime() / 1000);
  if (Math.abs(nowS - ts) > (input.toleranceSeconds ?? 300)) return false;
  const key = Buffer.from(secret.startsWith('whsec_') ? secret.slice(6) : secret, 'base64');
  const expected = createHmac('sha256', key).update(`${id}.${timestamp}.${body}`).digest('base64');
  return signature.split(' ').some((part) => {
    const [version, sig] = part.split(',');
    return version === 'v1' && typeof sig === 'string' && safeEqual(expected, sig);
  });
}

// ------------------------------------------------------------------------------------------------ provider calls

export type SendOutcome =
  | { ok: true; provider: string; providerMessageId: string }
  | { ok: false; provider: string; retryable: boolean; error: string };

const TIMEOUT_MS = 10_000;

async function call(url: string, init: RequestInit): Promise<{ status: number; json: Record<string, unknown> | null } | { error: string }> {
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' });
    const text = await res.text();
    let json: Record<string, unknown> | null = null;
    try { json = text ? (JSON.parse(text) as Record<string, unknown>) : null; } catch { json = null; }
    return { status: res.status, json };
  } catch (error) {
    const name = error instanceof Error ? error.name : '';
    return { error: name === 'TimeoutError' || name === 'AbortError' ? 'Provider did not answer in time' : 'Could not reach the provider' };
  }
}

function retryableStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

function failure(provider: string, status: number, message: unknown, extraPermanent = false): SendOutcome {
  const text = typeof message === 'string' && message ? message : `HTTP ${status}`;
  return { ok: false, provider, retryable: !extraPermanent && retryableStatus(status), error: scrub(`${text} (HTTP ${status})`) };
}

// Meta error codes that will not succeed on retry: outside the 24-hour window, not a WhatsApp user, template issues.
const META_PERMANENT = new Set([131026, 131047, 131051, 131052, 132000, 132001, 132005, 132007, 132012, 132015, 132016, 470]);

export async function sendWhatsApp(cfg: WhatsAppConfig, input: { to: string; text: string } | { to: string; template: TemplateRef; lang: Lang; param: string }): Promise<SendOutcome> {
  const url = `https://graph.facebook.com/${cfg.apiVersion}/${encodeURIComponent(cfg.phoneNumberId)}/messages`;
  const payload = 'text' in input
    ? { messaging_product: 'whatsapp', recipient_type: 'individual', to: input.to, type: 'text', text: { preview_url: true, body: input.text.slice(0, 4096) } }
    : {
      messaging_product: 'whatsapp', recipient_type: 'individual', to: input.to, type: 'template',
      template: {
        name: input.template.name,
        language: { code: input.template.language[input.lang] ?? input.template.language.en },
        // Template parameters cannot carry new lines, tabs or long runs of spaces.
        components: [{ type: 'body', parameters: [{ type: 'text', text: input.param.replace(/\s*\n+\s*/g, ' ').replace(/[\t ]{2,}/g, ' ').trim().slice(0, 1000) }] }],
      },
    };
  const res = await call(url, { method: 'POST', headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  if ('error' in res) return { ok: false, provider: 'whatsapp', retryable: true, error: res.error };
  const messages = res.json?.messages as Array<{ id?: string }> | undefined;
  if (res.status >= 200 && res.status < 300 && messages?.[0]?.id) return { ok: true, provider: 'whatsapp', providerMessageId: messages[0].id };
  const err = res.json?.error as { message?: string; code?: number } | undefined;
  return failure('whatsapp', res.status, err?.message, err?.code !== undefined && META_PERMANENT.has(err.code));
}

export async function sendSms(cfg: SmsConfig, input: { to: string; body: string; statusCallback: string | null }): Promise<SendOutcome> {
  if (cfg.provider === 'twilio') {
    const form = new URLSearchParams({ To: `+${input.to}`, Body: input.body.slice(0, 1530) });
    if (cfg.from.startsWith('MG')) form.set('MessagingServiceSid', cfg.from);
    else form.set('From', cfg.from);
    if (input.statusCallback) form.set('StatusCallback', input.statusCallback);
    const auth = Buffer.from(`${cfg.accountSid}:${cfg.authToken}`).toString('base64');
    const res = await call(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(cfg.accountSid)}/Messages.json`, {
      method: 'POST', headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' }, body: form.toString(),
    });
    if ('error' in res) return { ok: false, provider: 'twilio', retryable: true, error: res.error };
    const sid = res.json?.sid;
    if (res.status >= 200 && res.status < 300 && typeof sid === 'string') return { ok: true, provider: 'twilio', providerMessageId: sid };
    return failure('twilio', res.status, res.json?.message);
  }
  const recipient: Record<string, string> = { mobiles: input.to, [cfg.bodyVar]: input.body.slice(0, 1000) };
  const body: Record<string, unknown> = { template_id: cfg.templateId, short_url: '0', recipients: [recipient] };
  if (cfg.sender) body.sender = cfg.sender;
  const res = await call('https://control.msg91.com/api/v5/flow', {
    method: 'POST', headers: { authkey: cfg.authKey, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body),
  });
  if ('error' in res) return { ok: false, provider: 'msg91', retryable: true, error: res.error };
  const id = res.json?.message ?? res.json?.request_id;
  if (res.status >= 200 && res.status < 300 && res.json?.type === 'success' && typeof id === 'string') return { ok: true, provider: 'msg91', providerMessageId: id };
  return failure('msg91', res.status >= 300 ? res.status : 422, res.json?.message);
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export async function sendEmail(cfg: EmailConfig, input: { to: string; subject: string; text: string; idempotencyKey: string }): Promise<SendOutcome> {
  const html = `<div style="font-family:system-ui,sans-serif;line-height:1.5">${escapeHtml(input.text).replace(/\n/g, '<br>')}</div>`;
  const res = await call('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': input.idempotencyKey },
    body: JSON.stringify({ from: cfg.from, to: [input.to], subject: input.subject.slice(0, 200), text: input.text, html }),
  });
  if ('error' in res) return { ok: false, provider: 'resend', retryable: true, error: res.error };
  const id = res.json?.id;
  if (res.status >= 200 && res.status < 300 && typeof id === 'string') return { ok: true, provider: 'resend', providerMessageId: id };
  return failure('resend', res.status, res.json?.message);
}
