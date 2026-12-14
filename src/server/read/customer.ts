// Read models for the customer portal (C2–C17). Every query is scoped to the signed-in customer through
// claimScope() and their party_id, so a customer only ever reads their own records. Pages call these through
// read() after requirePortal('customer'); nothing here mutates.
import type { Db } from '../db.ts';
import type { UserActor, ClaimStatus, RenewalStatus } from '../core/types.ts';
import { claimScope } from '../policy.ts';
import type { StoredExtraction } from '../../lib/document-reading.ts';

export type Money = number;

const ownClaims = (actor: UserActor, from: number, nowIso: string) => claimScope(actor, from, nowIso);

// ------------------------------------------------------------------ dashboard (C2)

export type PolicyCard = {
  id: string; policyNo: string; line: 'health' | 'motor'; plan: string; status: string; periodEnd: string;
  sumInsuredPaise: number; bonusPaise: number; renewalNo: string | null; renewalDue: string | null; daysToRenewal: number | null;
};
export type ClaimCard = {
  claimNo: string; line: 'health' | 'motor'; type: string; status: ClaimStatus; statusChangedAt: string | null;
  slaDueAt: string | null; slaStartedAt: string | null; slaPausedAt: string | null; slaCode: string | null; claimedPaise: number | null; holder: string | null;
  /** Settlement money confirmed by the bank, on the claims list only. */
  paidPaise?: number | null;
};

export async function customerDashboard(db: Db, actor: UserActor, at: Date): Promise<{
  policies: PolicyCard[]; openClaims: ClaimCard[]; unreadNotifications: number; pendingActions: number;
}> {
  const nowIso = at.toISOString();
  const partyId = actor.partyId;
  const scope = ownClaims(actor, 1, nowIso);
  const [policies, claims, unread, queries] = await Promise.all([
    db.query<PolicyCard>(
      `select p.id, p.policy_no as "policyNo", p.line, p.plan_name as plan, p.status, p.period_end::text as "periodEnd",
              p.sum_insured_paise as "sumInsuredPaise", p.cumulative_bonus_paise as "bonusPaise",
              r.renewal_no as "renewalNo", r.due_date::text as "renewalDue",
              case when r.due_date is not null then (r.due_date - ($2::timestamptz at time zone 'Asia/Kolkata')::date) end as "daysToRenewal"
         from insure.policies p
         left join lateral (select renewal_no, due_date from insure.renewals r where r.policy_id = p.id and r.status not in ('issued','lost','ported_out','cancelled') order by due_date limit 1) r on true
        where p.party_id = $1 order by (p.status = 'active') desc, p.period_end`, [partyId, nowIso]),
    db.query<ClaimCard>(
      `select c.claim_no as "claimNo", c.line, c.claim_type as type, c.status, c.status_changed_at::text as "statusChangedAt",
              c.sla_due_at::text as "slaDueAt", c.sla_started_at::text as "slaStartedAt", c.sla_paused_at::text as "slaPausedAt", c.sla_code as "slaCode",
              c.claimed_paise as "claimedPaise",
              coalesce(u.display_name, 'Our claims team') as holder
         from insure.claims c
         join insure.policies p on p.id = c.policy_id
         join insure.parties py on py.id = p.party_id
         left join insure.users u on u.id = c.assigned_to
        where c.status not in ('draft','paid','closed','closed_awaiting_documents','rejected','withdrawn') and ${scope.sql}
        order by c.sla_due_at nulls last limit 6`, [...scope.params]),
    db.query<{ n: number }>(
      "select count(*)::int as n from insure.communications where party_id = $1 and channel = 'app' and read_at is null and status in ('sent','delivered')", [partyId]),
    db.query<{ n: number }>(
      `select count(*)::int as n from insure.claim_queries q join insure.claims c on c.id = q.claim_id join insure.policies p on p.id = c.policy_id
        where p.party_id = $1 and q.status = 'open' and q.addressed_to = 'customer'`, [partyId]),
  ]);
  return { policies, openClaims: claims.map(maskCard), unreadNotifications: unread[0]?.n ?? 0, pendingActions: queries[0]?.n ?? 0 };
}

