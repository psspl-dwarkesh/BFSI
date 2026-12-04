// The automated stages after registration (§6 flow): validation → coverage sheet → fraud & risk → triage lane →
// straight-through approval where every condition holds, otherwise assignment to a person. Automation only ever
// approves (§10): failing any STP condition routes to the standard lane, never to a rejection.

import type { Ctx } from '../../db.ts';
import { asActor, audit, emit } from '../../db.ts';
import { systemActor, type Lane } from '../../core/types.ts';
import { liveConfig, type ClaimThresholds } from '../../config.ts';
import { ageOn } from '../../clock.ts';
import {
  evaluateCoverage, scoreFraud, triageClaim, evaluateStp, adjudicateHealthBill, resolveCopayPercent,
  type CoverageInput, type HealthBillLine, type HealthProductRules, type MotorProductRules, type ProductRules,
} from '../../engines/index.ts';
import { notifyParty } from '../notify.ts';
import { createTask } from '../tasks.ts';
import { loadClaim, moveClaim, pauseClock, resumeClock, shortRef, type ClaimRow } from './common.ts';
import { missingMandatory } from './documents.ts';
import { recordApproval } from './decisions.ts';

export const VALIDATION_ACTOR = systemActor('rule:VALIDATION@2026.11', 'Validation rules');

type PolicyInfo = {
  policy_no: string; status: CoverageInput['policy']['status']; period_start: string; period_end: string; first_inception: string; premium_mode: CoverageInput['policy']['premiumMode'];
  sum_insured_paise: number; cumulative_bonus_paise: number; add_ons: string[]; deductible_paise: number; copay_percent: number; wording_version: string;
  rules: ProductRules; risk: Record<string, unknown>; financier: string | null; party_id: string; agent_user_id: string | null;
};

async function policyInfo(ctx: Ctx, policyId: string): Promise<PolicyInfo> {
  return ctx.db.one<PolicyInfo>(
    `select p.policy_no, p.status, p.period_start::text, p.period_end::text, p.first_inception::text, p.premium_mode, p.sum_insured_paise, p.cumulative_bonus_paise,
            p.add_ons, p.deductible_paise, p.copay_percent, p.wording_version, pr.rules, p.risk, p.financier, p.party_id, p.agent_user_id
       from insure.policies p join insure.products pr on pr.code = p.product_code where p.id = $1`, [policyId]);
}

async function usedSumInsured(ctx: Ctx, claim: ClaimRow): Promise<number> {
  const row = await ctx.db.one<{ used: number }>(
    `select coalesce(sum(l.amount_paise), 0)::bigint as used from insure.ledger_entries l join insure.claims c on c.id = l.claim_id
      where c.policy_id = $1 and c.id <> $2 and l.account in ('payable', 'paid') and l.amount_paise > 0 and l.account = 'paid'`,
    [claim.policy_id, claim.id]);
  return row.used;
}

