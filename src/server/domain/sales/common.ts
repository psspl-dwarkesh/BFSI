// Shared loading for new-business proposals: the live plan catalogue, the proposal row and its quotes.

import type { Db } from '../../db.ts';
import type { Line } from '../../core/types.ts';
import type { PremiumBreakdown } from '../renewals/rules.ts';
import { maybeLiveConfig } from '../../config.ts';
import { DEFAULT_PLAN_CATALOGUE, PLAN_CATALOGUE_CODE_REF, PLAN_CATALOGUE_KEY, isPlanCatalogue, type PlanCatalogue } from './catalogue.ts';
import type { MemberInput, SaleLine, SaleOptions, VehicleInput } from './pricing.ts';
import type { Declarations, ReferralReason } from './underwriting.ts';

export const PROPOSAL_STATUSES = ['quoted', 'accepted', 'referred', 'declined', 'payment_failed', 'paid', 'issued', 'cancelled'] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];
/** Statuses in which the customer still has something to do or wait for. */
export const OPEN_STATUSES: ProposalStatus[] = ['quoted', 'accepted', 'referred', 'payment_failed', 'paid'];

export type ProposalDetails = {
  members?: MemberInput[];
  vehicle?: VehicleInput | null;
  nominee: { name: string; relation: string } | null;
};

export type ProposalRow = {
  id: string;
  proposal_no: string;
  party_id: string;
  plan_code: string;
  plan_name: string;
  product_code: string;
  line: Line;
  status: ProposalStatus;
  status_reason: string | null;
  details: ProposalDetails;
  options: SaleOptions;
  declarations: Declarations | null;
  declared_at: string | null;
  cis_acknowledged_at: string | null;
  referral_reasons: ReferralReason[];
  loading_percent: number;
  decided_by: string | null;
  policy_id: string | null;
  catalogue_ref: string;
  created_by: string;
  created_at: string;
  version: number;
  party_name: string;
  kyc_status: string;
};

export const PROPOSAL_SELECT = `
  select p.id, p.proposal_no, p.party_id, p.plan_code, p.plan_name, p.product_code, p.line, p.status, p.status_reason, p.details, p.options,
         p.declarations, p.declared_at::text as declared_at, p.cis_acknowledged_at::text as cis_acknowledged_at, p.referral_reasons,
         p.loading_percent, p.decided_by::text as decided_by, p.policy_id::text as policy_id, p.catalogue_ref, p.created_by,
         p.created_at::text as created_at, p.version, py.name as party_name, py.kyc_status
    from insure.proposals p join insure.parties py on py.id = p.party_id`;

export type QuoteRow = {
  id: string;
  version: number;
  options: SaleOptions;
  lines: SaleLine[];
  breakdown: PremiumBreakdown;
  premium_paise: number;
  tax_rate_percent: number;
  tax_paise: number;
  total_paise: number;
  cover_paise: number;
  ncb_percent: number;
  loading_percent: number;
  rules_ref: string;
  config_refs: Record<string, string>;
  inputs: Record<string, unknown>;
  created_at: string;
  expires_at: string;
};

export const QUOTE_SELECT = `
  select id, version, options, lines, breakdown, premium_paise, tax_rate_percent, tax_paise, total_paise, cover_paise, ncb_percent, loading_percent,
         rules_ref, config_refs, inputs, created_at::text as created_at, expires_at::text as expires_at
    from insure.proposal_quotes`;

export async function latestQuote(db: Db, proposalId: string): Promise<QuoteRow | null> {
  return db.maybe<QuoteRow>(`${QUOTE_SELECT} where proposal_id = $1 order by version desc limit 1`, [proposalId]);
}

export function quoteIsCurrent(q: Pick<QuoteRow, 'expires_at'>, now: Date): boolean {
  return Date.parse(q.expires_at) > now.getTime();
}

/** The live plan catalogue and its reference, or the code default when none is live. */
export async function loadPlanCatalogue(db: Db): Promise<{ catalogue: PlanCatalogue; ref: string }> {
  const live = await maybeLiveConfig<PlanCatalogue>('rule_set', PLAN_CATALOGUE_KEY, db);
  if (live && isPlanCatalogue(live.body)) return { catalogue: live.body, ref: live.ref };
  return { catalogue: DEFAULT_PLAN_CATALOGUE, ref: PLAN_CATALOGUE_CODE_REF };
}

export function proposalLink(proposalNo: string): string {
  return `/c/plans/apply/${proposalNo}`;
}
