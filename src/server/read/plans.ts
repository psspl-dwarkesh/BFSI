// Read models for Plans in the customer portal: the customer's own plans and benefits, the plan comparison, the buy
// form, an application in progress, and (for the underwriter's desk) the referred applications. Customer reads are
// scoped to the customer's party in SQL; someone else's policy or application reads as not found.

import type { Db } from '../db.ts';
import type { Line, UserActor } from '../core/types.ts';
import { hasRole } from '../core/types.ts';
import { ADD_ON_LABELS } from '../engines/product-rules.ts';
import { isoDate } from '../clock.ts';
import { policyBenefits, type PolicyBenefits, type PolicyFacts } from '../domain/sales/benefits.ts';
import { findPlan, planForPolicy, type Plan } from '../domain/sales/catalogue.ts';
import { examplePrice, planFacts, type PlanFacts } from '../domain/sales/compare.ts';
import {
  OPEN_STATUSES, PROPOSAL_SELECT, latestQuote, loadPlanCatalogue, quoteIsCurrent,
  type ProposalRow, type ProposalStatus,
} from '../domain/sales/common.ts';
import { addOnLabel, addOnRatePercent, memberAge, offeredAddOns, type SaleLine, type SaleOptions } from '../domain/sales/pricing.ts';
import type { Declarations, ReferralReason } from '../domain/sales/underwriting.ts';
import type { Bilingual } from '../engines/types.ts';

const POLICY_COLUMNS = `
  p.id, p.policy_no as "policyNo", p.line, p.plan_name as "planName", p.status, p.product_code as "productCode", pr.name as "productName",
  pr.rules as "productRules", p.wording_version as "wordingVersion", p.period_start::text as "periodStart", p.period_end::text as "periodEnd",
  p.first_inception::text as "firstInception", p.sum_insured_paise as "sumInsuredPaise", p.cumulative_bonus_paise as "bonusPaise",
  p.ncb_percent as "ncbPercent", p.deductible_paise as "deductiblePaise", p.copay_percent as "copayPercent", p.add_ons as "addOns",
  p.risk || jsonb_build_object('premiumMode', p.premium_mode) as risk, p.is_group as "isGroup"`;

type PolicyRow = Omit<PolicyFacts, 'members'> & { id: string };

async function membersOf(db: Db, policyIds: string[]): Promise<Map<string, PolicyFacts['members']>> {
  if (!policyIds.length) return new Map();
  const rows = await db.query<{ policyId: string; name: string; relation: string; dob: string; coveredSince: string; preExisting: string[] }>(
    `select policy_id::text as "policyId", name, relation, dob::text as dob, covered_since::text as "coveredSince", pre_existing as "preExisting"
       from insure.insured_members where policy_id = any($1::uuid[]) and active order by member_no`, [policyIds]);
  const out = new Map<string, PolicyFacts['members']>();
  for (const r of rows) out.set(r.policyId, [...(out.get(r.policyId) ?? []), { name: r.name, relation: r.relation, dob: r.dob, coveredSince: r.coveredSince, preExisting: r.preExisting }]);
  return out;
}

function planCodeOf(risk: Record<string, unknown>): string | null {
  return typeof risk.planCode === 'string' ? risk.planCode : null;
}

// ------------------------------------------------------------------ my plans (overview)

export type ProposalCard = {
  proposalNo: string; planName: string; planCode: string; line: Line; status: ProposalStatus; totalPaise: number | null; createdAt: string; policyNo: string | null;
};

export type PlansOverview = {
  policies: Array<PolicyBenefits & { renewalNo: string | null }>;
  proposals: ProposalCard[];
  catalogue: Array<{ code: string; line: Line; name: Bilingual; summary: Bilingual; fromPaise: number; assumption: Bilingual; own: boolean }>;
};

