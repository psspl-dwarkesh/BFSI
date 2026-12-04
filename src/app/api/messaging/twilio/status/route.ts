// Twilio SMS status callback. The dispatcher sets this URL as StatusCallback on each send (when PUBLIC_APP_URL is
// known); Twilio signs the request with X-Twilio-Signature, checked against the auth token before anything changes.
import { applyDeliveryReceipt } from '@/server/domain/notify';
import { databaseConfigured } from '@/server/db';
import { mapProviderStatus, messagingConfig, verifyTwilioSignature } from '@/server/adapters/messaging';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const cfg = messagingConfig();
  const sms = cfg.sms;
  if (sms?.provider !== 'twilio') return Response.json({ error: 'not configured' }, { status: 404 });
  const raw = await request.text();
  const params = [...new URLSearchParams(raw).entries()];
  const signature = request.headers.get('x-twilio-signature');
  // Twilio signs the exact URL it called: the configured public URL, or this request's URL when called directly.
  const urls = [cfg.baseUrl ? `${cfg.baseUrl}/api/messaging/twilio/status` : null, request.url].filter((u): u is string => Boolean(u));
  if (!urls.some((url) => verifyTwilioSignature(url, params, signature, sms.authToken))) {
    return Response.json({ error: 'invalid signature' }, { status: 401 });
  }
  if (!databaseConfigured()) return Response.json({ error: 'unavailable' }, { status: 503 });
  const p = Object.fromEntries(params);
  const result = await applyDeliveryReceipt({
    provider: 'twilio',
    providerMessageId: p.MessageSid ?? p.SmsSid ?? '',
    status: mapProviderStatus('twilio', p.MessageStatus ?? p.SmsStatus),
    error: p.ErrorCode ? `Carrier did not deliver the SMS (Twilio error ${p.ErrorCode})` : null,
  });
  return Response.json({ result }, { headers: { 'Cache-Control': 'no-store' } });
}