// ------------------------------------------------------------------ policies (C3)

export async function customerPolicies(db: Db, actor: UserActor): Promise<PolicyCard[]> {
  return db.query<PolicyCard>(
    `select p.id, p.policy_no as "policyNo", p.line, p.plan_name as plan, p.status, p.period_end::text as "periodEnd",
            p.sum_insured_paise as "sumInsuredPaise", p.cumulative_bonus_paise as "bonusPaise", null as "renewalNo", null as "renewalDue", null as "daysToRenewal"
       from insure.policies p where p.party_id = $1 order by p.period_end desc`, [actor.partyId]);
}

export type PolicyDetail = {
  id: string; policyNo: string; line: 'health' | 'motor'; plan: string; productCode: string; status: string;
  periodStart: string; periodEnd: string; firstInception: string; sumInsuredPaise: number; bonusPaise: number;
  ncbPercent: number; premiumPaise: number; deductiblePaise: number; copayPercent: number; wordingVersion: string;
  addOns: string[]; eCardNo: string | null; risk: Record<string, unknown>; financier: string | null;
  members: Array<{ id: string; name: string; relation: string; dob: string; coveredSince: string; preExisting: string[]; eCardNo: string | null }>;
  nominees: Array<{ name: string; relation: string; sharePercent: number; status: string }>;
};

export async function customerPolicy(db: Db, actor: UserActor, policyNo: string): Promise<PolicyDetail | null> {
  const policy = await db.maybe<Omit<PolicyDetail, 'members' | 'nominees'>>(
    `select p.id, p.policy_no as "policyNo", p.line, p.plan_name as plan, p.product_code as "productCode", p.status,
            p.period_start::text as "periodStart", p.period_end::text as "periodEnd", p.first_inception::text as "firstInception",
            p.sum_insured_paise as "sumInsuredPaise", p.cumulative_bonus_paise as "bonusPaise", p.ncb_percent as "ncbPercent",
            p.premium_paise as "premiumPaise", p.deductible_paise as "deductiblePaise", p.copay_percent as "copayPercent",
            p.wording_version as "wordingVersion", p.add_ons as "addOns", p.e_card_no as "eCardNo", p.risk, p.financier
       from insure.policies p where p.policy_no = $1 and p.party_id = $2`, [policyNo, actor.partyId]);
  if (!policy) return null;
  const [members, nominees] = await Promise.all([
    db.query<PolicyDetail['members'][number]>(
      `select id, name, relation, dob::text, covered_since::text as "coveredSince", pre_existing as "preExisting", e_card_no as "eCardNo"
         from insure.insured_members where policy_id = $1 and active order by covered_since`, [policy.id]),
    db.query<PolicyDetail['nominees'][number]>(
      'select name, relation, share_percent as "sharePercent", entitlement_status as status from insure.nominees where policy_id = $1', [policy.id]),
  ]);
  return { ...policy, members, nominees };
}

// ------------------------------------------------------------------ claims list + tracker (C5)

export async function customerClaims(db: Db, actor: UserActor, nowIso: string): Promise<ClaimCard[]> {
  const scope = ownClaims(actor, 1, nowIso);
  const rows = await db.query<ClaimCard>(
    `select c.claim_no as "claimNo", c.line, c.claim_type as type, c.status, c.status_changed_at::text as "statusChangedAt",
            c.sla_due_at::text as "slaDueAt", c.sla_started_at::text as "slaStartedAt", c.sla_paused_at::text as "slaPausedAt", c.sla_code as "slaCode",
            c.claimed_paise as "claimedPaise", coalesce(u.display_name, 'Our claims team') as holder,
            (select sum(pm.amount_paise) from insure.payments pm
              where pm.claim_id = c.id and pm.purpose = 'claim_settlement' and pm.status = 'confirmed')::int8 as "paidPaise"
       from insure.claims c join insure.policies p on p.id = c.policy_id join insure.parties py on py.id = p.party_id
       left join insure.users u on u.id = c.assigned_to
      where c.status <> 'draft' and ${scope.sql}
      order by (c.status in ('paid','closed','rejected','withdrawn')) asc, c.status_changed_at desc nulls last`, [...scope.params]);
  return rows.map(maskCard);
}