export async function customerPlansOverview(db: Db, actor: UserActor, at: Date): Promise<PlansOverview> {
  if (!actor.partyId) return { policies: [], proposals: [], catalogue: [] };
  const today = isoDate(at);
  const [rows, proposals, { catalogue }] = await Promise.all([
    db.query<PolicyRow & { renewalNo: string | null }>(
      `select ${POLICY_COLUMNS},
              (select r.renewal_no from insure.renewals r where r.policy_id = p.id and r.status not in ('issued','lost','ported_out','cancelled','declined') order by r.due_date desc limit 1) as "renewalNo"
         from insure.policies p join insure.products pr on pr.code = p.product_code
        where p.party_id = $1 and p.status in ('active', 'grace')
        order by p.line, p.period_end`, [actor.partyId]),
    customerProposals(db, actor),
    loadPlanCatalogue(db),
  ]);
  const members = await membersOf(db, rows.map((r) => r.id));
  const policies = rows.map((r) => {
    const plan = planForPolicy(catalogue, { line: r.line, planName: r.planName, planCode: planCodeOf(r.risk) });
    return { ...policyBenefits({ ...r, members: members.get(r.id) ?? [] }, plan, today), renewalNo: r.renewalNo };
  });
  const own = new Set(policies.map((p) => p.plan?.code).filter(Boolean));
  return {
    policies,
    proposals,
    catalogue: catalogue.plans.map((plan) => {
      const ex = examplePrice(plan, today);
      return { code: plan.code, line: plan.line, name: plan.name, summary: plan.summary, fromPaise: ex.totalPaise, assumption: ex.assumption, own: own.has(plan.code) };
    }),
  };
}

export async function customerProposals(db: Db, actor: UserActor): Promise<ProposalCard[]> {
  if (!actor.partyId) return [];
  return db.query<ProposalCard>(
    `select p.proposal_no as "proposalNo", p.plan_name as "planName", p.plan_code as "planCode", p.line, p.status,
            (select q.total_paise from insure.proposal_quotes q where q.proposal_id = p.id order by q.version desc limit 1) as "totalPaise",
            p.created_at::text as "createdAt", pol.policy_no as "policyNo"
       from insure.proposals p left join insure.policies pol on pol.id = p.policy_id
      where p.party_id = $1
      order by (p.status = any($2::text[])) desc, p.created_at desc limit 20`, [actor.partyId, OPEN_STATUSES]);
}

// ------------------------------------------------------------------ one policy's benefits

export async function customerPolicyBenefits(db: Db, actor: UserActor, policyNo: string, at: Date): Promise<PolicyBenefits | null> {
  if (!actor.partyId) return null;
  const row = await db.maybe<PolicyRow>(
    `select ${POLICY_COLUMNS} from insure.policies p join insure.products pr on pr.code = p.product_code where p.policy_no = $1 and p.party_id = $2`,
    [policyNo, actor.partyId]);
  if (!row) return null;
  const [members, { catalogue }] = await Promise.all([membersOf(db, [row.id]), loadPlanCatalogue(db)]);
  const plan = planForPolicy(catalogue, { line: row.line, planName: row.planName, planCode: planCodeOf(row.risk) });
  return policyBenefits({ ...row, members: members.get(row.id) ?? [] }, plan, isoDate(at));
}

// ------------------------------------------------------------------ compare

export type ComparisonColumn = PlanFacts & { own: boolean; fromPaise: number; assumption: Bilingual };
export type PlanComparison = { health: ComparisonColumn[]; motor: ComparisonColumn[]; ownPlans: Array<{ policyNo: string; planName: string; code: string | null }>; catalogueRef: string };

