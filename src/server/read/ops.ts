// Read models for the Operations workbench (ops portal) inner pages — O2..O12. Every function is a pure
// projection: it only reads, never mutates. Claim-linked lists run through claimScope() (aliases c/p/py) so a
// staff member only ever reads claims in their line and region, with conflicted parties removed. The remaining
// lists are reached through role-gated pages (requirePageRole). Pages call these via read() after
// requirePortal('ops') / requirePageRole('ops', ...). Money is integer paise throughout.
import 'server-only';
import type { ClaimStatus, ClaimType, Lane, Line, RenewalStatus, UserActor } from '../core/types.ts';
import type { Db } from '../db.ts';
import { canSeeFraud, claimScope } from '../policy.ts';
import type { StoredExtraction } from '../../lib/document-reading.ts';

type FraudBand = 'low' | 'medium' | 'high';
type ReasonItem = { code?: string; note?: string };

// ================================================================ O2 · Claims list
export type OpsClaimRow = {
  claimNo: string;
  line: Line;
  type: ClaimType;
  status: ClaimStatus;
  holder: string;
  policyNo: string;
  claimedPaise: number | null;
  slaCode: string | null;
  slaStartedAt: string | null;
  slaDueAt: string | null;
  slaPausedAt: string | null;
  assignedTo: string | null;
  lane: Lane | null;
  priorityFlag: boolean;
};

export function opsClaimsList(db: Db, actor: UserActor, at: Date) {
  const scope = claimScope(actor, 1, at.toISOString());
  return db.query<OpsClaimRow>(
    `select c.claim_no as "claimNo", c.line, c.claim_type as type, c.status, py.name as holder, p.policy_no as "policyNo",
            c.claimed_paise as "claimedPaise", c.sla_code as "slaCode", c.sla_started_at::text as "slaStartedAt",
            c.sla_due_at::text as "slaDueAt", c.sla_paused_at::text as "slaPausedAt",
            u.display_name as "assignedTo", c.lane, c.priority_flag as "priorityFlag"
       from insure.claims c
       join insure.policies p on p.id = c.policy_id
       join insure.parties py on py.id = p.party_id
       left join insure.users u on u.id = c.assigned_to
      where c.status <> 'draft' and c.claim_no is not null and ${scope.sql}
      order by (c.status in ('paid','closed','rejected','withdrawn','closed_awaiting_documents')) asc,
               case when c.sla_paused_at is null then c.sla_due_at end nulls last, c.created_at desc
      limit 200`,
    [...scope.params],
  );
}

// ================================================================ O2 · Claim 360
export type Claim360 = {
  header: {
    id: string; claimNo: string; line: Line; type: ClaimType; status: ClaimStatus; statusReason: string | null;
    statusChangedAt: string | null; lane: Lane | null; laneReasons: ReasonItem[]; emergency: boolean;
    incidentAt: string | null; reportedAt: string | null; place: string | null; description: string | null; cause: string | null;
    channel: string; claimedPaise: number | null; priorityFlag: boolean; priorityReason: string | null;
    repairStage: string | null; satisfaction: number | null; closedAt: string | null;
    slaCode: string | null; slaStartedAt: string | null; slaDueAt: string | null; slaPausedAt: string | null;
    assignedTo: string | null; hospitalName: string | null; garageName: string | null; surveyorName: string | null;
  };
  party: {
    name: string; partyNo: string; region: string | null; city: string | null; state: string | null; mobile: string | null; email: string | null;
    policyNo: string; plan: string; productCode: string; policyStatus: string; periodStart: string; periodEnd: string;
    sumInsuredPaise: number; deductiblePaise: number; copayPercent: number; financier: string | null; addOns: string[];
    memberName: string | null; memberRelation: string | null;
  };
  members: Array<{ id: string; name: string; relation: string; dob: string; memberNo: string }>;
  timeline: Array<{ id: string; from: string | null; to: string; actor: string; reason: string | null; at: string }>;
  coverage: { version: number; rulesVersion: string; results: unknown; summary: Record<string, unknown>; createdAt: string } | null;
  documents: Array<{ id: string; checklistCode: string; docType: string; fileName: string; state: string; version: number; source: string; trust: string; scanResult: string; uploadedAt: string; extraction: StoredExtraction | null }>;
  financials: {
    ledger: Array<{ account: string; amountPaise: number; reason: string; postedAt: string }>;
    reservePaise: number; payablePaise: number; paidPaise: number;
    assessment: { id: string; kind: string; authorLabel: string; status: string; totalClaimedPaise: number; totalPayablePaise: number; createdAt: string } | null;
    lines: Array<{ id: string; lineNo: number; category: string; description: string; claimedPaise: number; payablePaise: number; deductionPaise: number; reasonCode: string | null; clause: string | null; explanation: string | null; reviewState: string; confidence: number | null; comparePaise: number | null }>;
    decision: { decisionNo: string; outcome: string; amountPaise: number; claimedPaise: number; rationale: string | null; authorityLevel: string | null; decidedBy: string | null; decidedAt: string; minutes: string | null } | null;
  };
  fraud: { visible: boolean; score: number | null; band: FraudBand | null; reasons: ReasonItem[]; alerts: Array<{ alertNo: string; score: number; band: FraudBand; status: string; reasons: ReasonItem[]; raisedAt: string }> };
  communications: Array<{ id: string; templateKey: string; channel: string; subject: string | null; category: string; status: string; sentAt: string }>;
  relatedClaims: Array<{ claimNo: string; line: Line; type: ClaimType; status: ClaimStatus; claimedPaise: number | null; statusChangedAt: string | null }>;
};