export async function buildCoverageInput(ctx: Ctx, claim: ClaimRow): Promise<CoverageInput> {
  const p = await policyInfo(ctx, claim.policy_id);
  const member = claim.member_id ? await ctx.db.maybe<{ name: string; relation: string; dob: string; covered_since: string; pre_existing: string[] }>(
    'select name, relation, dob::text, covered_since::text, pre_existing from insure.insured_members where id = $1', [claim.member_id]) : null;
  const disclosed = claim.member_id ? await ctx.db.query<{ condition: string }>("select condition from insure.disclosures where member_id = $1 and status <> 'referred'", [claim.member_id]) : [];
  const draft = claim.draft_data as Record<string, unknown>;
  const risk = p.risk as Record<string, unknown>;
  return {
    line: claim.line,
    claimType: claim.claim_type,
    asOf: ctx.now.toISOString(),
    policy: {
      policyNo: p.policy_no, status: p.status, periodStart: p.period_start, periodEnd: p.period_end, firstInception: p.first_inception,
      premiumMode: p.premium_mode, premiumReceived: p.status !== 'lapsed', sumInsuredPaise: p.sum_insured_paise, cumulativeBonusPaise: p.cumulative_bonus_paise,
      addOns: p.add_ons, deductiblePaise: p.deductible_paise, copayPercent: p.copay_percent, wordingVersion: p.wording_version, rules: p.rules,
      vehicle: claim.line === 'motor' ? {
        regNo: String(risk.regNo ?? ''), make: String(risk.make ?? ''), model: String(risk.model ?? ''), cc: Number(risk.cc ?? 1200),
        use: (risk.use as 'private' | 'commercial') ?? 'private', manufactureYear: Number(risk.manufactureYear ?? 2020), idvPaise: Number(risk.idvPaise ?? 0),
      } : undefined,
      financier: p.financier,
    },
    member: member ? { name: member.name, relation: member.relation, dob: member.dob, coveredSince: member.covered_since, preExisting: member.pre_existing, disclosedConditions: disclosed.map((d) => d.condition) } : undefined,
    claim: {
      incidentAt: claim.incident_at ?? ctx.now.toISOString(),
      reportedAt: claim.created_at,
      cause: claim.cause ?? (claim.line === 'health' ? 'illness' : 'accident'),
      diagnosis: (draft.diagnosis as string | undefined) ?? undefined,
      procedureCode: (draft.procedureCode as string | undefined) ?? undefined,
      claimedPaise: claim.claimed_paise ?? 0,
      vehicleRegNo: (draft.vehicleRegNo as string | undefined) ?? (claim.line === 'motor' ? String(risk.regNo ?? '') : undefined),
      driverLicenceValid: draft.dlNo === undefined ? (claim.line === 'motor' ? true : undefined) : !String(draft.dlNo).endsWith('X'),
      vehicleUseAtLoss: 'private',
      otherPoliciesCovering: Number(draft.otherPolicies ?? 0),
    },
    usedSumInsuredPaise: await usedSumInsured(ctx, claim),
  };
}

export async function runCoverage(ctx: Ctx, claim: ClaimRow) {
  const input = await buildCoverageInput(ctx, claim);
  const out = evaluateCoverage(input);
  const prev = await ctx.db.maybe<{ version: number }>('select max(version) as version from insure.coverage_sheets where claim_id = $1', [claim.id]);
  const version = (prev?.version ?? 0) + 1;
  await ctx.db.query(
    `insert into insure.coverage_sheets(claim_id, version, rules_version, results, summary, created_by, created_at) values ($1,$2,$3,$4,$5,$6,$7)`,
    [claim.id, version, out.rulesVersion, JSON.stringify(out.results), JSON.stringify({ ...out.summary, overall: out.overall, availableSumInsuredPaise: out.availableSumInsuredPaise }), ctx.actor.id, ctx.now.toISOString()],
  );
  emit(ctx, 'claim.coverage.evaluated', { claimId: claim.id, recordRef: claim.claim_no, partyId: claim.party_id }, { version, overall: out.overall, rulesVersion: out.rulesVersion });
  return { ...out, version };
}

/** Mock line-item extraction of a final hospital bill (the extraction gateway returns lines with confidence). */
export function mockBillLines(claimedPaise: number, diagnosis: string, days: number, roomRentPerDayPaise: number, seed: number): HealthBillLine[] {
  const room = roomRentPerDayPaise * days;
  const rest = Math.max(claimedPaise - room, 1_000_000);
  const share = (p: number) => Math.round((rest * p) / 100 / 100) * 100;
  const lines: HealthBillLine[] = [
    { lineNo: 1, category: 'room', description: `Room rent (${days} days)`, days, quantity: days, claimedPaise: room, confidence: 0.97 },
    { lineNo: 2, category: 'nursing', description: 'Nursing charges', days, quantity: days, claimedPaise: share(8), confidence: 0.93 },
    { lineNo: 3, category: 'surgeon', description: 'Surgeon / consultant fees', quantity: 1, claimedPaise: share(22), confidence: 0.91 },
    { lineNo: 4, category: 'investigations', description: 'Blood tests and imaging', quantity: 1, claimedPaise: share(14), confidence: 0.9 },
    { lineNo: 5, category: 'medicines', description: 'Pharmacy — medicines', quantity: 1, claimedPaise: share(30), confidence: 0.84 + (seed % 5) / 100 },
    { lineNo: 6, category: 'consumables', description: 'Surgical consumables', quantity: 1, claimedPaise: share(12), confidence: 0.82 },
    { lineNo: 7, category: 'non_medical', description: 'Admission kit and toiletries', quantity: 1, claimedPaise: share(3), confidence: 0.95 },
    { lineNo: 8, category: 'other', description: `Procedure charges — ${diagnosis || 'treatment'}`, quantity: 1, claimedPaise: 0, confidence: 0.88 },
  ];
  const allocated = lines.reduce((t, l) => t + l.claimedPaise, 0);
  lines[7].claimedPaise = Math.max(0, claimedPaise - allocated);
  return lines.filter((l) => l.claimedPaise > 0);
}

