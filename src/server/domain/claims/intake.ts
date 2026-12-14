// CLM-01 Digital First Notice of Loss (§6.1): minimum data to register, save & resume, duplicates, late intimation,
// assisted filing with OTP consent, emergency mode, catastrophe tagging, amendment and withdrawal.

import type { Ctx } from '../../db.ts';
import { DomainError, ForbiddenError, audit, emit } from '../../db.ts';
import type { ClaimType, Line } from '../../core/types.ts';
import { hasRole } from '../../core/types.ts';
import { liveConfig, type ChecklistItem } from '../../config.ts';
import { formatINR } from '../../core/money.ts';
import { notifyParty } from '../notify.ts';
import { createTask } from '../tasks.ts';
import { assertVersion, loadClaim, moveClaim, nextNumber, post, startClock, type ClaimRow } from './common.ts';
import { addSignal } from '../c2r.ts';
import { runGuidedEstimate } from './motor.ts';

export function checklistKey(line: Line, type: ClaimType): string {
  if (type === 'death') return 'death';
  if (line === 'health') return type === 'cashless' ? 'health_cashless' : 'health_reimbursement';
  if (type === 'theft') return 'motor_theft';
  if (type === 'third_party') return 'motor_third_party';
  return 'motor_own_damage';
}

export async function checklistFor(ctx: Pick<Ctx, 'db'>, claim: Pick<ClaimRow, 'line' | 'claim_type' | 'catastrophe_event_id'>): Promise<ChecklistItem[]> {
  const cfg = await liveConfig<{ items: ChecklistItem[] }>('checklist', checklistKey(claim.line, claim.claim_type), ctx.db);
  let items = cfg.body.items;
  if (claim.catastrophe_event_id) items = items.map((i) => (i.catastropheRelaxed ? { ...i, mandatory: false } : i));
  return items;
}

async function assertCanFileOn(ctx: Ctx, policyId: string): Promise<{ party_id: string; line: Line; status: string; period_start: string; period_end: string; agent_user_id: string | null }> {
  const policy = await ctx.db.maybe<{ party_id: string; line: Line; status: string; period_start: string; period_end: string; agent_user_id: string | null }>(
    'select party_id, line, status, period_start::text, period_end::text, agent_user_id from insure.policies where id = $1', [policyId]);
  if (!policy) throw new DomainError('not_found', { en: 'Policy not found', hi: 'पॉलिसी नहीं मिली।' }, 404);
  const a = ctx.actor;
  if (a.kind !== 'user') return policy;
  if (hasRole(a, 'policyholder') && a.partyId === policy.party_id) return policy;
  if (hasRole(a, 'member_delegate')) {
    const d = await ctx.db.maybe('select 1 from insure.delegations where grantor_party_id = $1 and grantee_user_id = $2 and revoked_at is null and expires_at > $3',
      [policy.party_id, a.id, ctx.now.toISOString()]);
    if (d) return policy;
  }
  if (hasRole(a, 'nominee')) {
    const n = await ctx.db.maybe("select 1 from insure.nominees where policy_id = $1 and user_id = $2", [policyId, a.id]);
    if (n) return policy;
  }
  if (hasRole(a, 'contact_centre', 'claims_processor')) return policy;
  if (hasRole(a, 'agent') && policy.agent_user_id === a.id) return policy;
  if (hasRole(a, 'hospital_desk', 'tpa', 'garage')) return policy;
  throw new ForbiddenError({ en: 'You cannot file a claim on this policy', hi: 'आप इस पॉलिसी पर क्लेम दर्ज नहीं कर सकते।' });
}

export async function createDraft(ctx: Ctx, input: {
  policyId: string; claimType: ClaimType; memberId?: string | null; cause?: string | null; emergency?: boolean;
  channel?: string; assistedConsentOtpId?: string | null; hospitalId?: string | null; garageId?: string | null;
}): Promise<{ claimId: string }> {
  const policy = await assertCanFileOn(ctx, input.policyId);
  const isAssisted = ctx.actor.kind === 'user' && hasRole(ctx.actor, 'contact_centre', 'agent', 'claims_processor');
  if (isAssisted && !input.assistedConsentOtpId) {
    throw new DomainError('consent', 'Assisted filing needs the customer\'s one-time-code consent first.');
  }
  if (input.assistedConsentOtpId) {
    const otp = await ctx.db.maybe<{ consumed_at: string | null; purpose: string }>('select consumed_at, purpose from insure.otp_challenges where id = $1', [input.assistedConsentOtpId]);
    if (!otp || otp.purpose !== 'assisted_consent' || !otp.consumed_at) throw new DomainError('consent', 'Customer consent code not verified');
  }
  const cat = await ctx.db.maybe<{ id: string }>(
    `select id from insure.catastrophe_events where active and (ends_at is null or ends_at > $1)
       and (select region from insure.parties where id = $2) = any(regions) limit 1`, [ctx.now.toISOString(), policy.party_id]);
  const row = await ctx.db.one<{ id: string }>(
    `insert into insure.claims(policy_id, member_id, line, claim_type, status, cause, emergency, channel, filed_by, assisted_consent_otp,
        hospital_id, garage_id, catastrophe_event_id, created_by, created_at, updated_at, draft_data)
     values ($1,$2,$3,$4,'draft',$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$14,'{}') returning id`,
    [input.policyId, input.memberId ?? null, policy.line, input.claimType, input.cause ?? null, input.emergency ?? false,
      input.channel ?? 'app', ctx.actor.kind === 'user' ? ctx.actor.id : null, input.assistedConsentOtpId ?? null,
      input.hospitalId ?? null, input.garageId ?? null, cat?.id ?? null, ctx.actor.id, ctx.now.toISOString()],
  );
  audit(ctx, 'claim.draft.created', 'claim', row.id, { policyId: input.policyId, type: input.claimType, channel: input.channel ?? 'app' });
  return { claimId: row.id };
}