export async function planComparison(db: Db, actor: UserActor, at: Date): Promise<PlanComparison> {
  const today = isoDate(at);
  const [{ catalogue, ref }, products, held] = await Promise.all([
    loadPlanCatalogue(db),
    db.query<{ code: string; rules: unknown }>('select code, rules from insure.products'),
    actor.partyId
      ? db.query<{ policyNo: string; planName: string; line: Line; risk: Record<string, unknown> }>(
        `select policy_no as "policyNo", plan_name as "planName", line, risk from insure.policies where party_id = $1 and status in ('active','grace') order by line, policy_no`, [actor.partyId])
      : Promise.resolve([]),
  ]);
  const rulesOf = new Map(products.map((p) => [p.code, p.rules]));
  const ownPlans = held.map((h) => ({ policyNo: h.policyNo, planName: h.planName, code: planForPolicy(catalogue, { line: h.line, planName: h.planName, planCode: planCodeOf(h.risk) })?.code ?? null }));
  const own = new Set(ownPlans.map((o) => o.code).filter(Boolean));
  const column = (plan: Plan): ComparisonColumn => {
    const ex = examplePrice(plan, today);
    return { ...planFacts(plan, rulesOf.get(plan.productCode)), own: own.has(plan.code), fromPaise: ex.totalPaise, assumption: ex.assumption };
  };
  return {
    health: catalogue.plans.filter((p) => p.line === 'health').map(column),
    motor: catalogue.plans.filter((p) => p.line === 'motor').map(column),
    ownPlans,
    catalogueRef: ref,
  };
}

// ------------------------------------------------------------------ buy form

export type BuyView = {
  plan: Plan;
  facts: PlanFacts;
  example: { totalPaise: number; assumption: Bilingual };
  addOns: Array<{ code: string; label: Bilingual; effect: Bilingual | null; ratePercent: number }>;
  prefill: { name: string; dob: string | null; gender: string | null };
  today: string;
};

export async function buyPlanView(db: Db, actor: UserActor, planCode: string, at: Date): Promise<BuyView | null> {
  const [{ catalogue }, party] = await Promise.all([
    loadPlanCatalogue(db),
    actor.partyId ? db.maybe<{ name: string; dob: string | null; gender: string | null }>('select name, dob::text as dob, gender from insure.parties where id = $1', [actor.partyId]) : Promise.resolve(null),
  ]);
  const plan = findPlan(catalogue, planCode);
  if (!plan) return null;
  const product = await db.maybe<{ rules: unknown }>('select rules from insure.products where code = $1', [plan.productCode]);
  if (!product) return null;
  const today = isoDate(at);
  const ex = examplePrice(plan, today);
  return {
    plan,
    facts: planFacts(plan, product.rules),
    example: { totalPaise: ex.totalPaise, assumption: ex.assumption },
    addOns: plan.addOns.map((code) => ({ code, label: addOnLabel(code), effect: ADD_ON_LABELS[code]?.effect ?? ADD_ON_LABELS[code === 'rsa' ? 'roadside_assistance' : code]?.effect ?? null, ratePercent: addOnRatePercent(code) })),
    prefill: { name: party?.name ?? actor.name, dob: party?.dob ?? null, gender: party?.gender ?? null },
    today,
  };
}

// ------------------------------------------------------------------ an application

export type ProposalView = {
  proposalNo: string;
  status: ProposalStatus;
  statusReason: string | null;
  line: Line;
  planCode: string;
  planName: Bilingual;
  plan: Plan | null;
  facts: PlanFacts | null;
  createdAt: string;
  members: Array<{ index: number; name: string; relation: string; dob: string; age: number }>;
  vehicle: ProposalRow['details']['vehicle'];
  nominee: ProposalRow['details']['nominee'];
  options: SaleOptions;
  quote: null | {
    id: string; version: number; lines: SaleLine[]; premiumPaise: number; taxRatePercent: number; taxPaise: number; totalPaise: number; coverPaise: number;
    ncbPercent: number; loadingPercent: number; expiresAt: string; current: boolean; startDay: string | null; createdAt: string;
  };
  addOnMenu: Array<{ code: string; label: Bilingual; effect: Bilingual | null; ratePercent: number }>;
  declarations: Declarations | null;
  declaredAt: string | null;
  referral: { reasons: ReferralReason[]; dueAt: string | null } | null;
  decision: { outcome: string; loadingPercent: number; note: string | null; at: string; byPerson: boolean } | null;
  reviewed: boolean;
  can: { changeChoices: boolean; answer: boolean; pay: boolean; cancel: boolean; refresh: boolean; retryIssuance: boolean };
  lastAttempt: { receiptNo: string; status: string; reason: string | null; amountPaise: number; method: string; at: string } | null;
  receipt: { receiptNo: string; amountPaise: number; method: string; paidAt: string } | null;
  policy: { policyNo: string; periodStart: string; periodEnd: string } | null;
  defaultMethod: 'upi' | 'card' | 'netbanking';
};