export async function adjudicateBill(ctx: Ctx, claim: ClaimRow, billLines: HealthBillLine[], opts: { roomCategory: string; roomRentPerDayPaise: number; diagnosis: string; kind?: 'bill' | 'settlement' }) {
  const p = await policyInfo(ctx, claim.policy_id);
  const thresholds = await liveConfig<ClaimThresholds>('threshold', 'claims', ctx.db);
  const rules = p.rules as HealthProductRules;
  const member = claim.member_id ? await ctx.db.maybe<{ dob: string }>('select dob::text from insure.insured_members where id = $1', [claim.member_id]) : null;
  const used = await usedSumInsured(ctx, claim);
  const out = adjudicateHealthBill({
    lines: billLines, rules, sumInsuredPaise: p.sum_insured_paise, availableSumInsuredPaise: Math.max(0, p.sum_insured_paise + p.cumulative_bonus_paise - used),
    roomCategory: opts.roomCategory, actualRoomRentPerDayPaise: opts.roomRentPerDayPaise,
    copayPercent: resolveCopayPercent(p.copay_percent, rules, member ? ageOn(member.dob, ctx.now) : null), deductiblePaise: p.deductible_paise, addOns: p.add_ons,
    diagnosis: opts.diagnosis, confidenceThreshold: thresholds.body.amountConfidenceThreshold,
  });
  const prev = await ctx.db.maybe<{ version: number }>('select max(version) as version from insure.assessments where claim_id = $1', [claim.id]);
  await ctx.db.query("update insure.assessments set status = 'superseded' where claim_id = $1 and kind in ('bill','settlement') and status <> 'superseded'", [claim.id]);
  const a = await ctx.db.one<{ id: string }>(
    `insert into insure.assessments(claim_id, version, kind, author, author_label, status, total_claimed_paise, total_payable_paise, meta, created_at)
     values ($1,$2,$3,$4,$5,'submitted',$6,$7,$8,$9) returning id`,
    [claim.id, (prev?.version ?? 0) + 1, opts.kind ?? 'bill', ctx.actor.id, ctx.actor.name, out.totals.claimedPaise, out.netPayablePaise,
      JSON.stringify({ adjustments: out.adjustments, totals: out.totals, flaggedCount: out.flaggedCount, notes: out.notes, roomCategory: opts.roomCategory, roomRentPerDayPaise: opts.roomRentPerDayPaise, engine: 'calc-health@2026.11' }), ctx.now.toISOString()],
  );
  for (const l of out.lines) {
    await ctx.db.query(
      `insert into insure.assessment_lines(assessment_id, line_no, category, description, quantity, claimed_paise, payable_paise, reason_code, clause, explanation, confidence, review_state)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [a.id, l.lineNo, l.category, l.description, l.quantity, l.claimedPaise, l.payablePaise, l.reasonCode, l.clause, l.explanation ? JSON.stringify(l.explanation) : null, l.confidence ?? null, l.reviewState],
    );
  }
  emit(ctx, 'claim.assessment.submitted', { claimId: claim.id, recordRef: claim.claim_no, partyId: claim.party_id, partnerIds: [claim.hospital_id] }, { kind: opts.kind ?? 'bill', payable: out.netPayablePaise, flagged: out.flaggedCount });
  return { assessmentId: a.id, ...out };
}

export async function runFraud(ctx: Ctx, claim: ClaimRow) {
  const p = await policyInfo(ctx, claim.policy_id);
  const thresholds = await liveConfig<{ levels: Record<string, number> }>('authority_matrix', 'default', ctx.db);
  const docs = await ctx.db.query<{ id: string; forensic_flags: Array<{ code: string; otherClaimNo?: string }> }>(
    "select id, forensic_flags from insure.claim_documents where claim_id = $1 and state <> 'superseded'", [claim.id]);
  const forensic = docs.flatMap((d) => d.forensic_flags.filter((f) => f.code !== 'duplicate_photo').map((f) => f.code));
  const dupes = docs.flatMap((d) => d.forensic_flags.filter((f) => f.code === 'duplicate_photo').map((f) => ({ claimNo: f.otherClaimNo ?? '?', documentId: d.id })));
  const prior = await ctx.db.one<{ n: number }>(
    `select count(*)::int as n from insure.claims c join insure.policies p on p.id = c.policy_id
      where p.party_id = $1 and c.id <> $2 and c.status <> 'draft' and c.created_at > $3::timestamptz - interval '365 days'`,
    [claim.party_id, claim.id, ctx.now.toISOString()]);
  const payee = await ctx.db.maybe<{ created_at: string; account_fingerprint: string }>(
    "select created_at::text, account_fingerprint from insure.payee_accounts where owner_party_id = $1 and status in ('active','pending_approval') order by created_at desc limit 1", [claim.party_id]);
  const shared = payee ? await ctx.db.one<{ n: number }>(
    `select count(distinct pa.owner_party_id)::int as n from insure.payee_accounts pa where pa.account_fingerprint = $1 and pa.owner_party_id <> $2`, [payee.account_fingerprint, claim.party_id]) : { n: 0 };
  const provider = claim.hospital_id ?? claim.garage_id;
  const providerRow = provider ? await ctx.db.maybe<{ risk_score: number; registration_no: string | null }>('select risk_score, registration_no from insure.partners where id = $1', [provider]) : null;
  const draft = claim.draft_data as Record<string, unknown>;
  const rules = p.rules as Partial<HealthProductRules>;
  const diagnosis = String(draft.diagnosis ?? '').toLowerCase();
  const normal: number | undefined = rules.losNorms ? Object.entries(rules.losNorms).find(([k]) => diagnosis.includes(k))?.[1] : undefined;
  const out = scoreFraud({
    line: claim.line, claimType: claim.claim_type, incidentAt: claim.incident_at ?? ctx.now.toISOString(), reportedAt: claim.created_at,
    policyStart: p.period_start, policyEnd: p.period_end, firstInception: p.first_inception, claimedPaise: claim.claimed_paise ?? 0,
    approvalLimitL1Paise: thresholds.body.levels.L1, lengthOfStayDays: Number(draft.losDays ?? 0) || undefined, normalStayDays: normal,
    garageCostRatioVsPeers: Number(draft.garageCostRatio ?? 0) || undefined, forensicFlags: forensic, duplicatePhotoMatches: dupes,
    sharedAttributes: shared.n > 0 ? [{ kind: 'bank_account', otherClaims: shared.n }] : [], providerRiskScore: providerRow?.risk_score ?? 10,
    registryHits: providerRow?.registration_no?.endsWith('-BL') ? ['Provider on industry blacklist'] : [],
    priorClaims12m: prior.n, payeeChangedDaysAgo: payee ? Math.floor((ctx.now.getTime() - Date.parse(payee.created_at)) / 86400_000) : null,
    lateIntimationDays: claim.incident_at ? Math.max(0, Math.floor((Date.parse(claim.created_at) - Date.parse(claim.incident_at)) / 86400_000)) : 0,
  });
  await ctx.db.query('update insure.claims set fraud_score = $2, fraud_band = $3, fraud_reasons = $4 where id = $1',
    [claim.id, out.score, out.band, JSON.stringify(out.reasons)]);
  emit(ctx, 'claim.fraud.scored', { claimId: claim.id, recordRef: claim.claim_no }, { score: out.score, band: out.band, modelRef: out.modelRef });
  audit(ctx, 'decision.fraud_score', 'claim', claim.claim_no, { modelRef: out.modelRef, score: out.score, band: out.band, reasons: out.reasons.slice(0, 3) });
  if (out.band !== 'low' || out.hardRedFlag) {
    const open = await ctx.db.maybe("select 1 from insure.fraud_alerts where claim_id = $1 and status = 'open'", [claim.id]);
    if (!open) {
      const alertNo = shortRef('FA');
      await ctx.db.query(
        `insert into insure.fraud_alerts(alert_no, claim_id, score, band, layers, reasons, evidence, model_ref, raised_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [alertNo, claim.id, out.score, out.band, out.layers, JSON.stringify(out.reasons), JSON.stringify({ duplicates: dupes }), out.modelRef, ctx.now.toISOString()]);
      await createTask(ctx, { type: 'fraud_alert', title: `Fraud alert ${alertNo} on ${claim.claim_no}`, recordType: 'claim', recordId: claim.id, recordRef: claim.claim_no, queueRole: 'fraud_investigator', dueAt: new Date(ctx.now.getTime() + 2 * 86400_000), priority: out.band === 'high' ? 1 : 2 });
      emit(ctx, 'fraud.alert.raised', { claimId: claim.id, recordRef: claim.claim_no }, { alertNo, score: out.score });
    }
  }
  return out;
}

