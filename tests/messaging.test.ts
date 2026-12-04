// Unit tests for outbound messaging and the WhatsApp bot: webhook signatures, the channel fallback order,
// quiet-hours deferral, retries, receipt status moves and bot intent / date parsing (pure, no database or network).
// Run: node --test tests/messaging.test.ts

import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { describe, it } from 'node:test';

import {
  MAX_ATTEMPTS, backoffMs, channelSummary, fallbackChain, isAllowed, mapProviderStatus, messagingConfig, mobileMatchKey, nextAvailable,
  nextDeliveryStatus, parseTemplateMap, quietHoursDeferral, scrub, templateFor, toE164Digits, twilioSignature, verifyMetaSignature,
  verifySvixSignature, verifyTwilioSignature, type DeliveryChannel,
} from '../src/server/adapters/messaging.ts';
import { isCancel, numberKey, parseChoice, parseClaimDate, parseMenuIntent, parseRupees } from '../src/server/domain/whatsapp-bot.ts';

describe('verifyMetaSignature (WhatsApp X-Hub-Signature-256)', () => {
  const secret = 'app-secret';
  const body = JSON.stringify({ object: 'whatsapp_business_account', entry: [] });
  const sign = (b: string, s = secret) => `sha256=${createHmac('sha256', s).update(b).digest('hex')}`;

  it('accepts the HMAC of the raw body', () => {
    assert.equal(verifyMetaSignature(body, sign(body), secret), true);
    assert.equal(verifyMetaSignature(Buffer.from(body), sign(body).toUpperCase().replace('SHA256=', 'sha256='), secret), true);
  });
  it('rejects a changed body, a wrong secret, a missing or malformed header', () => {
    assert.equal(verifyMetaSignature(`${body} `, sign(body), secret), false);
    assert.equal(verifyMetaSignature(body, sign(body, 'other'), secret), false);
    assert.equal(verifyMetaSignature(body, null, secret), false);
    assert.equal(verifyMetaSignature(body, 'sha256=abc', secret), false);
    assert.equal(verifyMetaSignature(body, sign(body).replace('sha256=', 'sha1='), secret), false);
    assert.equal(verifyMetaSignature(body, sign(body), ''), false);
  });
});

describe('verifyTwilioSignature', () => {
  const url = 'https://portal.example.in/api/messaging/twilio/status';
  const params: Record<string, string> = { MessageStatus: 'delivered', MessageSid: 'SM123', AccountSid: 'AC1', To: '+919800000000' };

  it('matches the documented algorithm (URL plus fields sorted by name, HMAC-SHA1, base64)', () => {
    const data = url + 'AccountSidAC1' + 'MessageSidSM123' + 'MessageStatusdelivered' + 'To+919800000000';
    const expected = createHmac('sha1', 'token').update(data).digest('base64');
    assert.equal(twilioSignature(url, params, 'token'), expected);
    assert.equal(verifyTwilioSignature(url, Object.entries(params), expected, 'token'), true);
  });
  it('rejects another URL, changed fields or another token', () => {
    const sig = twilioSignature(url, params, 'token');
    assert.equal(verifyTwilioSignature(`${url}?x=1`, params, sig, 'token'), false);
    assert.equal(verifyTwilioSignature(url, { ...params, MessageStatus: 'failed' }, sig, 'token'), false);
    assert.equal(verifyTwilioSignature(url, params, sig, 'other'), false);
    assert.equal(verifyTwilioSignature(url, params, null, 'token'), false);
  });
});

describe('verifySvixSignature (Resend webhooks)', () => {
  const key = Buffer.from('resend-signing-key-0123456789');
  const secret = `whsec_${key.toString('base64')}`;
  const body = '{"type":"email.delivered","data":{"email_id":"e1"}}';
  const now = new Date('2026-12-04T10:00:00Z');
  const ts = String(Math.floor(now.getTime() / 1000));
  const sig = createHmac('sha256', key).update(`msg_1.${ts}.${body}`).digest('base64');

  it('accepts any matching v1 signature in the header', () => {
    assert.equal(verifySvixSignature({ id: 'msg_1', timestamp: ts, signature: `v1,bogus v1,${sig}`, body, secret, now }), true);
  });
  it('rejects stale timestamps, other ids and tampered bodies', () => {
    assert.equal(verifySvixSignature({ id: 'msg_1', timestamp: String(Number(ts) - 600), signature: `v1,${sig}`, body, secret, now }), false);
    assert.equal(verifySvixSignature({ id: 'msg_2', timestamp: ts, signature: `v1,${sig}`, body, secret, now }), false);
    assert.equal(verifySvixSignature({ id: 'msg_1', timestamp: ts, signature: `v1,${sig}`, body: body.replace('e1', 'e2'), secret, now }), false);
    assert.equal(verifySvixSignature({ id: 'msg_1', timestamp: ts, signature: null, body, secret, now }), false);
  });
});

