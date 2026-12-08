// Core policy administration system (§6.4 CLM-04 policy and coverage validation, §11 integrations).
// The core system is the system of record for a policy: status, period, premium paid, sum insured, members and add-ons.
// Before every coverage check the portal asks it for the live policy and decides on that. The portal keeps its own copy
// for screens and for when the core system cannot answer.
//
// Three outcomes:
//   core              the core system answered; the coverage check runs on its data and any difference from the
//                     portal's copy is recorded
//   core_unavailable  a core system is configured but did not answer in time or answered badly; the check runs on the
//                     portal's copy and the claim goes to a person (never straight-through)
//   portal            no core system is configured; the portal's own records are the system of record
//
// Contract: GET {CORE_POLICY_API_URL}/policies/{policyNo} with "Authorization: Bearer {CORE_POLICY_API_KEY}" returns the
// JSON described by CorePolicySchema below (amounts in paise, dates as YYYY-MM-DD). 404 means the core system does not
// know the policy. Documented in docs/integrations/core-policy-api.md.

import { z } from 'zod';
import type { CoverageInput } from '../engines/types.ts';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const paise = z.number().int().nonnegative();

export const CorePolicySchema = z.object({
  policyNo: z.string().min(1),
  status: z.enum(['active', 'grace', 'lapsed', 'cancelled', 'expired', 'renewed', 'ported_out']),
  periodStart: day,
  periodEnd: day,
  firstInception: day,
  premiumMode: z.enum(['annual', 'half_yearly', 'quarterly', 'monthly']),
  /** Premium is paid for cover up to and including this day. Null when nothing is paid. */
  premiumPaidUpTo: day.nullable().optional(),
  sumInsuredPaise: paise.positive(),
  cumulativeBonusPaise: paise.default(0),
  addOns: z.array(z.string()).default([]),
  deductiblePaise: paise.default(0),
  copayPercent: z.number().int().min(0).max(100).default(0),
  wordingVersion: z.string().min(1),
  members: z.array(z.object({
    memberNo: z.string().min(1),
    name: z.string().min(1),
    dob: day,
    coveredSince: day,
    preExisting: z.array(z.string()).default([]),
    active: z.boolean().default(true),
  })).default([]),
  vehicle: z.object({
    regNo: z.string().min(1), make: z.string(), model: z.string(), cc: z.number().int().positive(),
    use: z.enum(['private', 'commercial']), manufactureYear: z.number().int(), idvPaise: paise,
  }).nullable().optional(),
  financier: z.string().nullable().optional(),
  endorsements: z.array(z.object({ no: z.string(), effectiveFrom: day, summary: z.string() })).default([]),
});
export type CorePolicy = z.infer<typeof CorePolicySchema>;

export type CoreConfig = { baseUrl: string; apiKey: string; timeoutMs: number };
export type CoreLookup =
  | { source: 'core'; system: string; fetchedAt: string; ms: number; policy: CorePolicy }
  | { source: 'core_unavailable'; system: string; reason: 'timeout' | 'network' | 'not_found' | 'unauthorised' | 'server_error' | 'invalid_response'; status?: number; ms: number }
  | { source: 'portal' };