export async function opsClaim360(db: Db, actor: UserActor, at: Date, claimNo: string): Promise<Claim360 | null> {
  const scope = claimScope(actor, 2, at.toISOString());
  const header = await db.maybe<Claim360['header'] & { id: string; partyId: string; policyId: string; memberId: string | null; fraudScore: number | null; fraudBand: FraudBand | null; fraudReasons: ReasonItem[] }>(
    `select c.id, c.claim_no as "claimNo", c.line, c.claim_type as type, c.status, c.status_reason as "statusReason",
            c.status_changed_at::text as "statusChangedAt", c.lane, c.lane_reasons as "laneReasons", c.emergency,
            c.incident_at::text as "incidentAt", c.reported_at::text as "reportedAt", c.place, c.description, c.cause,
            c.channel, c.claimed_paise as "claimedPaise", c.priority_flag as "priorityFlag", c.priority_reason as "priorityReason",
            c.repair_stage as "repairStage", c.satisfaction, c.closed_at::text as "closedAt",
            c.sla_code as "slaCode", c.sla_started_at::text as "slaStartedAt", c.sla_due_at::text as "slaDueAt", c.sla_paused_at::text as "slaPausedAt",
            u.display_name as "assignedTo", h.name as "hospitalName", g.name as "garageName", s.name as "surveyorName",
            c.fraud_score as "fraudScore", c.fraud_band as "fraudBand", c.fraud_reasons as "fraudReasons",
            p.id as "policyId", p.party_id as "partyId", c.member_id as "memberId"
       from insure.claims c
       join insure.policies p on p.id = c.policy_id
       join insure.parties py on py.id = p.party_id
       left join insure.users u on u.id = c.assigned_to
       left join insure.partners h on h.id = c.hospital_id
       left join insure.partners g on g.id = c.garage_id
       left join insure.partners s on s.id = c.surveyor_id
      where c.claim_no = $1 and ${scope.sql}`,
    [claimNo, ...scope.params],
  );
  if (!header) return null;
  const { id, partyId, policyId, memberId, fraudScore, fraudBand, fraudReasons, ...headerRest } = header;

  const [party, members, timeline, coverage, documents, ledger, assessment, decision, alerts, communications, relatedClaims] = await Promise.all([
    db.one<Claim360['party'] & { memberName: string | null; memberRelation: string | null }>(
      `select py.name, py.party_no as "partyNo", py.region, py.city, py.state, py.mobile, py.email,
              p.policy_no as "policyNo", p.plan_name as plan, p.product_code as "productCode", p.status as "policyStatus",
              p.period_start::text as "periodStart", p.period_end::text as "periodEnd", p.sum_insured_paise as "sumInsuredPaise",
              p.deductible_paise as "deductiblePaise", p.copay_percent as "copayPercent", p.financier, p.add_ons as "addOns",
              m.name as "memberName", m.relation as "memberRelation"
         from insure.policies p join insure.parties py on py.id = p.party_id
         left join insure.insured_members m on m.id = $2
        where p.id = $1`, [policyId, memberId]),
    db.query<Claim360['members'][number]>(
      `select id, name, relation, dob::text, member_no as "memberNo" from insure.insured_members where policy_id = $1 and active order by covered_since`, [policyId]),
    db.query<Claim360['timeline'][number]>(
      `select h.id::text, h.from_status as "from", h.to_status as "to", coalesce(u.display_name, h.actor) as actor, h.reason, h.at::text
         from insure.claim_status_history h left join insure.users u on u.id::text = h.actor where h.claim_id = $1 order by h.id`, [id]),
    db.maybe<Claim360['coverage']>(
      `select version, rules_version as "rulesVersion", results, summary, created_at::text as "createdAt"
         from insure.coverage_sheets where claim_id = $1 order by version desc limit 1`, [id]),
    db.query<Claim360['documents'][number]>(
      `select id, checklist_code as "checklistCode", doc_type as "docType", file_name as "fileName", state, version, source, trust, scan_result as "scanResult", uploaded_at::text as "uploadedAt",
              extraction
         from insure.claim_documents where claim_id = $1 and state <> 'superseded' order by uploaded_at desc`, [id]),
    db.query<{ account: string; amountPaise: number; reason: string; postedAt: string }>(
      `select account, amount_paise as "amountPaise", reason, posted_at::text as "postedAt" from insure.ledger_entries where claim_id = $1 order by posted_at`, [id]),
    db.maybe<{ id: string; kind: string; authorLabel: string; status: string; totalClaimedPaise: number; totalPayablePaise: number; createdAt: string }>(
      `select id, kind, author_label as "authorLabel", status, total_claimed_paise as "totalClaimedPaise", total_payable_paise as "totalPayablePaise", created_at::text as "createdAt"
         from insure.assessments where claim_id = $1 order by (status = 'accepted') desc, version desc limit 1`, [id]),
    db.maybe<Claim360['financials']['decision']>(
      `select d.decision_no as "decisionNo", d.outcome, d.amount_paise as "amountPaise", d.claimed_paise as "claimedPaise", d.rationale,
              d.authority_level as "authorityLevel", coalesce(u.display_name, d.decided_by_rule) as "decidedBy", d.decided_at::text as "decidedAt", d.minutes
         from insure.decisions d left join insure.users u on u.id = d.decided_by_user
        where d.claim_id = $1 and d.subject = 'claim' order by d.decided_at desc limit 1`, [id]),
    canSeeFraud(actor)
      ? db.query<{ alertNo: string; score: number; band: FraudBand; status: string; reasons: ReasonItem[]; raisedAt: string }>(
          `select alert_no as "alertNo", score, band, status, reasons, raised_at::text as "raisedAt" from insure.fraud_alerts where claim_id = $1 order by raised_at desc`, [id])
      : Promise.resolve([]),
    db.query<Claim360['communications'][number]>(
      `select id, template_key as "templateKey", channel, subject, category, status, sent_at::text as "sentAt"
         from insure.communications where claim_id = $1 order by sent_at desc limit 20`, [id]),
    db.query<Claim360['relatedClaims'][number]>(
      `select c.claim_no as "claimNo", c.line, c.claim_type as type, c.status, c.claimed_paise as "claimedPaise", c.status_changed_at::text as "statusChangedAt"
         from insure.claims c where c.policy_id = $1 and c.id <> $2 and c.claim_no is not null order by c.created_at desc limit 10`, [policyId, id]),
  ]);

  const lines = assessment
    ? await db.query<Claim360['financials']['lines'][number]>(
        `select id, line_no as "lineNo", category, description, claimed_paise as "claimedPaise", payable_paise as "payablePaise",
                deduction_paise as "deductionPaise", reason_code as "reasonCode", clause, explanation, review_state as "reviewState", confidence, compare_paise as "comparePaise"
           from insure.assessment_lines where assessment_id = $1 order by line_no`, [assessment.id])
    : [];

  const sumBy = (acc: string) => ledger.filter((l) => l.account === acc).reduce((s, l) => s + l.amountPaise, 0);
  const fraudVisible = canSeeFraud(actor);

  return {
    header: headerRest as Claim360['header'],
    party,
    members,
    timeline,
    coverage,
    documents,
    financials: {
      ledger,
      reservePaise: sumBy('reserve'),
      payablePaise: sumBy('payable'),
      paidPaise: sumBy('paid'),
      assessment,
      lines,
      decision,
    },
    fraud: {
      visible: fraudVisible,
      score: fraudVisible ? fraudScore : null,
      band: fraudVisible ? fraudBand : null,
      reasons: fraudVisible ? (Array.isArray(fraudReasons) ? fraudReasons : []) : [],
      alerts,
    },
    communications,
    relatedClaims,
  };
}

