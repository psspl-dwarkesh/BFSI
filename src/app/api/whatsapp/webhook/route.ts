// WhatsApp Cloud API webhook: GET answers Meta's verify-token handshake; POST carries inbound customer messages and
// delivery statuses. Every POST must carry a valid X-Hub-Signature-256 (HMAC-SHA256 of the raw body with the app
// secret, compared in constant time). Meta gets its 200 at once; the bot runs after the response.
import { after } from 'next/server';
import { command } from '@/server/command';
import { databaseConfigured } from '@/server/db';
import { messagingConfig, safeEqual, verifyMetaSignature } from '@/server/adapters/messaging';
import { processWhatsAppWebhook, type RunAs, type WaWebhook } from '@/server/domain/whatsapp-bot';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const noStore = { 'Cache-Control': 'no-store' };

export async function GET(request: Request) {
  const verifyToken = messagingConfig().whatsapp?.verifyToken;
  if (!verifyToken) return Response.json({ error: 'not configured' }, { status: 404, headers: noStore });
  const params = new URL(request.url).searchParams;
  const mode = params.get('hub.mode');
  const token = params.get('hub.verify_token') ?? '';
  const challenge = params.get('hub.challenge');
  if (mode === 'subscribe' && challenge && safeEqual(token, verifyToken)) {
    return new Response(challenge, { status: 200, headers: { ...noStore, 'Content-Type': 'text/plain' } });
  }
  return Response.json({ error: 'forbidden' }, { status: 403, headers: noStore });
}

export async function POST(request: Request) {
  const cfg = messagingConfig();
  const secret = cfg.whatsapp?.appSecret;
  if (!secret) return Response.json({ error: 'not configured' }, { status: 404, headers: noStore });
  const raw = await request.text();
  if (!verifyMetaSignature(raw, request.headers.get('x-hub-signature-256'), secret)) {
    return Response.json({ error: 'invalid signature' }, { status: 401, headers: noStore });
  }
  let payload: WaWebhook;
  try {
    payload = JSON.parse(raw) as WaWebhook;
  } catch {
    return Response.json({ error: 'invalid body' }, { status: 400, headers: noStore });
  }
  if (payload.object !== 'whatsapp_business_account') return Response.json({ ignored: true }, { headers: noStore });
  // Without the database nothing can be deduplicated or answered: let Meta retry later.
  if (!databaseConfigured()) return Response.json({ error: 'unavailable' }, { status: 503, headers: noStore });

  const baseUrl = cfg.baseUrl ?? new URL(request.url).origin;
  const run: RunAs = (name, actor, fn) => command(name, fn, { actor });
  after(async () => {
    await processWhatsAppWebhook(payload, { run, baseUrl }).catch((error) => console.error('WhatsApp webhook processing failed', error instanceof Error ? error.message : error));
  });
  return Response.json({ received: true }, { headers: noStore });
}