function maskCard(card: ClaimCard): ClaimCard {
  return HIDDEN_FROM_CUSTOMER.has(card.status) ? { ...card, status: 'under_assessment', holder: null } : card;
}

export type ClaimTracker = {
  claimNo: string; line: 'health' | 'motor'; type: string; status: ClaimStatus; statusReason: string | null;
  statusChangedAt: string | null; incidentAt: string | null; reportedAt: string | null; place: string | null; description: string | null;
  claimedPaise: number | null; policyNo: string; holder: string | null; slaDueAt: string | null; slaStartedAt: string | null;
  slaPausedAt: string | null; slaLabel: string | null; priorityReason: string | null; emergency: boolean;
  timeline: Array<{ id: string; status: string; reason: string | null; at: string }>;
  openQuery: { round: number; items: Array<{ label: string; why?: string; labelHi?: string; whyHi?: string; sample?: string }>; deadlineAt: string | null; sentAt: string | null } | null;
  hasSettlement: boolean; hasCoverage: boolean;
};

export async function customerClaim(db: Db, actor: UserActor, claimNo: string, nowIso: string): Promise<ClaimTracker | null> {
  const scope = ownClaims(actor, 2, nowIso);
  const claim = await db.maybe<Omit<ClaimTracker, 'timeline' | 'openQuery' | 'hasSettlement' | 'hasCoverage'> & { id: string }>(
    `select c.id, c.claim_no as "claimNo", c.line, c.claim_type as type, c.status, c.status_reason as "statusReason",
            c.status_changed_at::text as "statusChangedAt", c.incident_at::text as "incidentAt", c.reported_at::text as "reportedAt",
            c.place, c.description, c.claimed_paise as "claimedPaise", p.policy_no as "policyNo",
            coalesce(u.display_name, 'Our claims team') as holder, c.sla_due_at::text as "slaDueAt", c.sla_started_at::text as "slaStartedAt",
            c.sla_paused_at::text as "slaPausedAt", c.sla_code as "slaLabel", c.priority_reason as "priorityReason", c.emergency
       from insure.claims c join insure.policies p on p.id = c.policy_id join insure.parties py on py.id = p.party_id
       left join insure.users u on u.id = c.assigned_to
      where c.claim_no = $1 and ${scope.sql}`, [claimNo, ...scope.params]);
  if (!claim) return null;
  const [timeline, query, settlement, coverage] = await Promise.all([
    db.query<{ id: string; status: string; reason: string | null; at: string }>(
      "select id::text, to_status as status, reason, at::text from insure.claim_status_history where claim_id = $1 order by id", [claim.id]),
    db.maybe<{ round: number; items: Array<{ label: string; why?: string; labelHi?: string; whyHi?: string; sample?: string }>; deadline_at: string | null; sent_at: string | null }>(
      "select round, items, deadline_at::text, sent_at::text from insure.claim_queries where claim_id = $1 and status = 'open' and addressed_to = 'customer' order by round desc limit 1", [claim.id]),
    db.maybe<{ x: number }>("select 1 as x from insure.decisions where claim_id = $1 and outcome in ('approved','partly_approved','overturned') limit 1", [claim.id]),
    db.maybe<{ x: number }>('select 1 as x from insure.coverage_sheets where claim_id = $1 limit 1', [claim.id]),
  ]);
  return {
    ...forCustomer(claim),
    timeline: customerTimeline(timeline),
    openQuery: query ? { round: query.round, items: query.items, deadlineAt: query.deadline_at, sentAt: query.sent_at } : null,
    hasSettlement: Boolean(settlement),
    // The cover check is a working paper until we decide: the customer sees it with the decision, like the settlement.
    hasCoverage: Boolean(coverage) && Boolean(settlement),
  };
}