// ================================================================ O3 · Adjudication
export type OpsAdjClaim = {
  claimNo: string; line: Line; type: ClaimType; status: ClaimStatus; holder: string;
  lane: Lane | null; claimedPaise: number | null; slaCode: string | null; slaStartedAt: string | null; slaDueAt: string | null; slaPausedAt: string | null;
  assessmentId: string | null; assessmentKind: string | null; assessmentAuthor: string | null; totalClaimedPaise: number | null; totalPayablePaise: number | null;
  flaggedLines: number;
  lines: Array<{ id: string; lineNo: number; category: string; description: string; claimedPaise: number; payablePaise: number; deductionPaise: number; reasonCode: string | null; clause: string | null; explanation: string | null; reviewState: string; confidence: number | null; comparePaise: number | null }>;
};

export async function opsAdjudication(db: Db, actor: UserActor, at: Date): Promise<OpsAdjClaim[]> {
  const scope = claimScope(actor, 1, at.toISOString());
  const claims = await db.query<Omit<OpsAdjClaim, 'lines'>>(
    `select c.claim_no as "claimNo", c.line, c.claim_type as type, c.status, py.name as holder, c.lane,
            c.claimed_paise as "claimedPaise", c.sla_code as "slaCode", c.sla_started_at::text as "slaStartedAt",
            c.sla_due_at::text as "slaDueAt", c.sla_paused_at::text as "slaPausedAt",
            a.id as "assessmentId", a.kind as "assessmentKind", a.author_label as "assessmentAuthor",
            a.total_claimed_paise as "totalClaimedPaise", a.total_payable_paise as "totalPayablePaise",
            coalesce(fl.n, 0)::int as "flaggedLines"
       from insure.claims c
       join insure.policies p on p.id = c.policy_id
       join insure.parties py on py.id = p.party_id
       left join lateral (select id, kind, author_label, total_claimed_paise, total_payable_paise
                            from insure.assessments a where a.claim_id = c.id order by (a.status='accepted') desc, a.version desc limit 1) a on true
       left join lateral (select count(*) as n from insure.assessment_lines l where l.assessment_id = a.id and l.review_state = 'flagged') fl on true
      where c.status in ('under_validation','under_assessment','documents_pending') and ${scope.sql}
      order by case when c.sla_paused_at is null then c.sla_due_at end nulls last, c.created_at desc
      limit 100`,
    [...scope.params],
  );
  const ids = claims.map((c) => c.assessmentId).filter((x): x is string => Boolean(x));
  const allLines = ids.length
    ? await db.query<{ assessmentId: string } & OpsAdjClaim['lines'][number]>(
        `select assessment_id as "assessmentId", id, line_no as "lineNo", category, description, claimed_paise as "claimedPaise", payable_paise as "payablePaise",
                deduction_paise as "deductionPaise", reason_code as "reasonCode", clause, explanation, review_state as "reviewState", confidence, compare_paise as "comparePaise"
           from insure.assessment_lines where assessment_id = any($1::uuid[]) order by line_no`, [ids])
    : [];
  return claims.map((c) => ({ ...c, lines: allLines.filter((l) => l.assessmentId === c.assessmentId).map(({ assessmentId, ...rest }) => rest) }));
}