export type DraftFields = {
  incidentAt?: string; place?: string; lat?: number | null; lng?: number | null; description?: string; cause?: string;
  claimedPaise?: number | null; memberId?: string | null; hospitalId?: string | null; garageId?: string | null;
  lateReason?: string | null; injury?: boolean; thirdPartyInvolved?: boolean; peopleInvolved?: string;
  panels?: Array<{ panel: string; severity: 'minor' | 'moderate' | 'severe' }>; vehicleRegNo?: string; dlNo?: string;
  diagnosis?: string; admissionDate?: string; dischargeDate?: string; step?: string; linkedClaimId?: string | null;
  // Fill from photos (photo-fill.ts): where the damaged parts came from, and which values were read from photos.
  panelsSource?: 'customer' | 'photo_suggestion'; photoFill?: Record<string, unknown>;
};

export async function saveDraft(ctx: Ctx, claimId: string, fields: DraftFields, expectedVersion?: number) {
  const claim = await loadClaim(ctx, claimId, { lock: true });
  assertVersion(claim, expectedVersion);
  if (claim.status !== 'draft') throw new DomainError('state', { en: 'Only a draft can be edited this way. Use an amendment instead.', hi: 'इस तरह केवल ड्राफ़्ट बदला जा सकता है। इसके बजाय संशोधन का अनुरोध करें।' });
  assertOwnsDraft(ctx, claim);
  const merged = { ...claim.draft_data, ...fields };
  await ctx.db.query(
    `update insure.claims set draft_data = $2, incident_at = coalesce($3, incident_at), place = coalesce($4, place), lat = coalesce($5, lat), lng = coalesce($6, lng),
        description = coalesce($7, description), cause = coalesce($8, cause), claimed_paise = coalesce($9, claimed_paise),
        member_id = coalesce($10, member_id), hospital_id = coalesce($11, hospital_id), garage_id = coalesce($12, garage_id),
        late_intimation_reason = coalesce($13, late_intimation_reason), linked_claim_id = coalesce($14, linked_claim_id),
        version = version + 1, updated_at = $15
      where id = $1`,
    [claimId, JSON.stringify(merged), fields.incidentAt ?? null, fields.place ?? null, fields.lat ?? null, fields.lng ?? null,
      fields.description ?? null, fields.cause ?? null, fields.claimedPaise ?? null, fields.memberId ?? null, fields.hospitalId ?? null,
      fields.garageId ?? null, fields.lateReason ?? null, fields.linkedClaimId ?? null, ctx.now.toISOString()],
  );
}

function assertOwnsDraft(ctx: Ctx, claim: ClaimRow) {
  if (ctx.actor.kind === 'user' && claim.filed_by && claim.filed_by !== ctx.actor.id && !hasRole(ctx.actor, 'contact_centre', 'claims_processor')) {
    throw new ForbiddenError({ en: 'Only the person who started this draft can change it', hi: 'यह ड्राफ़्ट केवल वही व्यक्ति बदल सकता है जिसने इसे शुरू किया।' });
  }
}

export async function deleteDraft(ctx: Ctx, claimId: string) {
  const claim = await loadClaim(ctx, claimId, { lock: true });
  if (claim.status !== 'draft') throw new DomainError('state', 'Submitted claims are withdrawn, never deleted');
  assertOwnsDraft(ctx, claim);
  await ctx.db.query('delete from insure.claims where id = $1', [claimId]);
  audit(ctx, 'claim.draft.deleted', 'claim', claimId);
}