describe('fallback order', () => {
  it('runs WhatsApp, then SMS, then email from wherever the message starts', () => {
    assert.deepEqual(fallbackChain('whatsapp'), ['whatsapp', 'sms', 'email']);
    assert.deepEqual(fallbackChain('sms'), ['sms', 'email']);
    assert.deepEqual(fallbackChain('email'), ['email']);
    assert.deepEqual(fallbackChain('voice'), ['voice', 'sms', 'email']);
    assert.deepEqual(fallbackChain('app'), []);
  });
  it('skips channels that cannot take the message and says why', () => {
    const reasons: Partial<Record<DeliveryChannel, string | null>> = { sms: 'SMS is not configured', email: null };
    const next = nextAvailable(fallbackChain('whatsapp'), 'whatsapp', (c) => reasons[c] ?? null);
    assert.equal(next.channel, 'email');
    assert.deepEqual(next.skipped, [{ channel: 'sms', reason: 'SMS is not configured' }]);
  });
  it('ends with no channel when nothing is left (the in-app copy remains)', () => {
    const next = nextAvailable(fallbackChain('whatsapp'), 'whatsapp', () => 'not configured');
    assert.equal(next.channel, null);
    assert.equal(next.skipped.length, 2);
    assert.equal(nextAvailable(fallbackChain('email'), 'email', () => null).channel, null);
  });
});

describe('quietHoursDeferral', () => {
  const quiet = { from: '21:00', to: '08:00' };
  // 22:30 IST is 17:00 UTC.
  const lateEvening = new Date('2026-12-04T17:00:00Z');

  it('holds renewal and marketing messages until quiet hours end (08:00 IST next morning)', () => {
    assert.equal(quietHoursDeferral(lateEvening, quiet, 'renewal')?.toISOString(), '2026-12-05T02:30:00.000Z');
    assert.equal(quietHoursDeferral(new Date('2026-12-05T01:00:00Z'), quiet, 'marketing')?.toISOString(), '2026-12-05T02:30:00.000Z');
  });
  it('never holds service, transactional or statutory messages', () => {
    for (const category of ['service', 'transactional', 'statutory']) assert.equal(quietHoursDeferral(lateEvening, quiet, category), null);
  });
  it('sends at once outside quiet hours, and handles windows that do not cross midnight', () => {
    assert.equal(quietHoursDeferral(new Date('2026-12-04T06:30:00Z'), quiet, 'renewal'), null); // 12:00 IST
    assert.equal(quietHoursDeferral(new Date('2026-12-04T08:30:00Z'), { from: '13:00', to: '15:00' }, 'renewal')?.toISOString(), '2026-12-04T09:30:00.000Z');
    assert.equal(quietHoursDeferral(lateEvening, { from: 'bad', to: '08:00' }, 'renewal'), null);
    assert.equal(quietHoursDeferral(lateEvening, null, 'renewal'), null);
  });
});

describe('retries and receipts', () => {
  it('backs off 1, 5 and 25 minutes with a cap', () => {
    assert.deepEqual([1, 2, 3].map(backoffMs), [60_000, 300_000, 1_500_000]);
    assert.equal(backoffMs(10), 2 * 60 * 60_000);
    assert.ok(MAX_ATTEMPTS >= 3);
  });
  it('only moves status forward', () => {
    assert.equal(nextDeliveryStatus('sent', 'delivered'), 'delivered');
    assert.equal(nextDeliveryStatus('delivered', 'read'), 'read');
    assert.equal(nextDeliveryStatus('read', 'delivered'), null);
    assert.equal(nextDeliveryStatus('sent', 'failed'), 'failed');
    assert.equal(nextDeliveryStatus('delivered', 'failed'), null);
    assert.equal(nextDeliveryStatus('failed', 'delivered'), 'delivered');
    assert.equal(nextDeliveryStatus('suppressed', 'delivered'), null);
    assert.equal(nextDeliveryStatus('sent', null), null);
  });
  it('maps provider statuses', () => {
    assert.equal(mapProviderStatus('twilio', 'undelivered'), 'failed');
    assert.equal(mapProviderStatus('twilio', 'sending'), null);
    assert.equal(mapProviderStatus('whatsapp', 'read'), 'read');
    assert.equal(mapProviderStatus('resend', 'email.bounced'), 'failed');
    assert.equal(mapProviderStatus('resend', 'email.opened'), 'read');
    assert.equal(mapProviderStatus('resend', 'email.delivery_delayed'), null);
  });
});