/** Skill, authority, language, region and workload-aware assignment (§6.5). */
export async function assignClaim(ctx: Ctx, claim: ClaimRow, lane: Lane, amountPaise: number): Promise<string | null> {
  const role = lane === 'complex' || lane === 'suspicious' ? 'senior_processor' : 'claims_processor';
  const candidate = await ctx.db.maybe<{ id: string }>(
    `select u.id from insure.users u join insure.role_assignments r on r.user_id = u.id and r.role = $1 and r.status = 'active'
      where u.active and $2 = any(u.lines) and (cardinality(u.regions) = 0 or $3 = any(u.regions))
        and not exists (select 1 from insure.user_conflicts uc where uc.user_id = u.id and uc.party_id = $4)
        and u.id is distinct from $6
      order by (u.authority_limit_paise >= $5) desc,
               (select count(*) from insure.claims c2 where c2.assigned_to = u.id and c2.status in ('under_assessment','under_validation','documents_pending')) asc,
               u.display_name
      limit 1`,
    [role, claim.line, claim.region ?? '', claim.party_id, amountPaise, claim.filed_by]);
  const fallback = candidate ?? await ctx.db.maybe<{ id: string }>(
    `select u.id from insure.users u join insure.role_assignments r on r.user_id = u.id and r.role = 'claims_processor' and r.status = 'active'
      where u.active and $1 = any(u.lines) order by u.display_name limit 1`, [claim.line]);
  if (fallback) {
    await ctx.db.query('update insure.claims set assigned_to = $2 where id = $1', [claim.id, fallback.id]);
    emit(ctx, 'claim.assigned', { claimId: claim.id, recordRef: claim.claim_no }, { to: fallback.id, lane });
  }
  return fallback?.id ?? null;
}