// §6.7: a customer never learns that a claim is under investigation or that a rejection is being recommended.
// Those internal states read as "being assessed", and their internal reasons are dropped before data leaves the
// server (masking only in the UI would still ship the reason to the browser).
const HIDDEN_FROM_CUSTOMER = new Set(['under_investigation', 'rejection_recommended']);

function forCustomer<T extends { status: ClaimStatus; statusReason: string | null; holder: string | null }>(claim: T): T {
  if (!HIDDEN_FROM_CUSTOMER.has(claim.status)) return claim;
  return { ...claim, status: 'under_assessment', statusReason: null, holder: null };
}

function customerTimeline(rows: Array<{ id: string; status: string; reason: string | null; at: string }>) {
  const out: Array<{ id: string; status: string; reason: string | null; at: string }> = [];
  for (const row of rows) {
    const hidden = HIDDEN_FROM_CUSTOMER.has(row.status);
    const status = hidden ? 'under_assessment' : row.status;
    // consecutive identical customer-facing steps collapse into one (e.g. assessment → investigation → assessment)
    if (out.length && out[out.length - 1].status === status) continue;
    out.push({ id: row.id, status, reason: hidden ? null : row.reason, at: row.at });
  }
  return out;
}

// ------------------------------------------------------------------ documents (C6)

export async function customerDocuments(db: Db, actor: UserActor, claimNo: string, nowIso: string) {
  const scope = ownClaims(actor, 2, nowIso);
  const claim = await db.maybe<{ id: string; line: string; claim_type: string; status: string }>(
    `select c.id, c.line, c.claim_type, c.status from insure.claims c join insure.policies p on p.id = c.policy_id join insure.parties py on py.id = p.party_id
      where c.claim_no = $1 and ${scope.sql}`, [claimNo, ...scope.params]);
  if (!claim) return null;
  const [docs, queries] = await Promise.all([
    db.query<{ id: string; checklistCode: string; docType: string; fileName: string; state: string; version: number; uploadedAt: string; trust: string; extraction: StoredExtraction | null }>(
      `select id, checklist_code as "checklistCode", doc_type as "docType", file_name as "fileName", state, version, uploaded_at::text as "uploadedAt", trust,
              extraction - 'text' as extraction
         from insure.claim_documents
        where claim_id = $1 and state <> 'superseded' and investigation_id is null and source <> 'investigator'
        order by uploaded_at`, [claim.id]),
    db.query<{ id: string; round: number; status: string; items: Array<{ code: string; label: string; why?: string; labelHi?: string; whyHi?: string; sample?: string; kind?: string }>; sentAt: string | null; deadlineAt: string | null; addressedTo: string }>(
      `select id, round, status, items, sent_at::text as "sentAt", deadline_at::text as "deadlineAt", addressed_to as "addressedTo"
         from insure.claim_queries where claim_id = $1 and status in ('open','answered') order by round`, [claim.id]),
  ]);
  return { claim: { id: claim.id, line: claim.line, type: claim.claim_type, status: claim.status }, documents: docs, queries };
}

// ------------------------------------------------------------------ coverage sheet (C7) + settlement (C8)

/** The documents the customer themselves can upload for a claim (checklist items sourced from the customer). */
export async function customerUploadChecklist(db: Db, line: string, claimType: string): Promise<Array<{ code: string; label: string; why: string; mandatory: boolean }>> {
  const { liveConfig } = await import('../config.ts');
  const { checklistKey } = await import('../domain/claims/intake.ts');
  const cfg = await liveConfig<{ items: Array<{ code: string; label: { en: string }; why: { en: string }; mandatory: boolean; source: string }> }>(
    'checklist', checklistKey(line as never, claimType as never), db).catch(() => null);
  const items = cfg?.body.items.filter((i) => i.source === 'customer') ?? [];
  return items.map((i) => ({ code: i.code, label: i.label.en, why: i.why.en, mandatory: i.mandatory }));
}

