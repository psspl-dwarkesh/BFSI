// Read models for the Partner Hub (P2–P11). Every query is scoped to the signed-in partner: partner-org
// entities (pre-auth, surveys, investigations, commission, profile, payee accounts) are filtered by
// actor.partnerId / actor.id, and claim rows go through claimScope() so a desk only ever reads its own
// assigned casework. Pages call these through read() after requirePageRole('partner', …); nothing mutates.
import 'server-only';
import type { ClaimStatus, Line, RenewalStatus, UserActor } from '../core/types.ts';
import type { Db } from '../db.ts';
import { claimScope } from '../policy.ts';

// ---------------------------------------------------------------- shared shapes
export type BillLine = {
  id: string; lineNo: number; category: string; description: string;
  claimedPaise: number; payablePaise: number; deductionPaise: number;
  reasonCode: string | null; clause: string | null; explanation: string | null; comparePaise: number | null;
};

// ================================================================ P2 pre-authorisation desk (hospital_desk, tpa)
export type PreauthRequest = {
  requestNo: string; claimNo: string | null; patient: string | null; kind: 'initial' | 'enhancement' | 'discharge';
  diagnosis: string; diagnosisCode: string | null; procedureName: string | null; roomCategory: string | null;
  expectedDays: number | null; estimatePaise: number; approvedPaise: number | null; customerSharePaise: number | null;
  /** Stored status, except a confirmed refusal reads 'not_approved' (see hospitalPreauth). */
  status: string; requestedAt: string; dueAt: string; escalateAt: string; escalated: boolean; decidedAt: string | null; note: string | null;
};

/**
 * Request status as the hospital may see it. A denial the medical officer only recommended stays
 * 'denial_recommended' (shown as under review); one a claims manager confirmed (confirmCashlessDenial, audited as
 * preauth.denial_confirmed) reads 'not_approved'. The stored status does not change on confirmation, so the
 * confirmation is read from the audit trail.
 */
export async function hospitalPreauth(db: Db, actor: UserActor): Promise<{ initial: PreauthRequest[]; enhancement: PreauthRequest[]; discharge: PreauthRequest[] }> {
  const rows = await db.query<PreauthRequest>(
    `select pr.request_no as "requestNo", c.claim_no as "claimNo", coalesce(m.name, py.name) as patient, pr.kind,
            pr.diagnosis, pr.diagnosis_code as "diagnosisCode", pr.procedure_name as "procedureName",
            pr.room_category as "roomCategory", pr.expected_days as "expectedDays", pr.estimate_paise as "estimatePaise",
            pr.approved_paise as "approvedPaise", pr.customer_share_paise as "customerSharePaise",
            case when pr.status = 'denial_recommended' and exists (
                   select 1 from insure.audit_events ae
                    where ae.action = 'preauth.denial_confirmed' and ae.record_type = 'claim'
                      and ae.record_ref = c.claim_no and ae.detail->>'requestNo' = pr.request_no)
                 then 'not_approved' else pr.status end as status,
            pr.requested_at::text as "requestedAt", pr.due_at::text as "dueAt", pr.escalate_at::text as "escalateAt",
            pr.escalated, pr.decided_at::text as "decidedAt", pr.note
       from insure.preauth_requests pr
       join insure.claims c on c.id = pr.claim_id
       join insure.policies p on p.id = c.policy_id
       join insure.parties py on py.id = p.party_id
       left join insure.insured_members m on m.id = c.member_id
      where pr.hospital_id = $1::uuid
      order by pr.requested_at desc, pr.request_no desc`,
    [actor.partnerId],
  );
  return {
    initial: rows.filter((r) => r.kind === 'initial'),
    enhancement: rows.filter((r) => r.kind === 'enhancement'),
    discharge: rows.filter((r) => r.kind === 'discharge'),
  };
}