export async function customerProposal(db: Db, actor: UserActor, proposalNo: string, at: Date): Promise<ProposalView | null> {
  if (!actor.partyId) return null;
  const row = await db.maybe<ProposalRow>(`${PROPOSAL_SELECT} where p.proposal_no = $1 and p.party_id = $2`, [proposalNo, actor.partyId]);
  if (!row) return null;
  return proposalView(db, row, at, actor.partyId);
}

async function proposalView(db: Db, row: ProposalRow, at: Date, partyId: string): Promise<ProposalView> {
  const today = isoDate(at);
  const [{ catalogue }, quote, product, decision, task, attempts, policy, lastMethod] = await Promise.all([
    loadPlanCatalogue(db),
    latestQuote(db, row.id),
    db.maybe<{ rules: unknown }>('select rules from insure.products where code = $1', [row.product_code]),
    db.maybe<{ outcome: string; loading_percent: number; note: string | null; at: string; by_person: boolean }>(
      `select outcome, loading_percent, note, decided_at::text as at, decided_by_user is not null as by_person from insure.proposal_decisions
        where proposal_id = $1 order by seq desc limit 1`, [row.id]),
    db.maybe<{ due_at: string | null }>(
      "select due_at::text as due_at from insure.tasks where record_id = $1 and type = 'proposal_underwriting' and status in ('open','in_progress') order by created_at desc limit 1", [row.id]),
    db.query<{ receipt_no: string; status: string; failure_reason: string | null; amount_paise: number; method: string; at: string }>(
      `select receipt_no, status, failure_reason, amount_paise, method, coalesce(completed_at, initiated_at)::text as at
         from insure.proposal_payments where proposal_id = $1 order by initiated_at desc limit 5`, [row.id]),
    row.policy_id
      ? db.maybe<{ policyNo: string; periodStart: string; periodEnd: string }>(
        'select policy_no as "policyNo", period_start::text as "periodStart", period_end::text as "periodEnd" from insure.policies where id = $1', [row.policy_id])
      : Promise.resolve(null),
    db.maybe<{ method: string }>(
      `select method from (
         select pp.method, pp.completed_at from insure.premium_payments pp join insure.policies p on p.id = pp.policy_id
          where p.party_id = $1 and pp.status = 'success' and pp.method in ('upi','card','netbanking')
         union all
         select x.method, x.completed_at from insure.proposal_payments x join insure.proposals y on y.id = x.proposal_id
          where y.party_id = $1 and x.status = 'success') m
        order by completed_at desc nulls last limit 1`, [partyId]),
  ]);
  const plan = findPlan(catalogue, row.plan_code);
  const current = quote ? quoteIsCurrent(quote, at) : false;
  const success = attempts.find((a) => a.status === 'success') ?? null;
  const last = attempts[0] ?? null;
  const reviewed = row.decided_by !== null;
  const offered = plan ? offeredAddOns(plan, row.details.vehicle ?? null, typeof quote?.inputs.startDay === 'string' ? quote.inputs.startDay : today) : [];
  const open = ['quoted', 'accepted', 'payment_failed'].includes(row.status);
  return {
    proposalNo: row.proposal_no,
    status: row.status,
    statusReason: row.status_reason,
    line: row.line,
    planCode: row.plan_code,
    planName: plan?.name ?? { en: row.plan_name, hi: row.plan_name },
    plan,
    facts: plan && product ? planFacts(plan, product.rules) : null,
    createdAt: row.created_at,
    members: (row.details.members ?? []).map((m, index) => ({ index, name: m.name, relation: m.relation, dob: m.dob, age: memberAge(m, today) })),
    vehicle: row.details.vehicle ?? null,
    nominee: row.details.nominee,
    options: row.options,
    quote: quote ? {
      id: quote.id, version: quote.version, lines: quote.lines, premiumPaise: quote.premium_paise, taxRatePercent: quote.tax_rate_percent, taxPaise: quote.tax_paise,
      totalPaise: quote.total_paise, coverPaise: quote.cover_paise, ncbPercent: quote.ncb_percent, loadingPercent: quote.loading_percent, expiresAt: quote.expires_at,
      current, startDay: typeof quote.inputs.startDay === 'string' ? quote.inputs.startDay : null, createdAt: quote.created_at,
    } : null,
    addOnMenu: offered.map((code) => ({ code, label: addOnLabel(code), effect: ADD_ON_LABELS[code]?.effect ?? ADD_ON_LABELS[code === 'rsa' ? 'roadside_assistance' : code]?.effect ?? null, ratePercent: addOnRatePercent(code) })),
    declarations: row.declarations,
    declaredAt: row.declared_at,
    referral: row.status === 'referred' ? { reasons: row.referral_reasons, dueAt: task?.due_at ?? null } : null,
    decision: decision ? { outcome: decision.outcome, loadingPercent: decision.loading_percent, note: decision.outcome === 'declined' ? decision.note : null, at: decision.at, byPerson: decision.by_person } : null,
    reviewed,
    can: {
      changeChoices: open && !reviewed && plan !== null,
      answer: row.status === 'quoted' && current,
      pay: (row.status === 'accepted' || row.status === 'payment_failed') && current,
      cancel: ['quoted', 'accepted', 'payment_failed', 'referred'].includes(row.status),
      refresh: open && quote !== null && !current,
      retryIssuance: row.status === 'paid',
    },
    lastAttempt: last ? { receiptNo: last.receipt_no, status: last.status, reason: last.failure_reason, amountPaise: last.amount_paise, method: last.method, at: last.at } : null,
    receipt: success ? { receiptNo: success.receipt_no, amountPaise: success.amount_paise, method: success.method, paidAt: success.at } : null,
    policy,
    defaultMethod: (lastMethod?.method as ProposalView['defaultMethod'] | undefined) ?? 'upi',
  };
}

