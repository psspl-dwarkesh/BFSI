// One-time codes (C1 login, P8 assisted consent, payee/contact change, delegation, renewal link). Demo mode shows
// the code on screen; a production build sends it by SMS. Codes are stored hashed, expire in 10 minutes and allow
// five attempts. An OTP alone never authorises a payee change (§12.2): payee changes also start a cooling-off.

import { randomUUID } from 'node:crypto';
import type { Ctx } from '../db.ts';
import { DomainError, audit } from '../db.ts';
import { demoOtp, hashOtp } from '../adapters/index.ts';

export type OtpPurpose = 'login' | 'assisted_consent' | 'payee_change' | 'contact_change' | 'delegation' | 'renewal_link';

export async function issueOtp(ctx: Ctx, input: { mobile: string; purpose: OtpPurpose; context?: Record<string, unknown> }) {
  const mobile = input.mobile.replace(/\D/g, '').slice(-10);
  if (mobile.length !== 10) throw new DomainError('invalid', 'Enter a 10-digit mobile number');
  const recent = await ctx.db.one<{ n: number }>(
    "select count(*)::int as n from insure.otp_challenges where mobile = $1 and created_at > $2::timestamptz - interval '10 minutes'", [mobile, ctx.now.toISOString()]);
  if (recent.n >= 5) throw new DomainError('rate_limited', 'Too many codes requested. Wait 10 minutes and try again.', 429);
  const id = randomUUID();
  const code = demoOtp(`${id}:${mobile}`);
  await ctx.db.query(
    `insert into insure.otp_challenges(id, mobile, purpose, code_hash, expires_at, context, created_at) values ($1,$2,$3,$4,$5,$6,$7)`,
    [id, mobile, input.purpose, hashOtp(code, id), new Date(ctx.now.getTime() + 10 * 60_000).toISOString(), JSON.stringify(input.context ?? {}), ctx.now.toISOString()]);
  audit(ctx, 'otp.issued', 'otp', id, { purpose: input.purpose, mobileTail: mobile.slice(-4) });
  return { challengeId: id, demoCode: code, expiresInSeconds: 600 };
}

/**
 * Checks a code. A wrong code returns `ok: false` instead of throwing so the attempt counter is committed; the
 * caller reports the message after its transaction ends.
 */
export async function checkOtp(ctx: Ctx, challengeId: string, code: string, purpose: OtpPurpose):
  Promise<{ ok: true; mobile: string; context: Record<string, unknown> } | { ok: false; message: string }> {
  const row = await ctx.db.maybe<{ mobile: string; purpose: string; code_hash: string; expires_at: string; attempts: number; consumed_at: string | null; context: Record<string, unknown> }>(
    'select mobile, purpose, code_hash, expires_at::text, attempts, consumed_at::text, context from insure.otp_challenges where id = $1 for update', [challengeId]);
  if (!row || row.purpose !== purpose) return { ok: false, message: 'That code is not valid. Request a new one.' };
  if (row.consumed_at) return { ok: false, message: 'That code was already used. Request a new one.' };
  if (Date.parse(row.expires_at) < ctx.now.getTime()) return { ok: false, message: 'That code has expired. Request a new one.' };
  if (row.attempts >= 5) return { ok: false, message: 'Too many wrong attempts. Request a new code.' };
  if (hashOtp(code.trim(), challengeId) !== row.code_hash) {
    await ctx.db.query('update insure.otp_challenges set attempts = attempts + 1 where id = $1', [challengeId]);
    audit(ctx, 'otp.failed', 'otp', challengeId, { purpose, attempt: row.attempts + 1 });
    return { ok: false, message: `That code does not match. ${Math.max(0, 4 - row.attempts)} attempts left.` };
  }
  await ctx.db.query('update insure.otp_challenges set consumed_at = $2 where id = $1', [challengeId, ctx.now.toISOString()]);
  audit(ctx, 'otp.verified', 'otp', challengeId, { purpose });
  return { ok: true, mobile: row.mobile, context: row.context };
}

/** For callers that only need to know a challenge was verified earlier in the flow. */
export async function assertOtpConsumed(ctx: Ctx, challengeId: string | null | undefined, purpose: OtpPurpose, withinMinutes = 15) {
  if (!challengeId) throw new DomainError('otp', 'Verify the one-time code first');
  const row = await ctx.db.maybe<{ purpose: string; consumed_at: string | null }>('select purpose, consumed_at::text from insure.otp_challenges where id = $1', [challengeId]);
  if (!row || row.purpose !== purpose || !row.consumed_at) throw new DomainError('otp', 'Verify the one-time code first');
  if (Date.parse(row.consumed_at) < ctx.now.getTime() - withinMinutes * 60_000) throw new DomainError('otp', 'Your verification has expired. Verify again.');
}