/** The core system's address and key from the environment. Null (portal is the system of record) when not set. */
export function corePolicyConfig(env: Record<string, string | undefined> = process.env): CoreConfig | null {
  const baseUrl = env.CORE_POLICY_API_URL?.trim();
  const apiKey = env.CORE_POLICY_API_KEY?.trim();
  if (!baseUrl || !apiKey) return null;
  if (!/^https:\/\//.test(baseUrl) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?/.test(baseUrl)) return null; // keys travel over TLS only
  const timeoutMs = Math.min(15_000, Math.max(500, Number(env.CORE_POLICY_TIMEOUT_MS ?? 4000) || 4000));
  return { baseUrl: baseUrl.replace(/\/+$/, ''), apiKey, timeoutMs };
}

/** Asks the core system for one policy. Never throws; a failure is an outcome. */
export async function fetchCorePolicy(policyNo: string, opts: { config?: CoreConfig | null; fetchImpl?: typeof fetch; now?: () => Date } = {}): Promise<CoreLookup> {
  const config = opts.config === undefined ? corePolicyConfig() : opts.config;
  if (!config) return { source: 'portal' };
  const system = new URL(config.baseUrl).host;
  const started = Date.now();
  const ms = () => Date.now() - started;
  const doFetch = opts.fetchImpl ?? fetch;
  let res: Response;
  try {
    res = await doFetch(`${config.baseUrl}/policies/${encodeURIComponent(policyNo)}`, {
      headers: { Authorization: `Bearer ${config.apiKey}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(config.timeoutMs),
      cache: 'no-store',
    });
  } catch (error) {
    const timeout = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
    return { source: 'core_unavailable', system, reason: timeout ? 'timeout' : 'network', ms: ms() };
  }
  if (res.status === 404) return { source: 'core_unavailable', system, reason: 'not_found', status: 404, ms: ms() };
  if (res.status === 401 || res.status === 403) return { source: 'core_unavailable', system, reason: 'unauthorised', status: res.status, ms: ms() };
  if (!res.ok) return { source: 'core_unavailable', system, reason: 'server_error', status: res.status, ms: ms() };
  const parsed = CorePolicySchema.safeParse(await res.json().catch(() => null));
  if (!parsed.success || parsed.data.policyNo !== policyNo) return { source: 'core_unavailable', system, reason: 'invalid_response', status: res.status, ms: ms() };
  return { source: 'core', system, fetchedAt: (opts.now?.() ?? new Date()).toISOString(), ms: ms(), policy: parsed.data };
}

export type CoreDifference = { field: string; portal: string; core: string };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** IST calendar day of a timestamp. Claim rows carry pg Date objects at run time even where typed as strings. */
const istDay = (value: string | Date) => new Date(new Date(value).getTime() + 330 * 60_000).toISOString().slice(0, 10);
const setOf = (xs: string[]) => [...new Set(xs)].sort();

/**
 * Pure: the coverage input with the core system's policy in place of the portal's copy, and every material
 * difference between the two. `memberNo` picks the claimant from the core member list.
 */
export function applyCorePolicy(input: CoverageInput, core: CorePolicy, memberNo: string | null): { input: CoverageInput; differences: CoreDifference[] } {
  const p = input.policy;
  const differences: CoreDifference[] = [];
  const note = (field: string, portal: unknown, coreValue: unknown) => {
    if (!same(portal, coreValue)) differences.push({ field, portal: String(Array.isArray(portal) ? portal.join(', ') : portal ?? ''), core: String(Array.isArray(coreValue) ? coreValue.join(', ') : coreValue ?? '') });
  };
  note('status', p.status, core.status);
  note('period start', p.periodStart, core.periodStart);
  note('period end', p.periodEnd, core.periodEnd);
  note('continuous cover since', p.firstInception, core.firstInception);
  note('sum insured (paise)', p.sumInsuredPaise, core.sumInsuredPaise);
  note('cumulative bonus (paise)', p.cumulativeBonusPaise, core.cumulativeBonusPaise);
  note('add-ons', setOf(p.addOns), setOf(core.addOns));
  note('deductible (paise)', p.deductiblePaise, core.deductiblePaise);
  note('co-payment %', p.copayPercent, core.copayPercent);
  note('wording', p.wordingVersion, core.wordingVersion);

  const incidentDay = istDay(input.claim.incidentAt);
  const premiumReceived = core.premiumPaidUpTo === undefined
    ? !['lapsed', 'cancelled'].includes(core.status)
    : core.premiumPaidUpTo !== null && core.premiumPaidUpTo >= incidentDay;
  note('premium received for the loss date', p.premiumReceived, premiumReceived);

  const policy: CoverageInput['policy'] = {
    ...p,
    status: core.status, periodStart: core.periodStart, periodEnd: core.periodEnd, firstInception: core.firstInception,
    premiumMode: core.premiumMode, premiumReceived, sumInsuredPaise: core.sumInsuredPaise, cumulativeBonusPaise: core.cumulativeBonusPaise,
    addOns: core.addOns, deductiblePaise: core.deductiblePaise, copayPercent: core.copayPercent, wordingVersion: core.wordingVersion,
    financier: core.financier === undefined ? p.financier : core.financier,
  };
  if (p.vehicle && core.vehicle) {
    note('registration number', p.vehicle.regNo, core.vehicle.regNo);
    note('IDV (paise)', p.vehicle.idvPaise, core.vehicle.idvPaise);
    policy.vehicle = { ...core.vehicle };
  }

  let member = input.member;
  if (input.member && memberNo) {
    const m = core.members.find((x) => x.memberNo === memberNo);
    if (!m || !m.active) {
      differences.push({ field: 'claimant on the policy', portal: input.member.name, core: m ? 'not active' : 'not listed' });
    } else {
      note('claimant covered since', input.member.coveredSince, m.coveredSince);
      note('claimant pre-existing conditions', setOf(input.member.preExisting), setOf(m.preExisting));
      member = { ...input.member, dob: m.dob, coveredSince: m.coveredSince, preExisting: m.preExisting };
    }
  }
  return { input: { ...input, policy, member }, differences };
}