// ================================================================ O5 · Approvals
export type OpsRecommendation = {
  id: string; claimNo: string; line: Line; holder: string; kind: string; amountPaise: number; claimedPaise: number | null;
  clause: string | null; reasonCode: string | null; rationale: string; status: string; recommendedAt: string;
  recommendedBy: string; recommendedByRole: string | null; managerName: string | null;
  assessmentClaimedPaise: number | null; assessmentPayablePaise: number | null; claimStatus: ClaimStatus;
};

export function opsApprovals(db: Db, actor: UserActor, at: Date) {
  const scope = claimScope(actor, 1, at.toISOString());
  return db.query<OpsRecommendation>(
    `select rc.id, c.claim_no as "claimNo", c.line, py.name as holder, rc.kind, rc.amount_paise as "amountPaise", c.status as "claimStatus",
            c.claimed_paise as "claimedPaise", rc.clause, rc.reason_code as "reasonCode", rc.rationale, rc.status,
            rc.recommended_at::text as "recommendedAt", mk.display_name as "recommendedBy", mk.title as "recommendedByRole",
            mg.display_name as "managerName", a.total_claimed_paise as "assessmentClaimedPaise", a.total_payable_paise as "assessmentPayablePaise"
       from insure.recommendations rc
       join insure.claims c on c.id = rc.claim_id
       join insure.policies p on p.id = c.policy_id
       join insure.parties py on py.id = p.party_id
       join insure.users mk on mk.id = rc.recommended_by
       left join insure.users mg on mg.id = rc.manager_id
       left join lateral (select total_claimed_paise, total_payable_paise from insure.assessments a where a.claim_id = c.id order by version desc limit 1) a on true
      where rc.status in ('pending_manager','pending_committee') and ${scope.sql}
      order by rc.recommended_at desc limit 100`,
    [...scope.params],
  );
}

/** A claim the customer appealed after a rejection: the grounds, the decision under appeal and who reviews it. */
export type OpsAppeal = {
  claimNo: string; line: Line; holder: string; claimedPaise: number | null; payablePaise: number | null; grounds: string | null;
  appealedAt: string | null; reviewer: string | null; dueAt: string | null; awaitingApproval: boolean;
  decisionNo: string | null; decisionOutcome: string | null; decisionAmountPaise: number | null; decidedBy: string | null; decidedAt: string | null;
};

export function opsAppeals(db: Db, actor: UserActor, at: Date) {
  const scope = claimScope(actor, 1, at.toISOString());
  return db.query<OpsAppeal>(
    `select c.claim_no as "claimNo", c.line, py.name as holder, c.claimed_paise as "claimedPaise", a.total_payable_paise as "payablePaise",
            regexp_replace(coalesce(c.status_reason, ''), '^Appeal: ', '') as grounds, c.status_changed_at::text as "appealedAt",
            u.display_name as reviewer, t.due_at::text as "dueAt",
            exists (select 1 from insure.recommendations rc where rc.claim_id = c.id and rc.kind = 'approve_above_limit'
                      and rc.status in ('pending_manager','pending_committee')) as "awaitingApproval",
            d.decision_no as "decisionNo", d.outcome as "decisionOutcome", d.amount_paise as "decisionAmountPaise",
            coalesce(du.display_name, d.decided_by_rule) as "decidedBy", d.decided_at::text as "decidedAt"
       from insure.claims c
       join insure.policies p on p.id = c.policy_id
       join insure.parties py on py.id = p.party_id
       left join insure.users u on u.id = c.assigned_to
       left join lateral (select due_at from insure.tasks t where t.record_id = c.id and t.type = 'appeal_review' and t.status in ('open','in_progress')
                           order by t.created_at desc limit 1) t on true
       left join lateral (select decision_no, outcome, amount_paise, decided_by_user, decided_by_rule, decided_at from insure.decisions d
                           where d.claim_id = c.id order by d.decided_at desc limit 1) d on true
       left join insure.users du on du.id = d.decided_by_user
       left join lateral (select total_payable_paise from insure.assessments a where a.claim_id = c.id and a.status <> 'superseded'
                           order by a.version desc limit 1) a on true
      where c.status = 'under_appeal' and ${scope.sql}
      order by t.due_at nulls last, c.status_changed_at limit 100`,
    [...scope.params],
  );
}