// ================================================================ P3 discharge & bill adjudication (hospital_desk, tpa)
export type DischargeCase = {
  claimNo: string | null; patient: string; status: ClaimStatus; claimedPaise: number | null;
  payablePaise: number | null; reportedAt: string | null; slaCode: string | null;
  slaStartedAt: string | null; slaDueAt: string | null; slaPausedAt: string | null; lines: BillLine[];
};

export async function hospitalDischarge(db: Db, actor: UserActor, at: Date): Promise<{ cases: DischargeCase[]; requests: PreauthRequest[]; readyForDischarge: string[] }> {
  const nowIso = at.toISOString();
  const scope = claimScope(actor, 1, nowIso);
  const pendingRequests = hospitalPreauth(db, actor); // independent of the cases below: runs alongside them
  pendingRequests.catch(() => undefined);
  const cases = await db.query<Omit<DischargeCase, 'lines'> & { assessmentId: string | null }>(
    `select c.claim_no as "claimNo", coalesce(m.name, py.name) as patient, c.status, c.claimed_paise as "claimedPaise",
            a.total_payable_paise as "payablePaise", c.reported_at::text as "reportedAt", c.sla_code as "slaCode",
            c.sla_started_at::text as "slaStartedAt", c.sla_due_at::text as "slaDueAt", c.sla_paused_at::text as "slaPausedAt",
            a.id as "assessmentId"
       from insure.claims c
       join insure.policies p on p.id = c.policy_id
       join insure.parties py on py.id = p.party_id
       left join insure.insured_members m on m.id = c.member_id
       left join lateral (select id, total_payable_paise from insure.assessments a
          where a.claim_id = c.id and a.kind in ('bill', 'settlement') order by version desc limit 1) a on true
      where ${scope.sql}
        and c.claim_type = 'cashless' and c.line = 'health'
        and c.status not in ('draft', 'withdrawn')
      order by c.reported_at desc nulls last, c.claim_no desc`,
    [...scope.params],
  );
  const assessmentIds = cases.map((c) => c.assessmentId).filter((x): x is string => Boolean(x));
  const lines = assessmentIds.length
    ? await db.query<BillLine & { assessmentId: string }>(
        `select assessment_id as "assessmentId", id, line_no as "lineNo", category, description,
                claimed_paise as "claimedPaise", payable_paise as "payablePaise", deduction_paise as "deductionPaise",
                reason_code as "reasonCode", clause, explanation, compare_paise as "comparePaise"
           from insure.assessment_lines where assessment_id = any($1::uuid[]) order by line_no`,
        [assessmentIds])
    : [];
  const all = await pendingRequests;
  const requests = all.discharge;
  // Ready for discharge: an authorised admission with no discharge request raised yet (a withdrawn one can be raised again).
  const raised = new Set(requests.filter((r) => r.status !== 'withdrawn').map((r) => r.claimNo));
  const readyForDischarge = [...new Set(all.initial.filter((r) => r.status === 'approved' && r.claimNo && !raised.has(r.claimNo)).map((r) => r.claimNo as string))];
  return {
    cases: cases.map(({ assessmentId, ...c }) => ({ ...c, lines: lines.filter((l) => l.assessmentId === assessmentId) })),
    requests,
    readyForDischarge,
  };
}

// ================================================================ P5 garage estimate desk (garage)
export type EstimateCase = {
  claimNo: string | null; customer: string; status: ClaimStatus; claimedPaise: number | null;
  /** Payable on the latest garage estimate as the policy terms calculate it (depreciation, deductibles). Not an approval. */
  assessedPaise: number | null;
  /** The amount of record from the latest repair authorisation decision (rules or assessor), if any. */
  authorisedPaise: number | null;
  reportedAt: string | null; repairStage: string | null; kind: string | null; lines: BillLine[];
};