export async function customerCoverage(db: Db, actor: UserActor, claimNo: string, nowIso: string) {
  const scope = ownClaims(actor, 2, nowIso);
  const claim = await db.maybe<{ id: string }>(
    `select c.id from insure.claims c join insure.policies p on p.id = c.policy_id join insure.parties py on py.id = p.party_id where c.claim_no = $1 and ${scope.sql}`, [claimNo, ...scope.params]);
  if (!claim) return null;
  const decided = await db.maybe<{ x: number }>("select 1 as x from insure.decisions where claim_id = $1 and subject = 'claim' and outcome in ('approved','partly_approved','rejected','overturned') limit 1", [claim.id]);
  if (!decided) return null;
  const sheet = await db.maybe<{ version: number; results: unknown; summary: unknown; createdAt: string }>(
    'select version, results, summary, created_at::text as "createdAt" from insure.coverage_sheets where claim_id = $1 order by version desc limit 1', [claim.id]);
  return sheet;
}

export async function customerSettlement(db: Db, actor: UserActor, claimNo: string, nowIso: string) {
  const scope = ownClaims(actor, 2, nowIso);
  const claim = await db.maybe<{ id: string; status: string; claimNo: string }>(
    `select c.id, c.status, c.claim_no as "claimNo" from insure.claims c join insure.policies p on p.id = c.policy_id join insure.parties py on py.id = p.party_id where c.claim_no = $1 and ${scope.sql}`, [claimNo, ...scope.params]);
  if (!claim) return null;
  const [assessment, decision, payments, disputes] = await Promise.all([
    db.maybe<{ id: string; totalClaimedPaise: number; totalPayablePaise: number }>(
      `select id, total_claimed_paise as "totalClaimedPaise", total_payable_paise as "totalPayablePaise" from insure.assessments where claim_id = $1 and status = 'accepted' order by version desc limit 1`, [claim.id]),
    db.maybe<{ decisionNo: string; outcome: string; amountPaise: number; decidedAt: string; decidedBy: string | null }>(
      `select d.decision_no as "decisionNo", d.outcome, d.amount_paise as "amountPaise", d.decided_at::text as "decidedAt", coalesce(u.display_name, d.decided_by_rule) as "decidedBy"
         from insure.decisions d left join insure.users u on u.id = d.decided_by_user where d.claim_id = $1 and d.subject = 'claim' and d.outcome in ('approved','partly_approved','rejected','overturned') order by d.decided_at desc limit 1`, [claim.id]),
    db.query<{ paymentNo: string; status: string; amountPaise: number; interestPaise: number; bankRef: string | null; settledAt: string | null; payeeLabel: string }>(
      `select payment_no as "paymentNo", status, amount_paise as "amountPaise", interest_paise as "interestPaise", bank_ref as "bankRef", settled_at::text as "settledAt", payee_label as "payeeLabel"
         from insure.payments where claim_id = $1 and status <> 'reissued' order by created_at desc`, [claim.id]),
    db.query<{ id: string; lineId: string; status: string }>("select id, line_id as \"lineId\", status from insure.disputes where claim_id = $1", [claim.id]),
  ]);
  const lines = assessment ? await db.query<{ id: string; description: string; category: string; claimedPaise: number; payablePaise: number; deductionPaise: number; reasonCode: string | null; clause: string | null; explanation: string | null }>(
    `select id, description, category, claimed_paise as "claimedPaise", payable_paise as "payablePaise", deduction_paise as "deductionPaise", reason_code as "reasonCode", clause, explanation
       from insure.assessment_lines where assessment_id = $1 order by line_no`, [assessment.id]) : [];
  return { claim: { status: claim.status, claimNo: claim.claimNo }, assessment, decision, lines, payments, disputes };
}

// ------------------------------------------------------------------ payments & mandates (C12)