/**
 * Cashless denials a medical officer recommended, waiting for a claims manager to confirm or return. Confirming
 * leaves the request in denial_recommended and closes its review task, so a request whose review tasks are all done
 * is already confirmed and is left out.
 */
export type OpsCashlessDenial = {
  requestNo: string; claimNo: string; holder: string; hospitalName: string; kind: string; diagnosis: string;
  estimatePaise: number; recommendation: string | null; recommendedBy: string | null; recommendedById: string | null; recommendedAt: string | null;
};

export function opsCashlessDenials(db: Db, actor: UserActor, at: Date) {
  const scope = claimScope(actor, 1, at.toISOString());
  return db.query<OpsCashlessDenial>(
    `select pr.request_no as "requestNo", c.claim_no as "claimNo", py.name as holder, h.name as "hospitalName", pr.kind, pr.diagnosis,
            pr.estimate_paise as "estimatePaise",
            (select e.r ->> 'text' from jsonb_array_elements(case when jsonb_typeof(pr.reasons) = 'array' then pr.reasons else '[]'::jsonb end) with ordinality as e(r, n)
              where e.r ->> 'code' = 'MO_RECOMMENDATION' order by e.n desc limit 1) as recommendation,
            mo.display_name as "recommendedBy", d.decided_by_user::text as "recommendedById", pr.decided_at::text as "recommendedAt"
       from insure.preauth_requests pr
       join insure.claims c on c.id = pr.claim_id
       join insure.policies p on p.id = c.policy_id
       join insure.parties py on py.id = p.party_id
       join insure.partners h on h.id = pr.hospital_id
       left join lateral (select decided_by_user from insure.decisions d where d.claim_id = c.id and d.subject = 'preauth' and d.outcome = 'recommend_reject'
                           order by d.decided_at desc limit 1) d on true
       left join insure.users mo on mo.id = d.decided_by_user
      where pr.status = 'denial_recommended' and ${scope.sql}
        and (exists (select 1 from insure.tasks t where t.record_id = pr.id and t.type = 'preauth_denial_review' and t.status in ('open','in_progress'))
             or not exists (select 1 from insure.tasks t where t.record_id = pr.id and t.type = 'preauth_denial_review'))
      order by pr.decided_at nulls last limit 50`,
    [...scope.params],
  );
}

// ================================================================ O6 · Fraud
export type OpsFraudAlert = {
  alertNo: string; claimNo: string; line: Line; holder: string; score: number; band: FraudBand; status: string;
  layers: string[]; reasons: ReasonItem[]; disposition: string | null; raisedAt: string;
};

export function opsFraudAlerts(db: Db, actor: UserActor, at: Date) {
  const scope = claimScope(actor, 1, at.toISOString());
  return db.query<OpsFraudAlert>(
    `select fa.alert_no as "alertNo", c.claim_no as "claimNo", c.line, py.name as holder, fa.score, fa.band, fa.status,
            fa.layers, fa.reasons, fa.disposition, fa.raised_at::text as "raisedAt"
       from insure.fraud_alerts fa
       join insure.claims c on c.id = fa.claim_id
       join insure.policies p on p.id = c.policy_id
       join insure.parties py on py.id = p.party_id
      where ${scope.sql}
      order by (fa.status = 'open') desc, fa.score desc, fa.raised_at desc limit 100`,
    [...scope.params],
  );
}

/** An open SIU case: the field findings so far, and the outcome once recorded, which waits for a claims manager. */
export type OpsInvestigation = {
  caseNo: string; claimNo: string; holder: string; brief: string; fieldPartner: string | null;
  openedAt: string; deadlineAt: string; findings: Array<{ text: string; by: string | null; at: string | null }>;
  outcome: 'genuine' | 'suspected' | 'proven' | null; fraudCategory: string | null; outcomeNote: string | null;
  outcomeById: string | null; outcomeBy: string | null; investigatorId: string | null; extensionCount: number;
};

/** Empanelled investigation agencies a case can be assigned to. */
export function opsFieldAgencies(db: Db) {
  return db.query<{ id: string; name: string }>(
    "select id, name from insure.partners where type = 'investigator' and empanelment_status = 'active' order by name");
}