export async function garageEstimates(db: Db, actor: UserActor, at: Date): Promise<EstimateCase[]> {
  const scope = claimScope(actor, 1, at.toISOString());
  const cases = await db.query<Omit<EstimateCase, 'lines'> & { assessmentId: string | null }>(
    `select c.claim_no as "claimNo", py.name as customer, c.status, c.claimed_paise as "claimedPaise",
            a.total_payable_paise as "assessedPaise", d.amount_paise as "authorisedPaise",
            c.reported_at::text as "reportedAt", c.repair_stage as "repairStage",
            a.kind, a.id as "assessmentId"
       from insure.claims c
       join insure.policies p on p.id = c.policy_id
       join insure.parties py on py.id = p.party_id
       left join lateral (select id, kind, total_payable_paise from insure.assessments a
          where a.claim_id = c.id and a.kind in ('garage_estimate', 'garage_supplementary') order by version desc limit 1) a on true
       left join lateral (select amount_paise from insure.decisions d
          where d.claim_id = c.id and d.subject = 'repair_authorisation' and d.outcome = 'authorised'
          order by d.decided_at desc limit 1) d on true
      where ${scope.sql} and c.line = 'motor' and c.status not in ('draft', 'withdrawn')
      order by c.reported_at desc nulls last, c.claim_no desc`,
    [...scope.params],
  );
  const assessmentIds = cases.map((c) => c.assessmentId).filter((x): x is string => Boolean(x));
  const lines = assessmentIds.length
    ? await db.query<BillLine & { assessmentId: string }>(
        `select assessment_id as "assessmentId", id, line_no as "lineNo", category, description,
                claimed_paise as "claimedPaise", payable_paise as "payablePaise", deduction_paise as "deductionPaise",
                reason_code as "reasonCode", clause, explanation, compare_paise as "comparePaise"
           from insure.assessment_lines where assessment_id = any($1::uuid[]) order by line_no`,
        [assessmentIds])
    : [];
  return cases.map(({ assessmentId, ...c }) => ({ ...c, lines: lines.filter((l) => l.assessmentId === assessmentId) }));
}

// ================================================================ P6 repairs & delivery (garage)
export type RepairCase = {
  claimNo: string | null; customer: string; status: ClaimStatus; repairStage: string | null;
  readyDate: string | null; deliveryConfirmedAt: string | null; claimedPaise: number | null;
  /** Final invoice number, once the garage has submitted it (submitFinalInvoice keeps it on the claim). */
  invoiceNo: string | null;
};

export function garageRepairs(db: Db, actor: UserActor, at: Date): Promise<RepairCase[]> {
  const scope = claimScope(actor, 1, at.toISOString());
  return db.query<RepairCase>(
    `select c.claim_no as "claimNo", py.name as customer, c.status, c.repair_stage as "repairStage",
            c.ready_date::text as "readyDate", c.delivery_confirmed_at::text as "deliveryConfirmedAt", c.claimed_paise as "claimedPaise",
            nullif(c.draft_data->>'invoiceNo', '') as "invoiceNo"
       from insure.claims c
       join insure.policies p on p.id = c.policy_id
       join insure.parties py on py.id = p.party_id
      where ${scope.sql} and c.line = 'motor' and c.repair_stage is not null
      order by array_position(array['awaiting_estimate','estimate_submitted','authorised','in_repair','ready','delivered'], c.repair_stage),
               c.ready_date nulls last, c.claim_no desc`,
    [...scope.params],
  );
}

// ================================================================ P9 survey assignments (surveyor)
export type SurveyAssignment = {
  claimNo: string | null; customer: string; status: string; inspectionMode: string | null;
  allocatedAt: string; allocationDueAt: string | null; inspectionAt: string | null; reportDueAt: string | null;
  reportedAt: string | null; decisionDueAt: string | null; assessedPaise: number | null;
};