/** Duplicate check: same policy, same claim type, loss date within one day (§6.1). */
async function findDuplicate(ctx: Ctx, claim: ClaimRow): Promise<{ id: string; claim_no: string } | null> {
  if (!claim.incident_at) return null;
  return ctx.db.maybe<{ id: string; claim_no: string }>(
    `select id, claim_no from insure.claims where policy_id = $1 and claim_type = $2 and id <> $3 and status <> 'draft'
       and abs(extract(epoch from (incident_at - $4::timestamptz))) <= 86400 order by created_at limit 1`,
    [claim.policy_id, claim.claim_type, claim.id, claim.incident_at],
  );
}

export async function submitClaim(ctx: Ctx, claimId: string, expectedVersion?: number): Promise<{ claimNo: string; duplicateOf: string | null; checklist: ChecklistItem[] }> {
  let claim = await loadClaim(ctx, claimId, { lock: true });
  assertVersion(claim, expectedVersion);
  if (claim.status !== 'draft') throw new DomainError('state', { en: 'This claim was already submitted', hi: 'यह क्लेम पहले ही जमा हो चुका है।' });
  if (!claim.incident_at) throw new DomainError('invalid', { en: 'Tell us the date of the loss or admission.', hi: 'नुकसान या अस्पताल में भर्ती की तारीख बताएँ।' });
  if (Date.parse(claim.incident_at) > ctx.now.getTime() + 3 * 86400_000 && claim.claim_type !== 'cashless') {
    throw new DomainError('invalid', { en: 'The loss date cannot be in the future.', hi: 'नुकसान की तारीख भविष्य की नहीं हो सकती।' });
  }
  // Late intimation is accepted with a reason and flagged, never blocked (§6.1, research: not a reason to reject).
  const lateDays = Math.floor((ctx.now.getTime() - Date.parse(claim.incident_at)) / 86400_000);
  const lateLimit = claim.line === 'motor' ? 7 : 30;
  if (lateDays > lateLimit && !claim.late_intimation_reason) {
    throw new DomainError('late_reason', { en: `This loss happened ${lateDays} days ago. Tell us briefly why it is being reported now. It will not be held against the claim.`, hi: `यह नुकसान ${lateDays} दिन पहले हुआ था। संक्षेप में बताएँ कि इसकी सूचना अब क्यों दी जा रही है। इससे आपके क्लेम पर कोई असर नहीं पड़ेगा।` });
  }
  const dup = await findDuplicate(ctx, claim);
  const claimNo = await nextNumber(ctx, 'claim_no_seq', 'CLM-');
  await ctx.db.query('update insure.claims set claim_no = $2, reported_at = $3, duplicate_of = $4 where id = $1',
    [claim.id, claimNo, ctx.now.toISOString(), dup?.id ?? null]);
  claim = { ...claim, claim_no: claimNo };
  claim = await moveClaim(ctx, claim, 'registered', dup ? `Registered and linked to possible duplicate ${dup.claim_no}` : 'Claim registered', {
    registered_by: ctx.actor.id,
  });
  // Opening reserve (§6.1 step 6).
  const reserve = claim.claimed_paise ?? (claim.line === 'health' ? 6_000_000 : 4_000_000);
  await post(ctx, [{ claimId: claim.id, policyId: claim.policy_id, account: 'reserve', amountPaise: reserve, reason: 'Opening reserve at registration' }]);
  // Promise clock for the claim as a whole.
  const clock = claim.line === 'health' ? (claim.claim_type === 'cashless' ? 'cashless_settlement' : 'reimbursement_settlement') : (claim.claim_type === 'theft' ? 'theft_settlement' : 'motor_settlement');
  await startClock(ctx, claim.id, clock);
  const checklist = await checklistFor(ctx, claim);
  const contact = await ctx.db.maybe<{ display_name: string }>(
    "select u.display_name from insure.users u join insure.role_assignments r on r.user_id = u.id where r.role = 'contact_centre' and r.status = 'active' order by u.display_name limit 1");
  await notifyParty(ctx, {
    partyId: claim.party_id, template: 'claim.registered', claimId: claim.id, recordRef: claimNo,
    vars: { claim_no: claimNo, contact: contact?.display_name ?? 'our claims desk', checklist_count: checklist.filter((c) => c.mandatory && c.source === 'customer').length },
  });
  if (dup) {
    await createTask(ctx, { type: 'duplicate_review', title: `Possible duplicate of ${dup.claim_no}`, recordType: 'claim', recordId: claim.id, recordRef: claimNo, queueRole: 'claims_processor', dueAt: new Date(ctx.now.getTime() + 86400_000), priority: 2 });
  }
  if (claim.late_intimation_reason) audit(ctx, 'claim.late_intimation', 'claim', claimNo, { days: lateDays }, claim.late_intimation_reason);
  emit(ctx, 'claim.registered', { claimId: claim.id, recordRef: claimNo, policyId: claim.policy_id, partyId: claim.party_id, partnerIds: [claim.hospital_id, claim.garage_id] },
    { channel: claim.channel, emergency: claim.emergency, reserve: formatINR(reserve) });
  await addSignal(ctx, { partyId: claim.party_id, policyId: claim.policy_id, code: 'claim_open_near_renewal', sourceRef: claimNo, detail: `Claim ${claimNo} registered` });
  // Motor own damage with damage panels: the advisory estimate (and any cash offer) is ready from the start (§6.8).
  const panels = (claim.draft_data as DraftFields).panels;
  if (claim.line === 'motor' && claim.claim_type === 'own_damage' && panels?.length) await runGuidedEstimate(ctx, claim.id);
  return { claimNo, duplicateOf: dup?.claim_no ?? null, checklist };
}