export async function customerPayments(db: Db, actor: UserActor) {
  const partyId = actor.partyId;
  const [received, accounts, mandates] = await Promise.all([
    db.query<{ paymentNo: string; claimNo: string | null; purpose: string; amountPaise: number; interestPaise: number; status: string; settledAt: string | null; bankRef: string | null }>(
      `select pm.payment_no as "paymentNo", c.claim_no as "claimNo", pm.purpose, pm.amount_paise as "amountPaise", pm.interest_paise as "interestPaise", pm.status, pm.settled_at::text as "settledAt", pm.bank_ref as "bankRef"
         from insure.payments pm left join insure.claims c on c.id = pm.claim_id
         join insure.payee_accounts pa on pa.id = pm.payee_account_id
        where pa.owner_party_id = $1 order by pm.created_at desc limit 50`, [partyId]),
    db.query<{ id: string; holderName: string; bankName: string; accountLast4: string; status: string; coolingOffUntil: string | null; verifiedAt: string | null }>(
      `select id, holder_name as "holderName", bank_name as "bankName", account_last4 as "accountLast4", status, cooling_off_until::text as "coolingOffUntil", verified_at::text as "verifiedAt"
         from insure.payee_accounts where owner_party_id = $1 and status <> 'deactivated' order by created_at desc`, [partyId]),
    db.query<{ id: string; status: string; rail: string; nextDebitAt: string | null; amountPaise: number | null; maxAmountPaise: number; policyNo: string | null }>(
      `select m.id, m.status, m.rail, m.next_debit_at::text as "nextDebitAt", m.next_debit_paise as "amountPaise", m.max_amount_paise as "maxAmountPaise", p.policy_no as "policyNo"
         from insure.mandates m left join insure.policies p on p.id = m.policy_id where m.party_id = $1 order by m.created_at desc`, [partyId]),
  ]);
  return { received, accounts, mandates };
}

// ------------------------------------------------------------------ renewals (C10/C11)

export type RenewalCard = {
  renewalNo: string; policyNo: string; plan: string; line: 'health' | 'motor'; status: RenewalStatus; dueDate: string;
  premiumPaise: number | null; lastYearPaise: number | null; band: string | null; referralRequired: boolean;
};

export async function customerRenewals(db: Db, actor: UserActor): Promise<RenewalCard[]> {
  return db.query<RenewalCard>(
    `select r.renewal_no as "renewalNo", p.policy_no as "policyNo", p.plan_name as plan, p.line, r.status, r.due_date::text as "dueDate",
            q.premium_paise as "premiumPaise", q.last_year_paise as "lastYearPaise", r.band, coalesce(q.referral_required, false) as "referralRequired"
       from insure.renewals r join insure.policies p on p.id = r.policy_id
       left join lateral (select total_paise as premium_paise, last_year_paise, referral_required from insure.quotes q where q.renewal_id = r.id order by version desc limit 1) q on true
      where p.party_id = $1 and r.status not in ('issued','lost','ported_out','cancelled') order by r.due_date`, [actor.partyId]);
}

// ------------------------------------------------------------------ notifications (C17) + grievances (C14)

/** C17: every proactive message on every channel (the centre mirrors SMS/WhatsApp/email sends), newest first. */
export async function customerNotifications(db: Db, actor: UserActor) {
  return db.query<{ id: string; templateKey: string; channel: string; subject: string | null; body: string; category: string; recordRef: string | null; sentAt: string; readAt: string | null }>(
    `select id, template_key as "templateKey", channel, subject, body, category, record_ref as "recordRef", sent_at::text as "sentAt", read_at::text as "readAt"
       from insure.communications where party_id = $1 and status in ('sent','delivered','read') order by sent_at desc limit 200`, [actor.partyId]);
}

export async function customerGrievances(db: Db, actor: UserActor) {
  return db.query<{ id: string; complaintNo: string; category: string; status: string; description: string; raisedAt: string; dueAt: string | null; level: string; resolution: string | null; resolvedAt: string | null }>(
    `select id, complaint_no as "complaintNo", category, status, description, raised_at::text as "raisedAt", due_at::text as "dueAt", level, resolution, resolved_at::text as "resolvedAt"
       from insure.grievances where party_id = $1 order by raised_at desc`, [actor.partyId]);
}