export function surveyorSurveys(db: Db, actor: UserActor): Promise<SurveyAssignment[]> {
  return db.query<SurveyAssignment>(
    `select c.claim_no as "claimNo", py.name as customer, s.status, s.inspection_mode as "inspectionMode",
            s.allocated_at::text as "allocatedAt", s.allocation_due_at::text as "allocationDueAt",
            s.inspection_at::text as "inspectionAt", s.report_due_at::text as "reportDueAt",
            s.reported_at::text as "reportedAt", s.decision_due_at::text as "decisionDueAt",
            s.assessed_paise as "assessedPaise"
       from insure.surveys s
       join insure.claims c on c.id = s.claim_id
       join insure.policies p on p.id = c.policy_id
       join insure.parties py on py.id = p.party_id
      where s.surveyor_id = $1::uuid
      order by s.allocated_at desc`,
    [actor.partnerId],
  );
}

// ================================================================ P10 investigation casefiles (investigator)
export type InvestigationTask = { id: string | null; text: string; done: boolean };
export type InvestigationCase = {
  caseNo: string; claimNo: string | null; brief: string; tasks: InvestigationTask[];
  findings: string[]; openedAt: string; deadlineAt: string; closedAt: string | null;
  /** Outcome, category and note stay with the insurer's fraud unit until the case is closed (null while open). */
  outcome: string | null; fraudCategory: string | null; outcomeNote: string | null; extensionCount: number;
};

export async function investigatorCases(db: Db, actor: UserActor): Promise<InvestigationCase[]> {
  const rows = await db.query<Omit<InvestigationCase, 'tasks' | 'findings'> & { tasks: unknown; findings: unknown }>(
    `select i.case_no as "caseNo", c.claim_no as "claimNo", i.brief, i.tasks, i.findings,
            i.opened_at::text as "openedAt", i.deadline_at::text as "deadlineAt", i.closed_at::text as "closedAt",
            case when i.closed_at is not null then i.outcome end as outcome,
            case when i.closed_at is not null then i.fraud_category end as "fraudCategory",
            case when i.closed_at is not null then i.outcome_note end as "outcomeNote",
            i.extension_count as "extensionCount"
       from insure.investigations i
       join insure.claims c on c.id = i.claim_id
      where i.field_partner_id = $1::uuid or i.investigator_id = $2::uuid
      order by i.opened_at desc`,
    [actor.partnerId, actor.id],
  );
  return rows.map((r) => ({
    ...r,
    tasks: Array.isArray(r.tasks)
      ? (r.tasks as Array<Record<string, unknown>>).map((t) => ({ id: typeof t.id === 'string' && t.id ? t.id : null, text: String(t.text ?? t.task ?? ''), done: Boolean(t.done) }))
      : [],
    findings: Array.isArray(r.findings) ? (r.findings as Array<Record<string, unknown> | string>).map((f) => (typeof f === 'string' ? f : String(f.text ?? f.finding ?? f.note ?? ''))) : [],
  }));
}

// ================================================================ P7 agent customer book (agent)
export type BookPolicy = {
  policyNo: string; customer: string; planName: string; line: Line; status: string;
  sumInsuredPaise: number; premiumPaise: number; periodEnd: string;
  renewalNo: string | null; renewalStatus: RenewalStatus | null; renewalDue: string | null;
};

export function agentBook(db: Db, actor: UserActor): Promise<BookPolicy[]> {
  return db.query<BookPolicy>(
    `select p.policy_no as "policyNo", py.name as customer, p.plan_name as "planName", p.line, p.status,
            p.sum_insured_paise as "sumInsuredPaise", p.premium_paise as "premiumPaise", p.period_end::text as "periodEnd",
            r.renewal_no as "renewalNo", r.status as "renewalStatus", r.due_date::text as "renewalDue"
       from insure.policies p
       join insure.parties py on py.id = p.party_id
       left join lateral (select renewal_no, status, due_date from insure.renewals r
          where r.policy_id = p.id order by due_date desc limit 1) r on true
      where p.agent_user_id = $1::uuid
      order by p.period_end, p.policy_no`,
    [actor.id],
  );
}

// ================================================================ P7 renewal worklist ranked by premium at risk (agent)
export type WorklistRenewal = {
  renewalNo: string; policyNo: string; customer: string; line: Line; status: RenewalStatus;
  dueDate: string; band: string | null; premiumPaise: number; lastYearPaise: number | null;
  topReasons: WorklistReason[]; nbaAction: string | null; nbaReason: string | null;
};
export type WorklistReason = { code: string } | { en: string; hi: string };

