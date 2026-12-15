// External rails behind adapter interfaces (§11, §23.3, BUILD_GUIDE §8). Demo mode uses these mocks with
// realistic behaviour and failure toggles (A8). A production build swaps implementations, not callers.

import { createHash } from 'node:crypto';
import type { Db } from '../db.ts';

export type FailureToggles = {
  ocr_low_confidence?: boolean;
  bank_returns_payment?: boolean;
  payment_gateway_fails?: boolean;
  issuance_fails?: boolean;
  registry_down?: boolean;
  whatsapp_down?: boolean;
};

export async function failureToggles(db: Db): Promise<FailureToggles> {
  const row = await db.maybe<{ value: FailureToggles }>("select value from insure.settings where key = 'failure_toggles'");
  return row?.value ?? {};
}

function hashInt(text: string): number {
  return parseInt(createHash('sha256').update(text).digest('hex').slice(0, 8), 16);
}

// ---------------------------------------------------------------- document reading lives in ./ocr.ts (engines: ../engines/doc-reading.ts)

/** Perceptual-hash stand-in: identical bytes give identical hashes, so a reused photo is caught across claims (§6.7). */
export function perceptualHash(sha256: string): string {
  return `ph:${sha256.slice(0, 16)}`;
}

export function virusScan(bytes: Uint8Array): 'clean' | 'infected' {
  const text = Buffer.from(bytes.subarray(0, 256)).toString('latin1');
  return text.includes('EICAR-STANDARD-ANTIVIRUS-TEST-FILE') ? 'infected' : 'clean';
}

// ---------------------------------------------------------------- bank verification and payouts (§6.10, §12.3)
export function nameMatchScore(a: string, b: string): number {
  const norm = (s: string) => s.toLowerCase().replace(/\b(mr|mrs|ms|dr|shri|smt)\.?\b/g, '').replace(/[^a-z ]/g, ' ').split(/\s+/).filter(Boolean);
  const x = new Set(norm(a));
  const y = new Set(norm(b));
  if (!x.size || !y.size) return 0;
  let common = 0;
  for (const t of x) if (y.has(t)) common += 1;
  return Math.round((2 * common * 100) / (x.size + y.size));
}

export function pennyDrop(input: { accountNo: string; ifsc: string; expectedName: string; bankName: string }): { ref: string; nameAtBank: string; score: number } {
  const seed = hashInt(input.accountNo + input.ifsc);
  // Demo rule: account numbers ending in 0 return a different holder name to show a mismatch.
  const nameAtBank = input.accountNo.endsWith('0') ? 'R K Traders' : input.expectedName.toUpperCase();
  return { ref: `PD${(seed % 1_000_000).toString().padStart(6, '0')}`, nameAtBank, score: nameMatchScore(nameAtBank, input.expectedName) };
}

function payoutRef(instructionId: string, rail: string): string {
  return `${rail.toUpperCase()}${(hashInt(instructionId) % 1_000_000_000).toString().padStart(9, '0')}`;
}

export function payoutInstruct(input: { instructionId: string; amountPaise: number; rail: string; fail: boolean }): { status: 'confirmed' | 'failed'; bankRef: string | null; reason: string | null } {
  if (input.fail) return { status: 'failed', bankRef: null, reason: 'R03: Account closed or transferred (bank return)' };
  return { status: 'confirmed', bankRef: payoutRef(input.instructionId, input.rail), reason: null };
}

/** The bank's own record of an instruction we sent: the reference it paid under, the same one the payout returns. */
export function payoutStatus(input: { instructionId: string; rail: string }): { status: 'confirmed'; bankRef: string } {
  return { status: 'confirmed', bankRef: payoutRef(input.instructionId, input.rail) };
}

// ---------------------------------------------------------------- premium collection (hosted fields, §12.3)
export function gatewayCharge(input: { idempotencyKey: string; amountPaise: number; method: string; fail: boolean }): { status: 'success' | 'failed'; ref: string; reason: string | null } {
  const seed = hashInt(input.idempotencyKey);
  if (input.fail) return { status: 'failed', ref: `pay_${seed.toString(36)}`, reason: 'Declined by issuing bank (U16 risk threshold exceeded)' };
  return { status: 'success', ref: `pay_${seed.toString(36)}${input.method.slice(0, 2)}`, reason: null };
}

// ---------------------------------------------------------------- registries (§11)
export function licenceLookup(input: { dlNo: string; down: boolean }): { valid: boolean | undefined; source: string } {
  if (input.down) return { valid: undefined, source: 'Sarathi (unavailable, queued)' };
  return { valid: !input.dlNo.endsWith('X'), source: 'Sarathi (mock)' };
}

export function vahanLookup(regNo: string): { regNo: string; financier: string | null; source: string } {
  const seed = hashInt(regNo);
  return { regNo, financier: seed % 3 === 0 ? 'Sample Auto Finance Ltd' : null, source: 'VAHAN (mock)' };
}

export function registryCheck(input: { mobile?: string | null; regNo?: string | null; providerRegistration?: string | null; down: boolean }): string[] {
  if (input.down) return [];
  const hits: string[] = [];
  if (input.providerRegistration?.endsWith('-BL')) hits.push('Provider on industry blacklist');
  return hits;
}

export function hashOtp(code: string, salt: string): string {
  return createHash('sha256').update(`${salt}:${code}`).digest('hex');
}

export function demoOtp(seed: string): string {
  return String(100000 + (hashInt(seed) % 900000));
}