/** Customer amendment: free edit until processing starts, afterwards a versioned amendment with a reason (§6.1). */
export async function amendClaim(ctx: Ctx, claimId: string, input: { description?: string; place?: string; reason: string }) {
  const claim = await loadClaim(ctx, claimId, { lock: true });
  if (['closed', 'withdrawn', 'paid', 'rejected'].includes(claim.status)) throw new DomainError('state', { en: 'This claim can no longer be amended', hi: 'इस क्लेम में अब संशोधन नहीं हो सकता।' });
  if (!input.reason || input.reason.trim().length < 5) throw new DomainError('invalid', { en: 'Give a short reason for the amendment', hi: 'संशोधन का छोटा सा कारण बताएँ।' });
  await ctx.db.query('update insure.claims set description = coalesce($2, description), place = coalesce($3, place), version = version + 1, updated_at = $4 where id = $1',
    [claimId, input.description ?? null, input.place ?? null, ctx.now.toISOString()]);
  audit(ctx, 'claim.amended', 'claim', claim.claim_no, { before: { description: claim.description, place: claim.place }, after: input }, input.reason);
  emit(ctx, 'claim.amended', { claimId, recordRef: claim.claim_no, partyId: claim.party_id }, { reason: input.reason });
}

export async function withdrawClaim(ctx: Ctx, claimId: string, reason: string) {
  const claim = await loadClaim(ctx, claimId, { lock: true });
  // A customer can withdraw only their own claim; staff (contact centre) are held to the transition table's roles.
  if (ctx.actor.kind === 'user' && ctx.actor.userKind === 'customer' && ctx.actor.partyId !== claim.party_id) throw new ForbiddenError();
  await moveClaim(ctx, claim, 'withdrawn', reason || 'Withdrawn by customer');
  const balance = await ctx.db.one<{ reserve: number }>("select coalesce(sum(amount_paise),0)::bigint as reserve from insure.ledger_entries where claim_id = $1 and account = 'reserve'", [claimId]);
  await post(ctx, [{ claimId, policyId: claim.policy_id, account: 'reserve', amountPaise: -balance.reserve, reason: 'Reserve released on withdrawal' }]);
  await notifyParty(ctx, { partyId: claim.party_id, template: 'claim.withdrawn', claimId, recordRef: claim.claim_no, vars: { claim_no: claim.claim_no } });
}

/** Third-party notification without login (§6.1): someone hit by an insured vehicle reports the event. */
export async function reportThirdParty(ctx: Ctx, input: { name: string; mobile: string; vehicleNo: string; incidentAt: string; place: string; description: string; injury: boolean }) {
  if (input.name.trim().length < 2 || !/^\d{10}$/.test(input.mobile) || input.description.trim().length < 10) throw new DomainError('invalid', { en: 'Fill in your name, a 10-digit mobile and what happened', hi: 'अपना नाम, 10 अंकों का मोबाइल नंबर और घटना का विवरण भरें।' });
  const reportNo = `TP-${Math.floor(10000 + Math.random() * 89999)}`;
  await ctx.db.query(
    `insert into insure.third_party_reports(report_no, reporter_name, reporter_mobile_masked, vehicle_no, incident_at, place, description, injury, received_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [reportNo, input.name.trim(), `••••••${input.mobile.slice(-4)}`, input.vehicleNo.toUpperCase().replace(/\s+/g, ''), input.incidentAt, input.place, input.description, input.injury, ctx.now.toISOString()],
  );
  await createTask(ctx, { type: 'third_party_report', title: `Third-party report ${reportNo} for ${input.vehicleNo.toUpperCase()}`, recordType: 'third_party_report', recordRef: reportNo, queueRole: 'contact_centre', dueAt: new Date(ctx.now.getTime() + 86400_000), priority: input.injury ? 1 : 3 });
  emit(ctx, 'third_party.reported', { recordRef: reportNo }, { vehicle: input.vehicleNo, injury: input.injury });
  return { reportNo };
}
