// Extra read models that fill out the customer pages (home summary, activity feed, per-policy facts, claim facts).
// Same rules as customer.ts: every query is scoped to the signed-in customer's party, nothing here mutates.
import type { Db } from '../db.ts';
import type { UserActor } from '../core/types.ts';

// Internal states a customer must never see (see customer.ts): they read as "being assessed".
const HIDDEN = new Set(['under_investigation', 'rejection_recommended']);
const maskStatus = (s: string) => (HIDDEN.has(s) ? 'under_assessment' : s);

export type ActivityItem = {
  id: string; kind: 'claim' | 'message'; at: string;
  /** Claim status code (kind = claim) or message subject (kind = message). */
  label: string; ref: string | null;
};

export type CustomerOverview = {
  totals: {
    activePolicies: number; totalPolicies: number; activeSumInsuredPaise: number; activePremiumPaise: number;
    claimsTotal: number; claimsOpen: number; claimsSettled: number; paidOutPaise: number;
  };
  nextRenewal: { renewalNo: string; policyNo: string; plan: string; dueDate: string; daysToRenewal: number; status: string } | null;
  usage: Array<{ policyNo: string; plan: string; line: 'health' | 'motor'; sumInsuredPaise: number; paidPaise: number; claimCount: number }>;
  activity: ActivityItem[];
};

export async function customerOverview(db: Db, actor: UserActor, at: Date): Promise<CustomerOverview> {
  const partyId = actor.partyId;
  const nowIso = at.toISOString();
  const [policyAgg, claimAgg, paid, renewal, usage, history, messages] = await Promise.all([
    db.maybe<{ active: number; total: number; sum: string | null; premium: string | null }>(
      `select count(*) filter (where status = 'active')::int as active, count(*)::int as total,
              coalesce(sum(sum_insured_paise) filter (where status = 'active'), 0)::text as sum,
              coalesce(sum(premium_paise) filter (where status = 'active'), 0)::text as premium
         from insure.policies where party_id = $1`, [partyId]),
    db.maybe<{ total: number; open: number; settled: number }>(
      `select count(*)::int as total,
              count(*) filter (where c.status not in ('paid','closed','rejected','withdrawn'))::int as open,
              count(*) filter (where c.status in ('paid','closed'))::int as settled
         from insure.claims c join insure.policies p on p.id = c.policy_id where p.party_id = $1 and c.status <> 'draft'`, [partyId]),
    db.maybe<{ paid: string | null }>(
      `select coalesce(sum(pm.amount_paise + pm.interest_paise), 0)::text as paid
         from insure.payments pm join insure.payee_accounts pa on pa.id = pm.payee_account_id
        where pa.owner_party_id = $1 and pm.status = 'confirmed'`, [partyId]),
    db.maybe<{ renewalNo: string; policyNo: string; plan: string; dueDate: string; days: number; status: string }>(
      `select r.renewal_no as "renewalNo", p.policy_no as "policyNo", p.plan_name as plan, r.due_date::text as "dueDate", r.status,
              (r.due_date - ($2::timestamptz at time zone 'Asia/Kolkata')::date)::int as days
         from insure.renewals r join insure.policies p on p.id = r.policy_id
        where p.party_id = $1 and r.status not in ('issued','lost','ported_out','cancelled') order by r.due_date limit 1`, [partyId, nowIso]),
    db.query<{ policyNo: string; plan: string; line: 'health' | 'motor'; sum: string; paid: string; claims: number }>(
      `select p.policy_no as "policyNo", p.plan_name as plan, p.line, p.sum_insured_paise::text as sum,
              coalesce((select sum(pm.amount_paise) from insure.payments pm where pm.policy_id = p.id and pm.status = 'confirmed'), 0)::text as paid,
              (select count(*)::int from insure.claims c where c.policy_id = p.id and c.status <> 'draft') as claims
         from insure.policies p where p.party_id = $1 and p.status in ('active','grace') order by p.period_end`, [partyId]),
    db.query<{ id: string; status: string; claimNo: string; at: string }>(
      `select h.id::text, h.to_status as status, c.claim_no as "claimNo", h.at::text as at
         from insure.claim_status_history h join insure.claims c on c.id = h.claim_id join insure.policies p on p.id = c.policy_id
        where p.party_id = $1 and c.status <> 'draft' order by h.at desc limit 12`, [partyId]),
    db.query<{ id: string; subject: string | null; recordRef: string | null; at: string }>(
      `select id::text, subject, record_ref as "recordRef", sent_at::text as at
         from insure.communications where party_id = $1 and status in ('sent','delivered','read') order by sent_at desc limit 6`, [partyId]),
  ]);

  // Consecutive identical customer-facing statuses on one claim collapse, as they do on the claim page.
  const seen = new Map<string, string>();
  const claimItems: ActivityItem[] = [];
  for (const row of [...history].reverse()) {
    const status = maskStatus(row.status);
    if (seen.get(row.claimNo) === status) continue;
    seen.set(row.claimNo, status);
    claimItems.push({ id: `h${row.id}`, kind: 'claim', at: row.at, label: status, ref: row.claimNo });
  }
  const messageItems: ActivityItem[] = messages.map((m) => ({ id: `m${m.id}`, kind: 'message', at: m.at, label: m.subject ?? '', ref: m.recordRef }));
  const activity = [...claimItems, ...messageItems].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 8);

  return {
    totals: {
      activePolicies: policyAgg?.active ?? 0, totalPolicies: policyAgg?.total ?? 0,
      activeSumInsuredPaise: Number(policyAgg?.sum ?? 0), activePremiumPaise: Number(policyAgg?.premium ?? 0),
      claimsTotal: claimAgg?.total ?? 0, claimsOpen: claimAgg?.open ?? 0, claimsSettled: claimAgg?.settled ?? 0,
      paidOutPaise: Number(paid?.paid ?? 0),
    },
    nextRenewal: renewal ? { renewalNo: renewal.renewalNo, policyNo: renewal.policyNo, plan: renewal.plan, dueDate: renewal.dueDate, daysToRenewal: renewal.days, status: renewal.status } : null,
    usage: usage.map((u) => ({ policyNo: u.policyNo, plan: u.plan, line: u.line, sumInsuredPaise: Number(u.sum), paidPaise: Number(u.paid), claimCount: u.claims })),
    activity,
  };
}

