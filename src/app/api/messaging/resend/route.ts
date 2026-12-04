// Resend email events (delivered, opened, bounced, complained). Resend signs webhooks the Svix way; the request is
// checked against RESEND_WEBHOOK_SECRET (with a five-minute timestamp window) before anything changes.
import { applyDeliveryReceipt } from '@/server/domain/notify';
import { databaseConfigured } from '@/server/db';
import { mapProviderStatus, messagingConfig, verifySvixSignature } from '@/server/adapters/messaging';

export const dynamic = 'force-dynamic';

type ResendEvent = { type?: string; data?: { email_id?: string; bounce?: { message?: string } } };

const REASON: Record<string, string> = {
  'email.bounced': 'Email bounced',
  'email.complained': 'Recipient marked the email as spam',
  'email.failed': 'Email could not be sent',
};

export async function POST(request: Request) {
  const secret = messagingConfig().email?.webhookSecret;
  if (!secret) return Response.json({ error: 'not configured' }, { status: 404 });
  const raw = await request.text();
  const ok = verifySvixSignature({
    id: request.headers.get('svix-id'),
    timestamp: request.headers.get('svix-timestamp'),
    signature: request.headers.get('svix-signature'),
    body: raw,
    secret,
  });
  if (!ok) return Response.json({ error: 'invalid signature' }, { status: 401 });
  let event: ResendEvent;
  try {
    event = JSON.parse(raw) as ResendEvent;
  } catch {
    return Response.json({ error: 'invalid body' }, { status: 400 });
  }
  if (!databaseConfigured()) return Response.json({ error: 'unavailable' }, { status: 503 });
  const type = event.type ?? '';
  const result = await applyDeliveryReceipt({
    provider: 'resend',
    providerMessageId: event.data?.email_id ?? '',
    status: mapProviderStatus('resend', type),
    error: REASON[type] ?? null,
  });
  return Response.json({ result }, { headers: { 'Cache-Control': 'no-store' } });
}