/**
 * Runs validation as automation. Safe to call repeatedly: it advances the claim as far as the facts allow.
 */
export async function runValidation(outer: Ctx, claimId: string): Promise<{ status: string; lane?: Lane; stp?: boolean }> {
  return asActor(outer, VALIDATION_ACTOR, async (ctx) => {
    let claim = await loadClaim(ctx, claimId, { lock: true });
    if (claim.status === 'reopened') claim = await moveClaim(ctx, claim, 'under_validation', 'Reopened claim returned to validation');
    if (claim.status === 'registered' || claim.status === 'documents_pending') {
      const missing = claim.claim_type === 'cashless' ? [] : await missingMandatory(ctx, claim);
      if (missing.length) {
        if (claim.status === 'registered') {
          claim = await moveClaim(ctx, claim, 'documents_pending', `Waiting for: ${missing.map((m) => m.label.en).join(', ')}`);
        }
        return { status: claim.status };
      }
      await resumeClock(ctx, claim.id);
      claim = await moveClaim(ctx, claim, 'under_validation', 'All mandatory documents received');
    }
    if (claim.status !== 'under_validation') return { status: claim.status };

    const coverage = await runCoverage(ctx, claim);
    const fraud = await runFraud(ctx, claim);
    const thresholds = await liveConfig<ClaimThresholds>('threshold', 'claims', ctx.db);
    const docs = await ctx.db.query<{ extraction: { fields?: Array<{ confidence: number }> }; forensic_flags: unknown[] }>(
      "select extraction, forensic_flags from insure.claim_documents where claim_id = $1 and state <> 'superseded'", [claim.id]);
    const confidences = docs.flatMap((d) => d.extraction?.fields?.map((f) => f.confidence) ?? []);
    const minConf = confidences.length ? Math.min(...confidences) : null;
    const draft = claim.draft_data as Record<string, unknown>;
    const prior = await ctx.db.one<{ n: number }>(
      `select count(*)::int as n from insure.claims c join insure.policies p on p.id = c.policy_id where p.party_id = $1 and c.id <> $2 and c.status <> 'draft' and c.created_at > $3::timestamptz - interval '365 days'`,
      [claim.party_id, claim.id, ctx.now.toISOString()]);

    // Health reimbursement: line-item adjudication of the extracted final bill.
    let payable = claim.claimed_paise ?? 0;
    if (claim.line === 'health' && claim.claim_type === 'reimbursement') {
      const existing = await ctx.db.maybe<{ id: string; total_payable_paise: number }>("select id, total_payable_paise from insure.assessments where claim_id = $1 and kind = 'bill' and status <> 'superseded' order by version desc limit 1", [claim.id]);
      if (existing) payable = existing.total_payable_paise;
      else if (claim.claimed_paise) {
        const days = Number(draft.losDays ?? 3);
        const lines = mockBillLines(claim.claimed_paise, String(draft.diagnosis ?? ''), days, Number(draft.roomRentPerDayPaise ?? 450000), claim.claimed_paise % 97);
        const bill = await adjudicateBill(ctx, claim, lines, { roomCategory: String(draft.roomCategory ?? 'single_private'), roomRentPerDayPaise: Number(draft.roomRentPerDayPaise ?? 450000), diagnosis: String(draft.diagnosis ?? '') });
        payable = bill.netPayablePaise;
      }
    }

    const triage = triageClaim({
      line: claim.line, claimType: claim.claim_type, claimedPaise: claim.claimed_paise ?? 0, coverageOverall: coverage.overall,
      minDocConfidence: minConf, fraudScore: fraud.score, fraudBand: fraud.band, hardRedFlag: fraud.hardRedFlag, priorClaims12m: prior.n,
      injury: Boolean(draft.injury), thirdParty: claim.claim_type === 'third_party' || Boolean(draft.thirdPartyInvolved), totalLossSuspected: Boolean(draft.totalLoss),
      multiplePolicies: Number(draft.otherPolicies ?? 0) > 0, legalNotice: Boolean(draft.legalNotice), catastrophe: Boolean(claim.catastrophe_event_id),
      thresholds: { fastMaxPaise: thresholds.body.fastLaneMaxPaise, standardMaxPaise: thresholds.body.standardMaxPaise, confidenceThreshold: thresholds.body.confidenceThreshold },
    });
    await ctx.db.query('update insure.claims set lane = $2, lane_reasons = $3, lane_set_by = $4 where id = $1', [claim.id, triage.lane, JSON.stringify(triage.reasons), triage.ruleRef]);
    emit(ctx, 'claim.triaged', { claimId: claim.id, recordRef: claim.claim_no, partyId: claim.party_id }, { lane: triage.lane, reasons: triage.reasons, ruleRef: triage.ruleRef });
    audit(ctx, 'decision.triage', 'claim', claim.claim_no, { lane: triage.lane, reasons: triage.reasons, ruleRef: triage.ruleRef, thresholds: thresholds.ref });

    // Straight-through processing: only claims with a settled amount (reimbursement bill) qualify here.
    if (triage.lane === 'fast' && claim.line === 'health' && claim.claim_type === 'reimbursement') {
      const stp = await stpGate(ctx, claim, payable, coverage.overall, minConf, docs.reduce((n, d) => n + (d.forensic_flags?.length ?? 0), 0), fraud.band, thresholds.body);
      audit(ctx, 'decision.stp_gate', 'claim', claim.claim_no, { eligible: stp.eligible, failed: stp.failed, ruleRef: stp.ruleRef, thresholds: thresholds.ref });
      if (stp.eligible) {
        await recordApproval(ctx, claim, { amountPaise: payable, rationale: null, ruleRef: stp.ruleRef, configVersions: { thresholds: thresholds.ref, coverage: coverage.rulesVersion }, sampled: stp.sampleForAudit });
        return { status: 'approved', lane: triage.lane, stp: true };
      }
      await ctx.db.query('update insure.claims set lane = $2, lane_reasons = $3 where id = $1',
        [claim.id, 'standard', JSON.stringify([`Not eligible for straight-through: ${stp.failed.map((f) => f.text).join('; ')}`, ...triage.reasons])]);
    }

    claim = await moveClaim(ctx, claim, 'under_assessment', `Triaged to the ${triage.lane} lane`);
    const assignee = await assignClaim(ctx, claim, triage.lane, payable);
    if (assignee) {
      await createTask(ctx, { type: 'assess_claim', title: `Assess ${claim.claim_no}`, recordType: 'claim', recordId: claim.id, recordRef: claim.claim_no, assigneeId: assignee, dueAt: claim.sla_due_at ? new Date(claim.sla_due_at) : null, priority: triage.lane === 'complex' ? 2 : 3 });
    }
    if (triage.lane === 'suspicious') {
      await notifyParty(ctx, { partyId: claim.party_id, template: 'claim.verification', claimId: claim.id, recordRef: claim.claim_no, vars: { claim_no: claim.claim_no } });
    } else {
      await notifyParty(ctx, { partyId: claim.party_id, template: 'claim.status', claimId: claim.id, recordRef: claim.claim_no, vars: { claim_no: claim.claim_no, status: 'being assessed by our team' } });
    }
    return { status: 'under_assessment', lane: triage.lane };
  });
}