export async function agentWorklist(db: Db, actor: UserActor): Promise<WorklistRenewal[]> {
  const rows = await db.query<Omit<WorklistRenewal, 'topReasons'> & { topReasons: unknown }>(
    `select r.renewal_no as "renewalNo", p.policy_no as "policyNo", py.name as customer, p.line, r.status,
            r.due_date::text as "dueDate", r.band,
            coalesce(q.total_paise, p.premium_paise) as "premiumPaise", q.last_year_paise as "lastYearPaise",
            r.top_reasons as "topReasons", r.nba_action as "nbaAction", r.nba_reason as "nbaReason"
       from insure.renewals r
       join insure.policies p on p.id = r.policy_id
       join insure.parties py on py.id = p.party_id
       left join lateral (select total_paise, last_year_paise from insure.quotes q where q.renewal_id = r.id order by version desc limit 1) q on true
      where p.agent_user_id = $1::uuid
        and r.status not in ('issued', 'lost', 'ported_out', 'cancelled')
      order by array_position(array['very_high_risk','at_risk','uncertain','likely'], r.band) nulls last,
               coalesce(q.total_paise, p.premium_paise) desc, r.due_date`,
    [actor.id],
  );
  return rows.map((r) => ({
    ...r,
    topReasons: Array.isArray(r.topReasons) ? r.topReasons.map(reasonText).filter((t): t is WorklistReason => t !== null) : [],
  }));
}

/** Stored reasons come in two shapes: a code (`{ code }` or a bare string) or the scorer's bilingual text (`{ en, hi }`). */
function reasonText(t: unknown): WorklistReason | null {
  if (typeof t === 'string') return t.trim() ? { code: t } : null;
  if (!t || typeof t !== 'object') return null;
  const o = t as Record<string, unknown>;
  if (typeof o.en === 'string' && o.en.trim()) return { en: o.en, hi: typeof o.hi === 'string' && o.hi.trim() ? o.hi : o.en };
  if (typeof o.code === 'string' && o.code.trim()) return { code: o.code };
  return null;
}

// ================================================================ P8 assist a customer + commission (agent)
export type AssistItem = { claimNo: string | null; customer: string; line: Line; status: ClaimStatus; reportedAt: string | null };
export type CommissionEntry = { policyNo: string; customer: string; premiumPaise: number; ratePercent: number; amountPaise: number; status: string; at: string };

export async function agentAssist(db: Db, actor: UserActor, at: Date): Promise<{
  openClaims: AssistItem[]; commissions: CommissionEntry[]; accruedPaise: number; paidPaise: number;
}> {
  const scope = claimScope(actor, 1, at.toISOString());
  const [openClaims, commissions] = await Promise.all([
    db.query<AssistItem>(
      `select c.claim_no as "claimNo", py.name as customer, c.line, c.status, c.reported_at::text as "reportedAt"
         from insure.claims c
         join insure.policies p on p.id = c.policy_id
         join insure.parties py on py.id = p.party_id
        where ${scope.sql} and c.status not in ('draft', 'paid', 'closed', 'closed_awaiting_documents', 'rejected', 'withdrawn')
        order by c.reported_at desc nulls last, c.claim_no desc`,
      [...scope.params]),
    db.query<CommissionEntry>(
      `select p.policy_no as "policyNo", py.name as customer, ce.premium_paise as "premiumPaise",
              ce.rate_percent as "ratePercent", ce.amount_paise as "amountPaise", ce.status, ce.at::text as at
         from insure.commission_entries ce
         join insure.policies p on p.id = ce.policy_id
         join insure.parties py on py.id = p.party_id
        where ce.agent_user_id = $1::uuid order by ce.at desc, p.policy_no`,
      [actor.id]),
  ]);
  const accruedPaise = commissions.filter((c) => c.status === 'accrued').reduce((s, c) => s + Number(c.amountPaise), 0);
  const paidPaise = commissions.filter((c) => c.status === 'paid').reduce((s, c) => s + Number(c.amountPaise), 0);
  return { openClaims, commissions, accruedPaise, paidPaise };
}

