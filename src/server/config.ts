// Configuration registry reader (§10.3, §22). Thresholds, SLAs, checklists, templates, offers and the
// authority matrix are versioned rows in insure.config_items; only the `live` version is used by decisions,
// and every decision stores the version it used.

import type { Db } from './db.ts';
import { readDb } from './db.ts';

export type ConfigKind = 'rule_set' | 'threshold' | 'template' | 'checklist' | 'offer' | 'sla' | 'reason_codes' | 'authority_matrix' | 'feature_flag' | 'branding' | 'cadence';

export type LiveConfig<T> = { id: string; version: number; body: T; ref: string };

const cache = new Map<string, { value: LiveConfig<unknown> | null; at: number }>();
const TTL = 10_000;

export function invalidateConfig() {
  cache.clear();
}

export async function liveConfig<T>(kind: ConfigKind, key: string, db: Db = readDb()): Promise<LiveConfig<T>> {
  const found = await maybeLiveConfig<T>(kind, key, db);
  if (!found) throw new Error(`No live configuration for ${kind}/${key}`);
  return found;
}

export async function maybeLiveConfig<T>(kind: ConfigKind, key: string, db: Db = readDb()): Promise<LiveConfig<T> | null> {
  const cacheKey = `${kind}/${key}`;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < TTL) return hit.value as LiveConfig<T> | null;
  const row = await db.maybe<{ id: string; version: number; body: T }>(
    "select id, version, body from insure.config_items where kind = $1 and key = $2 and state = 'live'",
    [kind, key],
  );
  const value = row ? { id: row.id, version: row.version, body: row.body, ref: `${kind}:${key}@v${row.version}` } : null;
  cache.set(cacheKey, { value, at: Date.now() });
  return value;
}

export async function liveConfigsOfKind<T>(kind: ConfigKind, db: Db = readDb()): Promise<Array<LiveConfig<T> & { key: string }>> {
  const rows = await db.query<{ id: string; key: string; version: number; body: T }>(
    "select id, key, version, body from insure.config_items where kind = $1 and state = 'live' order by key",
    [kind],
  );
  return rows.map((r) => ({ id: r.id, key: r.key, version: r.version, body: r.body, ref: `${kind}:${r.key}@v${r.version}` }));
}

// ---------------------------------------------------------------- typed shapes of the main config bodies

export type ClaimThresholds = {
  stpCapPaise: Record<string, number>;          // by claim type: cashless, reimbursement, own_damage
  fastLaneMaxPaise: number;
  standardMaxPaise: number;
  confidenceThreshold: number;                  // general fields
  amountConfidenceThreshold: number;            // amount / bill line fields (stricter, §6.2)
  samplingRatePercent: number;                  // STP audit sampling
  dailyStpCapPaise: number;
  providerDailyStpCapPaise: number;
  estimateTolerancePercent: number;             // motor garage vs guided estimate
  partnerAccessDaysAfterClosure: number;
  coolingOffDays: number;
  queryDeadlineDays: number;
  queryReminderDays: number[];                  // [1, 3, 7]
  bankRatePercent: number;                      // for delay interest (bank rate + 2%)
  investigationDays: number;
  outerBounds: { stpCapMaxPaise: number; samplingMinPercent: number; confidenceMin: number };
  // §6.10 payment controls: per transaction, per payee per day, per releaser per day; STP auto-release ceiling.
  paymentLimits?: { perTransactionMaxPaise: number; perPayeeDailyMaxPaise: number; perReleaserDailyMaxPaise: number; autoReleaseMaxPaise: number };
  nameMatchMinScore?: number;
  totalLossPercentOfIdv?: number;
  surveyThresholdPaise?: number;
};

export type RenewalThresholds = {
  highValueThresholdPaise: number;
  weeklyContactCap: number;
  offerBudgetPaise: number;
  discountCapPercent: number;
  seniorCapPercent: number;
  quoteValidityDays: number;
  leadUntouchedDays: number;
  controlGroupPercent: number;
  renewalWindowDays: number;                    // T-90
};

export type SlaConfig = Record<string, { minutes?: number; hours?: number; days?: number; escalateAtMinutes?: number; label: string; regulatory: boolean }>;

export type AuthorityMatrix = {
  levels: Record<'L1' | 'L2' | 'L3', number>;
  roleLevels: Record<string, 'L1' | 'L2' | 'L3' | 'committee' | 'none'>;
};

export type ChecklistItem = {
  code: string;
  label: { en: string; hi: string };
  mandatory: boolean;
  source: 'customer' | 'hospital' | 'garage' | 'insurer' | 'surveyor';
  why: { en: string; hi: string };
  sample?: string;
  heldOnFile?: boolean;   // the insurer already has it — never ask the customer (§6.2)
  catastropheRelaxed?: boolean;
};

export type MessageTemplate = {
  category: 'service' | 'transactional' | 'renewal' | 'marketing' | 'statutory';
  channels: Array<'whatsapp' | 'sms' | 'email' | 'app' | 'voice'>;
  compliance: 'approved' | 'pending';
  en: { subject: string; body: string };
  hi: { subject: string; body: string };
};

export type OfferCatalogue = {
  offers: Array<{ code: string; label: string; kind: 'discount_percent' | 'free_addon' | 'instalments' | 'deductible_option'; value: number; maxPercent: number; eligibility: string; why: string }>;
  budgetPaise: number;
};

export function minutesOf(entry: { minutes?: number; hours?: number; days?: number }): number {
  return (entry.minutes ?? 0) + (entry.hours ?? 0) * 60 + (entry.days ?? 0) * 1440;
}