export async function opsInvestigations(db: Db, actor: UserActor, at: Date): Promise<OpsInvestigation[]> {
  const scope = claimScope(actor, 1, at.toISOString());
  const rows = await db.query<Omit<OpsInvestigation, 'findings'> & { findings: unknown }>(
    `select i.case_no as "caseNo", c.claim_no as "claimNo", py.name as holder, i.brief, fp.name as "fieldPartner",
            i.opened_at::text as "openedAt", i.deadline_at::text as "deadlineAt", i.findings,
            i.outcome, i.fraud_category as "fraudCategory", i.outcome_note as "outcomeNote",
            i.outcome_by::text as "outcomeById", ob.display_name as "outcomeBy",
            i.investigator_id::text as "investigatorId", coalesce(i.extension_count, 0)::int as "extensionCount"
       from insure.investigations i
       join insure.claims c on c.id = i.claim_id
       join insure.policies p on p.id = c.policy_id
       join insure.parties py on py.id = p.party_id
       left join insure.partners fp on fp.id = i.field_partner_id
       left join insure.users ob on ob.id = i.outcome_by
      where i.closed_at is null and ${scope.sql}
      order by (i.outcome is not null) desc, i.deadline_at limit 50`,
    [...scope.params],
  );
  return rows.map((r) => ({
    ...r,
    findings: Array.isArray(r.findings)
      ? (r.findings as Array<Record<string, unknown> | string>).map((f) => typeof f === 'string'
        ? { text: f, by: null, at: null }
        : { text: String(f.text ?? f.finding ?? f.note ?? ''), by: f.byName ? String(f.byName) : null, at: f.at ? String(f.at) : null })
      : [],
  }));
}

// ================================================================ O7 · Medical (pre-auth)
export type OpsPreauth = {
  requestNo: string; claimNo: string | null; hospitalName: string; kind: string; diagnosis: string;
  procedureName: string | null; roomCategory: string | null; expectedDays: number | null;
  estimatePaise: number; approvedPaise: number | null; status: string; escalated: boolean;
  requestedAt: string; dueAt: string; escalateAt: string;
};

export function opsPreauthQueue(db: Db) {
  return db.query<OpsPreauth>(
    `select pr.request_no as "requestNo", c.claim_no as "claimNo", h.name as "hospitalName", pr.kind, pr.diagnosis,
            pr.procedure_name as "procedureName", pr.room_category as "roomCategory", pr.expected_days as "expectedDays",
            pr.estimate_paise as "estimatePaise", pr.approved_paise as "approvedPaise", pr.status, pr.escalated,
            pr.requested_at::text as "requestedAt", pr.due_at::text as "dueAt", pr.escalate_at::text as "escalateAt"
       from insure.preauth_requests pr
       join insure.claims c on c.id = pr.claim_id
       join insure.partners h on h.id = pr.hospital_id
      order by (pr.status in ('requested','referred')) desc, (pr.status = 'queried') desc, pr.due_at asc limit 100`,
  );
}

// ================================================================ O8 · Payments
export type OpsPayment = { paymentNo: string; claimNo: string | null; payeeLabel: string; amountPaise: number; interestPaise: number; rail: string; status: string; bankRef: string | null; failureReason: string | null; createdAt: string; settledAt: string | null; createdById: string };
export type OpsReconBreak = { id: string; kind: string; amountPaise: number; status: string; openedAt: string; paymentNo: string | null };

export async function opsPayments(db: Db): Promise<{ payments: OpsPayment[]; reconBreaks: OpsReconBreak[] }> {
  const [payments, reconBreaks] = await Promise.all([
    db.query<OpsPayment>(
      `select pm.payment_no as "paymentNo", c.claim_no as "claimNo", pm.payee_label as "payeeLabel", pm.amount_paise as "amountPaise",
              pm.interest_paise as "interestPaise", pm.rail, pm.status, pm.bank_ref as "bankRef", pm.failure_reason as "failureReason",
              pm.created_at::text as "createdAt", pm.settled_at::text as "settledAt", pm.created_by::text as "createdById"
         from insure.payments pm left join insure.claims c on c.id = pm.claim_id
        order by (pm.status in ('awaiting_release','instructed','failed','returned')) desc, pm.created_at desc limit 100`),
    db.query<OpsReconBreak>(
      `select rb.id, rb.kind, rb.amount_paise as "amountPaise", rb.status, rb.opened_at::text as "openedAt", pm.payment_no as "paymentNo"
         from insure.recon_breaks rb left join insure.payments pm on pm.id = rb.payment_id
        where rb.status <> 'resolved' order by rb.opened_at asc limit 50`),
  ]);
  return { payments, reconBreaks };
}

// ================================================================ O9 · Retention
export type OpsRetentionCase = {
  id: string; partyName: string; class: 'red' | 'amber' | 'green'; playbook: string; status: string;
  openedAt: string; firstContactDueAt: string; firstContactAt: string | null; outcome: string | null;
  renewalNo: string | null; renewalStatus: RenewalStatus | null; dueDate: string | null; owner: string | null; partyNo: string;
};
export type OpsC2rSignal = { id: string; partyName: string; code: string; effect: string; weight: number; detail: string | null; at: string };

export async function opsRetention(db: Db): Promise<{ cases: OpsRetentionCase[]; signals: OpsC2rSignal[] }> {
  const [cases, signals] = await Promise.all([
    db.query<OpsRetentionCase>(
      `select rc.id, py.name as "partyName", py.party_no as "partyNo", rc.class, rc.playbook, rc.status, rc.opened_at::text as "openedAt",
              rc.first_contact_due_at::text as "firstContactDueAt", rc.first_contact_at::text as "firstContactAt", rc.outcome,
              r.renewal_no as "renewalNo", r.status as "renewalStatus", r.due_date::text as "dueDate", u.display_name as owner
         from insure.retention_cases rc
         join insure.parties py on py.id = rc.party_id
         left join insure.renewals r on r.id = rc.renewal_id
         left join insure.users u on u.id = rc.owner_id
        where rc.status <> 'closed'
        order by array_position(array['red','amber','green'], rc.class), rc.first_contact_due_at asc limit 100`),
    db.query<OpsC2rSignal>(
      `select s.id, py.name as "partyName", s.code, s.effect, s.weight, s.detail, s.at::text as at
         from insure.c2r_signals s join insure.parties py on py.id = s.party_id
        where s.active order by s.weight desc, s.at desc limit 50`),
  ]);
  return { cases, signals };
}