// ================================================================ P4/P6 partner payment advice (any partner)
export type PartnerPayment = {
  paymentNo: string; claimNo: string | null; purpose: string; payeeLabel: string; amountPaise: number;
  interestPaise: number; rail: string; status: string; bankRef: string | null; failureReason: string | null; atDate: string;
};

export async function partnerPayments(db: Db, actor: UserActor): Promise<{ payments: PartnerPayment[]; commissions: CommissionEntry[]; isAgent: boolean }> {
  const isAgent = actor.roles.includes('agent');
  const [payments, commissions] = await Promise.all([
    db.query<PartnerPayment>(
      `select pm.payment_no as "paymentNo", c.claim_no as "claimNo", pm.purpose, pm.payee_label as "payeeLabel",
              pm.amount_paise as "amountPaise", pm.interest_paise as "interestPaise", pm.rail, pm.status,
              pm.bank_ref as "bankRef", pm.failure_reason as "failureReason",
              coalesce(pm.settled_at, pm.instructed_at, pm.created_at)::text as "atDate"
         from insure.payments pm
         join insure.payee_accounts pa on pa.id = pm.payee_account_id
         left join insure.claims c on c.id = pm.claim_id
        where pa.owner_partner_id = $1::uuid
        order by coalesce(pm.settled_at, pm.instructed_at, pm.created_at) desc`,
      [actor.partnerId]),
    isAgent
      ? db.query<CommissionEntry>(
          `select p.policy_no as "policyNo", py.name as customer, ce.premium_paise as "premiumPaise",
                  ce.rate_percent as "ratePercent", ce.amount_paise as "amountPaise", ce.status, ce.at::text as at
             from insure.commission_entries ce
             join insure.policies p on p.id = ce.policy_id
             join insure.parties py on py.id = p.party_id
            where ce.agent_user_id = $1::uuid order by ce.at desc`,
          [actor.id])
      : Promise.resolve([] as CommissionEntry[]),
  ]);
  return { payments, commissions, isAgent };
}

// ================================================================ P11 partner profile (any partner)
export type PartnerDetail = {
  name: string; partnerNo: string; type: string; city: string; region: string; category: string | null;
  empanelmentStatus: string; cashlessStatus: string; scorecard: Record<string, unknown>;
  phoneMasked: string | null; gstin: string | null; agreementAcceptedAt: string | null;
  address: string | null; lat: number | null; lng: number | null; details: Record<string, unknown>;
};
export type BankAccount = { holderName: string; bankName: string; ifsc: string; accountLast4: string; status: string; verifiedAt: string | null };

/** P11. The partner's internal risk score and rate cards are not read: neither is shown to the partner. */
export async function partnerProfile(db: Db, actor: UserActor): Promise<{ partner: PartnerDetail | null; accounts: BankAccount[] }> {
  const [partner, accounts] = await Promise.all([
    db.maybe<PartnerDetail>(
      `select name, partner_no as "partnerNo", type, city, region, category,
              empanelment_status as "empanelmentStatus", cashless_status as "cashlessStatus",
              scorecard, phone_masked as "phoneMasked", gstin, agreement_accepted_at::text as "agreementAcceptedAt",
              address, lat::float8 as lat, lng::float8 as lng, details
         from insure.partners where id = $1::uuid`, [actor.partnerId]),
    db.query<BankAccount>(
      `select holder_name as "holderName", bank_name as "bankName", ifsc, account_last4 as "accountLast4",
              status, verified_at::text as "verifiedAt"
         from insure.payee_accounts where owner_partner_id = $1::uuid and status <> 'deactivated' order by created_at desc`, [actor.partnerId]),
  ]);
  return { partner, accounts };
}
