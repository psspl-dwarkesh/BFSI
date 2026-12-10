// Read models for the Customer 360 view (contact centre, retention, grievance and managers). Pure projections:
// they only read. Contact details stay masked here; a staff member who needs the full mobile or email reveals it
// on the claim, where the reveal is logged with a reason (§6.6). Money is integer paise.
import 'server-only';
import type { Db } from '../db.ts';
import { maskEmail, maskMobile } from '../policy.ts';

export type CustomerHit = {
  partyNo: string;
  name: string;
  city: string | null;
  mobileMasked: string;
  policies: number;
  openClaims: number;
};

/** Find customers by party number, name, email or the mobile digits the staff member already has. */
export async function opsCustomerSearch(db: Db, query: string): Promise<CustomerHit[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const digits = q.replace(/\D/g, '');
  const like = `%${q.toLowerCase()}%`;
  const rows = await db.query<{ partyNo: string; name: string; city: string | null; mobile: string | null; policies: number; openClaims: number }>(
    `select pa.party_no as "partyNo", pa.name, pa.city, pa.mobile,
            (select count(*)::int from insure.policies po where po.party_id = pa.id) as policies,
            (select count(*)::int from insure.claims c join insure.policies po on po.id = c.policy_id
               where po.party_id = pa.id and c.status not in ('paid','rejected','closed','withdrawn')) as "openClaims"
       from insure.parties pa
      where pa.type = 'person'
        and ( lower(pa.name) like $1
           or lower(pa.party_no) = lower($2)
           or lower(coalesce(pa.email,'')) like $1
           or ($3 <> '' and pa.mobile is not null and right(regexp_replace(pa.mobile, '\\D', '', 'g'), 10) like '%' || $3) )
      order by pa.name
      limit 20`, [like, q, digits]);
  return rows.map((r) => ({ partyNo: r.partyNo, name: r.name, city: r.city, mobileMasked: maskMobile(r.mobile), policies: r.policies, openClaims: r.openClaims }));
}

export type CustomerProfile = {
  partyNo: string;
  name: string;
  city: string | null;
  state: string | null;
  language: string;
  kycStatus: string;
  mobileMasked: string;
  emailMasked: string;
  preferredChannel: string;
  policies: Array<{ policyNo: string; line: string; planName: string; status: string; sumInsuredPaise: number; premiumPaise: number; periodEnd: string }>;
  claims: Array<{ claimNo: string; line: string; type: string; status: string; claimedPaise: number | null; registeredAt: string }>;
  renewals: Array<{ renewalNo: string; status: string; dueDate: string; band: string | null; riskClass: string | null }>;
  grievances: Array<{ complaintNo: string; category: string; status: string; raisedAt: string }>;
  requests: Array<{ requestNo: string; kind: string; status: string; raisedAt: string }>;
  signals: Array<{ code: string; detail: string | null; createdAt: string }>;
};

/** Everything known about one customer, for a staff member who serves them. Returns null if no such party. */
export async function opsCustomerProfile(db: Db, partyNo: string): Promise<CustomerProfile | null> {
  const party = await db.maybe<{ id: string; partyNo: string; name: string; city: string | null; state: string | null; language: string; kycStatus: string; mobile: string | null; email: string | null; preferredChannel: string }>(
    `select id, party_no as "partyNo", name, city, state, language, kyc_status as "kycStatus", mobile, email, preferred_channel as "preferredChannel"
       from insure.parties where party_no = $1 and type = 'person'`, [partyNo]);
  if (!party) return null;
  const [policies, claims, renewals, grievances, requests, signals] = await Promise.all([
    db.query<{ policyNo: string; line: string; planName: string; status: string; sumInsuredPaise: number; premiumPaise: number; periodEnd: string }>(
      `select policy_no as "policyNo", line, plan_name as "planName", status, sum_insured_paise as "sumInsuredPaise", premium_paise as "premiumPaise", period_end::text as "periodEnd"
         from insure.policies where party_id = $1 order by period_end desc`, [party.id]),
    db.query<{ claimNo: string; line: string; type: string; status: string; claimedPaise: number | null; registeredAt: string }>(
      `select c.claim_no as "claimNo", c.line, c.claim_type as type, c.status, c.claimed_paise as "claimedPaise", coalesce(c.reported_at, c.created_at)::text as "registeredAt"
         from insure.claims c join insure.policies p on p.id = c.policy_id where p.party_id = $1 order by coalesce(c.reported_at, c.created_at) desc`, [party.id]),
    db.query<{ renewalNo: string; status: string; dueDate: string; band: string | null; riskClass: string | null }>(
      `select r.renewal_no as "renewalNo", r.status, r.due_date::text as "dueDate", r.band, r.risk_class as "riskClass"
         from insure.renewals r join insure.policies p on p.id = r.policy_id where p.party_id = $1 order by r.due_date desc`, [party.id]),
    db.query<{ complaintNo: string; category: string; status: string; raisedAt: string }>(
      `select complaint_no as "complaintNo", category, status, raised_at::text as "raisedAt" from insure.grievances where party_id = $1 order by raised_at desc`, [party.id]),
    db.query<{ requestNo: string; kind: string; status: string; raisedAt: string }>(
      `select request_no as "requestNo", kind, status, raised_at::text as "raisedAt" from insure.service_requests where party_id = $1 order by raised_at desc`, [party.id]),
    db.query<{ code: string; detail: string | null; createdAt: string }>(
      `select code, detail, at::text as "createdAt" from insure.c2r_signals where party_id = $1 and active order by at desc limit 8`, [party.id]),
  ]);
  return {
    partyNo: party.partyNo, name: party.name, city: party.city, state: party.state, language: party.language, kycStatus: party.kycStatus,
    mobileMasked: maskMobile(party.mobile), emailMasked: maskEmail(party.email), preferredChannel: party.preferredChannel,
    policies, claims, renewals, grievances, requests, signals,
  };
}