// ================================================================ O11 · Grievances
export type OpsGrievance = {
  complaintNo: string; partyName: string; category: string; level: string; status: string; description: string;
  raisedAt: string; acknowledgedAt: string | null; dueAt: string | null; resolvedAt: string | null; assignedTo: string | null;
};

export function opsGrievances(db: Db) {
  return db.query<OpsGrievance>(
    `select g.complaint_no as "complaintNo", py.name as "partyName", g.category, g.level, g.status, g.description,
            g.raised_at::text as "raisedAt", g.acknowledged_at::text as "acknowledgedAt", g.due_at::text as "dueAt",
            g.resolved_at::text as "resolvedAt", u.display_name as "assignedTo"
       from insure.grievances g
       join insure.parties py on py.id = g.party_id
       left join insure.users u on u.id = g.assigned_to
      order by (g.status not in ('resolved','closed')) desc, g.due_at asc nulls last limit 100`,
  );
}

// ================================================================ O10 · Renewals
export type RenewalStatusCount = { status: RenewalStatus; count: number };
export type RenewalBandCount = { band: string; count: number };
export type OpsRenewalRow = { renewalNo: string; policyNo: string; partyName: string; partyNo: string; line: Line; dueDate: string; status: RenewalStatus; band: string | null; propensity: number | null; segment: string | null; owner: string | null };

export async function opsRenewals(db: Db): Promise<{ byStatus: RenewalStatusCount[]; byBand: RenewalBandCount[]; rows: OpsRenewalRow[] }> {
  const [byStatus, byBand, rows] = await Promise.all([
    db.query<RenewalStatusCount>(`select status, count(*)::int as count from insure.renewals group by status`),
    db.query<RenewalBandCount>(`select coalesce(band, 'unscored') as band, count(*)::int as count from insure.renewals group by band`),
    db.query<OpsRenewalRow>(
      `select r.renewal_no as "renewalNo", p.policy_no as "policyNo", py.name as "partyName", py.party_no as "partyNo", p.line, r.due_date::text as "dueDate",
              r.status, r.band, r.propensity, r.segment, u.display_name as owner
         from insure.renewals r
         join insure.policies p on p.id = r.policy_id
         join insure.parties py on py.id = p.party_id
         left join insure.users u on u.id = r.owner_id
        where r.status not in ('issued','lost','ported_out','cancelled')
        order by r.due_date asc limit 100`),
  ]);
  return { byStatus, byBand, rows };
}

// ================================================================ Underwriting · renewal referrals
export type OpsRenewalReferral = {
  id: string; renewalNo: string; policyNo: string; partyName: string; line: Line; isGroup: boolean; status: RenewalStatus;
  reasons: string[]; raisedAt: string; dueAt: string; dueDate: string;
};

/** Open renewal referrals in the underwriter's lines and regions, without customers they declared a conflict with. Oldest due first. */
export async function opsRenewalReferrals(db: Db, actor: UserActor): Promise<OpsRenewalReferral[]> {
  const rows = await db.query<Omit<OpsRenewalReferral, 'reasons'> & { reasons: unknown }>(
    `select ur.id, r.renewal_no as "renewalNo", p.policy_no as "policyNo", py.name as "partyName", p.line, p.is_group as "isGroup", r.status,
            ur.reasons, ur.raised_at::text as "raisedAt", ur.due_at::text as "dueAt", r.due_date::text as "dueDate"
       from insure.underwriting_referrals ur
       join insure.renewals r on r.id = ur.renewal_id
       join insure.policies p on p.id = r.policy_id
       join insure.parties py on py.id = p.party_id
      where ur.status = 'open' and p.line = any($1::text[])
        and (cardinality($2::text[]) = 0 or py.region is null or py.region = any($2::text[]))
        and not (py.id::text = any($3::text[]))
      order by ur.due_at limit 100`,
    [actor.lines, actor.regions, actor.conflicts],
  );
  return rows.map((r) => ({
    ...r,
    reasons: Array.isArray(r.reasons)
      ? (r.reasons as unknown[]).map((x) => (typeof x === 'string' ? x : String((x as { note?: unknown; code?: unknown }).note ?? (x as { code?: unknown }).code ?? ''))).filter(Boolean)
      : [],
  }));
}

// ================================================================ O12 · Manager dashboards
export type DashStatusCount = { status: ClaimStatus; count: number };
export type DashWorkload = { queueRole: string | null; assignee: string | null; open: number; inProgress: number };
export type DashSlaRow = { bucket: string; onTrack: number; atRisk: number; breached: number };