export type PolicyExtra = { policyNo: string; premiumPaise: number; deductiblePaise: number; copayPercent: number; addOns: string[]; memberCount: number; periodStart: string };

/** Per-policy facts for the policies list (premium, add-ons, members), keyed by policy number. */
export async function customerPolicyExtras(db: Db, actor: UserActor): Promise<Record<string, PolicyExtra>> {
  const rows = await db.query<{ policyNo: string; premium: string; deductible: string; copay: number; addOns: string[] | null; members: number; periodStart: string }>(
    `select p.policy_no as "policyNo", p.premium_paise::text as premium, p.deductible_paise::text as deductible, p.copay_percent as copay,
            p.add_ons as "addOns", (select count(*)::int from insure.insured_members m where m.policy_id = p.id and m.active) as members,
            p.period_start::text as "periodStart"
       from insure.policies p where p.party_id = $1`, [actor.partyId]);
  return Object.fromEntries(rows.map((r) => [r.policyNo, {
    policyNo: r.policyNo, premiumPaise: Number(r.premium), deductiblePaise: Number(r.deductible), copayPercent: r.copay,
    addOns: r.addOns ?? [], memberCount: r.members, periodStart: r.periodStart,
  }]));
}

export type PolicyActivity = {
  claims: Array<{ claimNo: string; type: string; status: string; claimedPaise: number | null; changedAt: string | null }>;
  paidPaise: number;
  renewal: { renewalNo: string; dueDate: string; status: string; premiumPaise: number | null } | null;
};

/** Claims, money paid and open renewal for one of the customer's own policies. */
export async function customerPolicyActivity(db: Db, actor: UserActor, policyNo: string, nowIso: string): Promise<PolicyActivity> {
  void nowIso;
  const [claims, paid, renewal] = await Promise.all([
    db.query<{ claimNo: string; type: string; status: string; claimedPaise: number | null; changedAt: string | null }>(
      `select c.claim_no as "claimNo", c.claim_type as type, c.status, c.claimed_paise as "claimedPaise", c.status_changed_at::text as "changedAt"
         from insure.claims c join insure.policies p on p.id = c.policy_id
        where p.policy_no = $1 and p.party_id = $2 and c.status <> 'draft' order by c.status_changed_at desc nulls last limit 10`, [policyNo, actor.partyId]),
    db.maybe<{ paid: string }>(
      `select coalesce(sum(pm.amount_paise), 0)::text as paid from insure.payments pm join insure.policies p on p.id = pm.policy_id
        where p.policy_no = $1 and p.party_id = $2 and pm.status = 'confirmed'`, [policyNo, actor.partyId]),
    db.maybe<{ renewalNo: string; dueDate: string; status: string; premiumPaise: number | null }>(
      `select r.renewal_no as "renewalNo", r.due_date::text as "dueDate", r.status,
              (select total_paise from insure.quotes q where q.renewal_id = r.id order by version desc limit 1) as "premiumPaise"
         from insure.renewals r join insure.policies p on p.id = r.policy_id
        where p.policy_no = $1 and p.party_id = $2 and r.status not in ('issued','lost','ported_out','cancelled') order by r.due_date limit 1`, [policyNo, actor.partyId]),
  ]);
  return { claims: claims.map((c) => ({ ...c, status: maskStatus(c.status) })), paidPaise: Number(paid?.paid ?? 0), renewal };
}

export type ClaimExtra = { plan: string; type: string; documentCount: number; paidPaise: number; messageCount: number };

/** Small facts for the claim page side column. Null when the claim is not the customer's. */
export async function customerClaimExtra(db: Db, actor: UserActor, claimNo: string): Promise<ClaimExtra | null> {
  const claim = await db.maybe<{ id: string; plan: string; type: string }>(
    `select c.id, p.plan_name as plan, c.claim_type as type from insure.claims c join insure.policies p on p.id = c.policy_id
      where c.claim_no = $1 and p.party_id = $2`, [claimNo, actor.partyId]);
  if (!claim) return null;
  const [docs, paid, messages] = await Promise.all([
    db.maybe<{ n: number }>(
      `select count(*)::int as n from insure.claim_documents where claim_id = $1 and state <> 'superseded' and investigation_id is null and source <> 'investigator'`, [claim.id]),
    db.maybe<{ paid: string }>("select coalesce(sum(amount_paise), 0)::text as paid from insure.payments where claim_id = $1 and status = 'confirmed'", [claim.id]),
    db.maybe<{ n: number }>("select count(*)::int as n from insure.communications where claim_id = $1 and party_id = $2 and status in ('sent','delivered','read')", [claim.id, actor.partyId]),
  ]);
  return { plan: claim.plan, type: claim.type, documentCount: docs?.n ?? 0, paidPaise: Number(paid?.paid ?? 0), messageCount: messages?.n ?? 0 };
}