describe('configuration and addresses', () => {
  it('enables each provider only when its variables are set and never exposes secrets', () => {
    assert.deepEqual(channelSummary(messagingConfig({})).map((c) => c.configured), [false, false, false]);
    const cfg = messagingConfig({ WHATSAPP_TOKEN: 'tok', WHATSAPP_PHONE_NUMBER_ID: '123', TWILIO_ACCOUNT_SID: 'AC', TWILIO_AUTH_TOKEN: 'secret', TWILIO_FROM: '+1555', RESEND_API_KEY: 're_x' });
    const summary = channelSummary(cfg);
    assert.deepEqual(summary.map((c) => c.configured), [true, true, false]);
    assert.equal(summary[1].provider, 'Twilio');
    assert.ok(!JSON.stringify(summary).includes('secret') && !JSON.stringify(summary).includes('tok'));
  });
  it('reads the template map in short and long form', () => {
    const map = parseTemplateMap('{"*":"account_update","claim.registered":{"name":"claim_registered","language":{"en":"en_US","hi":"hi"}}}');
    assert.equal(templateFor(map, 'claim.registered')?.language.en, 'en_US');
    assert.equal(templateFor(map, 'renewal.reminder')?.name, 'account_update');
    assert.equal(templateFor(parseTemplateMap('not json'), 'x'), null);
  });
  it('normalises Indian mobiles and matches senders by the last ten digits', () => {
    assert.equal(toE164Digits('98765 43210'), '919876543210');
    assert.equal(toE164Digits('09876543210'), '919876543210');
    assert.equal(toE164Digits('+44 20 7946 0958'), '442079460958');
    assert.equal(toE164Digits('12'), null);
    assert.equal(mobileMatchKey('919876543210'), '9876543210');
  });
  it('applies the allowlist and scrubs numbers and emails from error text', () => {
    const cfg = messagingConfig({ MESSAGING_ALLOWLIST: '9876543210, Ops@Example.in' });
    assert.equal(isAllowed(cfg, '919876543210'), true);
    assert.equal(isAllowed(cfg, 'ops@example.in'), true);
    assert.equal(isAllowed(cfg, '919800000001'), false);
    assert.equal(isAllowed(messagingConfig({}), '919800000001'), true);
    const text = scrub('Invalid To +91 98765 43210 for a@b.co');
    assert.ok(!text.includes('98765') && !text.includes('a@b.co') && text.includes('3210'));
  });
});

describe('WhatsApp bot parsing', () => {
  it('reads menu numbers, keywords and greetings', () => {
    assert.equal(parseMenuIntent('1'), 'status');
    assert.equal(parseMenuIntent('2.'), 'report');
    assert.equal(parseMenuIntent('3'), 'renewal');
    assert.equal(parseMenuIntent('4'), 'human');
    assert.equal(parseMenuIntent('Hi'), 'menu');
    assert.equal(parseMenuIntent('MENU'), 'menu');
    assert.equal(parseMenuIntent('नमस्ते'), 'menu');
    assert.equal(parseMenuIntent('What is the status of my claim?'), 'status');
    assert.equal(parseMenuIntent('I want to report an accident'), 'report');
    assert.equal(parseMenuIntent('When is my renewal due'), 'renewal');
    assert.equal(parseMenuIntent('Can I talk to a person'), 'human');
    assert.equal(parseMenuIntent('क्लेम की स्थिति'), 'status');
    assert.equal(parseMenuIntent('Why was money deducted from my settlement'), 'free');
  });
  it('reads choices, cancel words and rupee amounts', () => {
    assert.equal(parseChoice(' 2 ', 3), 2);
    assert.equal(parseChoice('2)', 3), 2);
    assert.equal(parseChoice('4', 3), null);
    assert.equal(parseChoice('two', 3), null);
    assert.equal(isCancel('Cancel'), true);
    assert.equal(isCancel('रद्द'), true);
    assert.equal(isCancel('cancel my policy'), false);
    assert.equal(parseRupees('₹45,000'), 4_500_000);
    assert.equal(parseRupees('Rs. 1200.50'), 120_050);
    assert.equal(parseRupees('45000 rupees'), 4_500_000);
    assert.equal(parseRupees('0'), null);
    assert.equal(parseRupees('about 4000'), null);
  });
  it('reads claim dates in India time and refuses future or very old dates', () => {
    const at = new Date('2026-12-04T20:00:00Z'); // 01:30 on 5 Dec in India
    assert.deepEqual(parseClaimDate('today', at), { ok: true, date: '2026-12-05' });
    assert.deepEqual(parseClaimDate('Yesterday', at), { ok: true, date: '2026-12-04' });
    assert.deepEqual(parseClaimDate('कल', at), { ok: true, date: '2026-12-04' });
    assert.deepEqual(parseClaimDate('03-12-2026', at), { ok: true, date: '2026-12-03' });
    assert.deepEqual(parseClaimDate('3/12/26', at), { ok: true, date: '2026-12-03' });
    assert.deepEqual(parseClaimDate('2026-11-30', at), { ok: true, date: '2026-11-30' });
    assert.deepEqual(parseClaimDate('28 Nov', at), { ok: true, date: '2026-11-28' });
    assert.deepEqual(parseClaimDate('Dec 20', at), { ok: true, date: '2025-12-20' });
    assert.deepEqual(parseClaimDate('31-02-2026', at), { ok: false, reason: 'invalid' });
    assert.deepEqual(parseClaimDate('10-12-2026', at), { ok: false, reason: 'future' });
    assert.deepEqual(parseClaimDate('01-01-2020', at), { ok: false, reason: 'too_old' });
    assert.deepEqual(parseClaimDate('last week', at), { ok: false, reason: 'invalid' });
  });
  it('keys sessions by a hash, never the number', () => {
    const key = numberKey('919876543210');
    assert.equal(key.length, 64);
    assert.ok(!key.includes('9876543210'));
    assert.equal(numberKey('+91 98765 43210'), key);
  });
});