export async function opsDashboards(db: Db, at: Date): Promise<{
  openClaims: number; pendingPayments: number; openFraud: number;
  byStatus: DashStatusCount[]; byLane: Array<{ lane: string; count: number }>; workload: DashWorkload[]; slaByStage: DashSlaRow[];
}> {
  const nowIso = at.toISOString();
  const [openClaims, pendingPayments, openFraud, byStatus, byLane, workload, slaByStage] = await Promise.all([
    db.one<{ n: number }>(`select count(*)::int as n from insure.claims where status not in ('draft','closed','closed_awaiting_documents','paid','rejected','withdrawn')`),
    db.one<{ n: number }>(`select count(*)::int as n from insure.payments where status in ('awaiting_release','instructed','failed','returned')`),
    db.one<{ n: number }>(`select count(*)::int as n from insure.fraud_alerts where status = 'open'`),
    db.query<DashStatusCount>(`select status, count(*)::int as count from insure.claims where status not in ('draft','closed','closed_awaiting_documents','paid','rejected','withdrawn') group by status order by count desc`),
    db.query<{ lane: string; count: number }>(`select coalesce(lane, 'unassigned') as lane, count(*)::int as count from insure.claims where status not in ('draft','closed','paid','rejected','withdrawn') group by lane order by count desc`),
    db.query<DashWorkload>(
      `select t.queue_role as "queueRole", u.display_name as assignee,
              count(*) filter (where t.status = 'open')::int as open,
              count(*) filter (where t.status = 'in_progress')::int as "inProgress"
         from insure.tasks t left join insure.users u on u.id = t.assignee_id
        where t.status in ('open','in_progress') group by t.queue_role, u.display_name order by (count(*)) desc limit 20`),
    db.query<DashSlaRow>(
      `select case when c.status in ('registered','documents_pending','under_validation') then 'Intake & validation'
                   when c.status in ('under_assessment','under_investigation','rejection_recommended') then 'Assessment'
                   when c.status in ('approved','partly_approved','payment_in_progress','payment_failed') then 'Settlement'
                   else 'Other' end as bucket,
              count(*) filter (where c.sla_due_at is null or c.sla_paused_at is not null or c.sla_due_at >= $1::timestamptz + interval '12 hours')::int as "onTrack",
              count(*) filter (where c.sla_paused_at is null and c.sla_due_at >= $1::timestamptz and c.sla_due_at < $1::timestamptz + interval '12 hours')::int as "atRisk",
              count(*) filter (where c.sla_paused_at is null and c.sla_due_at < $1::timestamptz)::int as breached
         from insure.claims c
        where c.status not in ('draft','closed','closed_awaiting_documents','paid','rejected','withdrawn')
        group by 1 order by 1`, [nowIso]),
  ]);
  return {
    openClaims: openClaims.n, pendingPayments: pendingPayments.n, openFraud: openFraud.n,
    byStatus, byLane, workload, slaByStage,
  };
}

// ================================================================ C8/O2 · Deduction disputes on one claim
export type OpsDisputeRow = {
  id: string;
  lineDescription: string;
  deductionPaise: number;
  reason: string;
  raisedByKind: string;
  raisedAt: string;
  dueAt: string;
  status: string;
  response: string | null;
  revisedPaise: number | null;
};

/** Open and resolved deduction disputes on a claim, for the reviewer who answers them (§15.1). */
export function opsClaimDisputes(db: Db, claimNo: string) {
  return db.query<OpsDisputeRow>(
    `select d.id, l.description as "lineDescription", l.deduction_paise as "deductionPaise", d.reason,
            d.raised_by_kind as "raisedByKind", d.raised_at::text as "raisedAt", d.due_at::text as "dueAt",
            d.status, d.response, d.revised_paise as "revisedPaise"
       from insure.disputes d
       join insure.claims c on c.id = d.claim_id
       join insure.assessment_lines l on l.id = d.line_id
      where c.claim_no = $1
      order by (d.status = 'open') desc, d.raised_at desc`, [claimNo]);
}

// ================================================================ C15/O · Service requests (policy changes)
export type OpsServiceRequestRow = {
  id: string;
  requestNo: string;
  kind: string;
  holder: string;
  policyNo: string | null;
  partyNo: string;
  summary: string | null;
  status: string;
  raisedAt: string;
  dueAt: string;
};

/** Open policy-change requests, or those closed in the last 30 days, for the contact centre and renewal operations queue. */
export function opsServiceRequests(db: Db, open: boolean, at: Date) {
  const where = open ? "s.status in ('open','in_progress')" : "s.status not in ('open','in_progress') and s.completed_at > $1::timestamptz - interval '30 days'";
  return db.query<OpsServiceRequestRow>(
    `select s.id, s.request_no as "requestNo", s.kind, py.name as holder, p.policy_no as "policyNo", py.party_no as "partyNo",
            s.details ->> 'summary' as summary, s.status, s.raised_at::text as "raisedAt", s.due_at::text as "dueAt"
       from insure.service_requests s
       join insure.parties py on py.id = s.party_id
       left join insure.policies p on p.id = s.policy_id
      where ${where}
      order by ${open ? 's.due_at' : 's.completed_at desc nulls last'} limit 100`, open ? [] : [at.toISOString()]);
}