// ------------------------------------------------------------------ the underwriter's desk (for an ops page)

export type UnderwritingItem = { proposalNo: string; planName: string; line: Line; customer: string; reasons: ReferralReason[]; totalPaise: number | null; dueAt: string | null; referredAt: string | null };

/** Referred applications waiting for an underwriter, oldest first. Underwriters only. */
export async function underwritingQueue(db: Db, actor: UserActor): Promise<UnderwritingItem[]> {
  if (!hasRole(actor, 'underwriter')) return [];
  return db.query<UnderwritingItem>(
    `select p.proposal_no as "proposalNo", p.plan_name as "planName", p.line, py.name as customer, p.referral_reasons as reasons,
            (select q.total_paise from insure.proposal_quotes q where q.proposal_id = p.id order by q.version desc limit 1) as "totalPaise",
            (select t.due_at::text from insure.tasks t where t.record_id = p.id and t.type = 'proposal_underwriting' and t.status in ('open','in_progress') limit 1) as "dueAt",
            p.status_changed_at::text as "referredAt"
       from insure.proposals p join insure.parties py on py.id = p.party_id
      where p.status = 'referred' and p.line = any($1::text[])
        and not exists (select 1 from insure.user_conflicts uc where uc.user_id = $2 and uc.party_id = p.party_id)
      order by p.status_changed_at`, [actor.lines, actor.id]);
}

/** One referred application with what the customer declared, for the underwriter's decision. Underwriters only. */
export async function underwritingProposal(db: Db, actor: UserActor, proposalNo: string, at: Date): Promise<(ProposalView & { customer: string }) | null> {
  if (!hasRole(actor, 'underwriter')) return null;
  const row = await db.maybe<ProposalRow>(`${PROPOSAL_SELECT} where p.proposal_no = $1`, [proposalNo]);
  if (!row || actor.conflicts.includes(row.party_id)) return null;
  const view = await proposalView(db, row, at, row.party_id);
  return { ...view, customer: row.party_name };
}