// ------------------------------------------------------------------ profile & consent (C15)

export async function customerProfile(db: Db, actor: UserActor) {
  const partyId = actor.partyId;
  const [party, consents, delegations, devices] = await Promise.all([
    db.maybe<{ name: string; mobile: string | null; email: string | null; address: string | null; city: string | null; state: string | null; language: string; preferredChannel: string; marketingOptOut: boolean }>(
      `select name, mobile, email, address, city, state, language, preferred_channel as "preferredChannel", marketing_opt_out as "marketingOptOut" from insure.parties where id = $1`, [partyId]),
    db.query<{ purpose: string; action: string; at: string }>(
      'select distinct on (purpose) purpose, action, at::text from insure.consents where party_id = $1 order by purpose, id desc', [partyId]),
    db.query<{ id: string; granteeName: string; scope: string[]; expiresAt: string | null }>(
      `select d.id, u.display_name as "granteeName", d.scope, d.expires_at::text as "expiresAt" from insure.delegations d join insure.users u on u.id = d.grantee_user_id
        where d.grantor_party_id = $1 and d.revoked_at is null order by d.granted_at desc`, [partyId]),
    db.query<{ id: string; device: string; method: string; at: string }>(
      'select id::text, device, method, at::text from insure.login_events where user_id = $1 order by at desc limit 8', [actor.id]),
  ]);
  return { party, consents, delegations, devices };
}

// ------------------------------------------------------------------ disclosure health-check (C16)

export async function customerDisclosures(db: Db, actor: UserActor) {
  const partyId = actor.partyId;
  const members = await db.query<{ id: string; name: string; relation: string; policyNo: string; plan: string; preExisting: string[] }>(
    `select m.id, m.name, m.relation, p.policy_no as "policyNo", p.plan_name as plan, m.pre_existing as "preExisting"
       from insure.insured_members m join insure.policies p on p.id = m.policy_id
      where p.party_id = $1 and p.line = 'health' and m.active and p.status = 'active' order by p.policy_no, m.covered_since`, [partyId]);
  if (!members.length) return { members: [] as Array<{ id: string; name: string; relation: string; policyNo: string; plan: string; preExisting: string[]; disclosures: Array<{ condition: string; status: string; diagnosedOn: string | null; declaredAt: string; waitingUntil: string | null }> }> };
  const ids = members.map((m) => m.id);
  const disclosures = await db.query<{ memberId: string; condition: string; status: string; diagnosedOn: string | null; declaredAt: string; waitingUntil: string | null }>(
    `select member_id as "memberId", condition, status, diagnosed_on::text as "diagnosedOn", declared_at::text as "declaredAt", waiting_until::text as "waitingUntil"
       from insure.disclosures where member_id = any($1::uuid[]) order by declared_at desc`, [ids]);
  return {
    members: members.map((m) => ({ ...m, disclosures: disclosures.filter((d) => d.memberId === m.id).map(({ memberId, ...rest }) => rest) })),
  };
}

// ------------------------------------------------------------------ policy change requests (C15)
export type PolicyChangeRow = { requestNo: string; kind: string; policyNo: string | null; summary: string | null; status: string; raisedAt: string; completedAt: string | null };

/** The customer's own policy-change (service) requests, newest first. */
export async function customerServiceRequests(db: Db, actor: UserActor): Promise<PolicyChangeRow[]> {
  return db.query<PolicyChangeRow>(
    `select s.request_no as "requestNo", s.kind, p.policy_no as "policyNo", s.details ->> 'summary' as summary,
            s.status, s.raised_at::text as "raisedAt", s.completed_at::text as "completedAt"
       from insure.service_requests s left join insure.policies p on p.id = s.policy_id
      where s.party_id = $1 order by s.raised_at desc`, [actor.partyId]);
}