async function stpGate(ctx: Ctx, claim: ClaimRow, amountPaise: number, coverageOverall: 'pass' | 'fail' | 'refer', minConf: number | null, authenticityFlags: number, fraudBand: 'low' | 'medium' | 'high', t: ClaimThresholds) {
  const kill = await ctx.db.maybe<{ active: boolean }>(
    "select bool_or(active) as active from insure.kill_switches where decision_point = 'stp' and scope in ('all', $1, $2)", [claim.product_code, claim.region ?? '']);
  const payee = await ctx.db.maybe<{ verified_at: string | null; cooling_off_until: string | null }>(
    "select verified_at::text, cooling_off_until::text from insure.payee_accounts where owner_party_id = $1 and status = 'active' order by created_at desc limit 1", [claim.party_id]);
  const openGrievance = await ctx.db.maybe("select 1 from insure.grievances where party_id = $1 and status not in ('resolved','closed')", [claim.party_id]);
  const openInv = await ctx.db.maybe("select 1 from insure.investigations i join insure.claims c on c.id = i.claim_id where c.policy_id = $1 and i.closed_at is null", [claim.policy_id]);
  const today = await ctx.db.one<{ total: number }>(
    `select coalesce(sum(d.amount_paise),0)::bigint as total from insure.decisions d where d.decided_by_rule like 'rule:STP%' and d.decided_at::date = $1::date`, [ctx.now.toISOString()]);
  const docsOk = (await missingMandatory(ctx, claim)).length === 0;
  return evaluateStp({
    amountPaise, capPaise: t.stpCapPaise[claim.claim_type] ?? 0, coverageOverall, mandatoryDocsPresent: docsOk, minDocConfidence: minConf,
    confidenceThreshold: t.confidenceThreshold, authenticityFlags, fraudBand, watchlistHit: false,
    payeeVerified: Boolean(payee?.verified_at), payeeInCoolingOff: Boolean(payee?.cooling_off_until && Date.parse(payee.cooling_off_until) > ctx.now.getTime()),
    openGrievance: Boolean(openGrievance), openInvestigation: Boolean(openInv), legalNotice: false, killSwitchActive: Boolean(kill?.active),
    dailyCapRemainingPaise: t.dailyStpCapPaise - today.total, providerDailyCapRemainingPaise: null, providerExcluded: false,
    samplingRatePercent: t.samplingRatePercent, sampleSeed: claim.claim_no ?? claim.id,
  });
}

/** Re-triage when facts change: new documents, a supplementary estimate or a fraud alert (§6.5). */
export async function retriage(outer: Ctx, claimId: string, reason: string) {
  return asActor(outer, VALIDATION_ACTOR, async (ctx) => {
    const claim = await loadClaim(ctx, claimId);
    if (!['under_assessment', 'under_validation'].includes(claim.status)) return;
    const fraud = await runFraud(ctx, claim);
    if (fraud.band === 'high' && claim.lane !== 'suspicious') {
      await ctx.db.query('update insure.claims set lane = $2, lane_reasons = $3, lane_set_by = $4 where id = $1',
        [claim.id, 'suspicious', JSON.stringify([`Re-triaged: ${reason}`, ...fraud.reasons.slice(0, 2).map((r) => r.text)]), 'rule:TRIAGE@2026.11']);
      emit(ctx, 'claim.triaged', { claimId: claim.id, recordRef: claim.claim_no }, { lane: 'suspicious', reason });
    }
  });
}

export async function pauseForQuery(ctx: Ctx, claimId: string) {
  await pauseClock(ctx, claimId, 'Waiting for your documents');
}
