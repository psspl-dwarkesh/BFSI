// Customer self-service (C15 profile & consent, C16 disclosure health-check, delegated access, devices).
// A contact change needs a fresh OTP to the new number and starts a cooling-off on payouts (§6.10, §12.2).
// Consent withdrawal is as easy as granting it (DPDP); every change is an append-only consent row.

import type { Ctx } from '../db.ts';
import { DomainError, ForbiddenError, audit, emit } from '../db.ts';
import { hasRole } from '../core/types.ts';
import { requireRole } from '../policy.ts';
import { liveConfig, type ClaimThresholds } from '../config.ts';
import { notifyParty } from './notify.ts';
import { createTask, completeTasks } from './tasks.ts';
import { assertOtpConsumed } from './otp.ts';
import { nextNumber } from './claims/common.ts';

export const CONSENT_PURPOSES = ['claims_service', 'renewal_reminders', 'marketing', 'health_records_pull', 'data_sharing_partners', 'whatsapp', 'voice_calls', 'auto_debit'] as const;
export type ConsentPurpose = (typeof CONSENT_PURPOSES)[number];

function ownParty(ctx: Ctx, partyId: string) {
  const a = ctx.actor;
  if (a.kind !== 'user') return;
  if (a.partyId === partyId) return;
  if (hasRole(a, 'contact_centre')) return;
  throw new ForbiddenError({ en: 'You can only change your own details', hi: 'आप केवल अपनी जानकारी बदल सकते हैं।' });
}

export async function setConsent(ctx: Ctx, partyId: string, purpose: ConsentPurpose, grant: boolean, source = 'profile') {
  ownParty(ctx, partyId);
  if (!CONSENT_PURPOSES.includes(purpose)) throw new DomainError('invalid', { en: 'Unknown purpose', hi: 'यह सहमति का प्रकार मान्य नहीं है।' });
  await ctx.db.query('insert into insure.consents(party_id, purpose, action, source, actor, at, artefact) values ($1,$2,$3,$4,$5,$6,$7)',
    [partyId, purpose, grant ? 'grant' : 'withdraw', source, ctx.actor.id, ctx.now.toISOString(), JSON.stringify({ notice: 'v2026.11', channel: source })]);
  if (purpose === 'marketing') await ctx.db.query('update insure.parties set marketing_opt_out = $2 where id = $1', [partyId, !grant]);
  emit(ctx, 'consent.changed', { partyId }, { purpose, grant });
  audit(ctx, grant ? 'consent.granted' : 'consent.withdrawn', 'party', partyId, { purpose, source });
}

export async function updatePreferences(ctx: Ctx, partyId: string, input: { language?: 'en' | 'hi'; preferredChannel?: 'whatsapp' | 'sms' | 'email' | 'app' | 'voice'; quietFrom?: string; quietTo?: string }) {
  ownParty(ctx, partyId);
  const quiet = input.quietFrom && input.quietTo ? JSON.stringify({ from: input.quietFrom, to: input.quietTo }) : null;
  await ctx.db.query(`update insure.parties set language = coalesce($2, language), preferred_channel = coalesce($3, preferred_channel), quiet_hours = coalesce($4::jsonb, quiet_hours),
      updated_at = $5, updated_by = $6, version = version + 1 where id = $1`, [partyId, input.language ?? null, input.preferredChannel ?? null, quiet, ctx.now.toISOString(), ctx.actor.id]);
  if (input.language) await ctx.db.query('update insure.users set language = $2 where party_id = $1', [partyId, input.language]);
  audit(ctx, 'party.preferences', 'party', partyId, input);
}

/** Changing mobile or email: OTP to the new number first, then a cooling-off on payouts and an alert to the old contact. */
export async function changeContact(ctx: Ctx, partyId: string, input: { mobile?: string; email?: string; otpChallengeId: string }) {
  ownParty(ctx, partyId);
  await assertOtpConsumed(ctx, input.otpChallengeId, 'contact_change');
  const before = await ctx.db.one<{ mobile: string | null; email: string | null }>('select mobile, email from insure.parties where id = $1', [partyId]);
  if (input.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.email)) throw new DomainError('invalid', 'That email address looks wrong');
  await ctx.db.query('update insure.parties set mobile = coalesce($2, mobile), email = coalesce($3, email), contact_changed_at = $4, updated_at = $4, updated_by = $5, version = version + 1 where id = $1',
    [partyId, input.mobile?.replace(/\D/g, '').slice(-10) ?? null, input.email ?? null, ctx.now.toISOString(), ctx.actor.id]);
  const t = await liveConfig<ClaimThresholds>('threshold', 'claims', ctx.db);
  const until = new Date(ctx.now.getTime() + (t.body.coolingOffDays ?? 2) * 86400_000).toISOString();
  await ctx.db.query("update insure.payee_accounts set cooling_off_until = greatest(coalesce(cooling_off_until, $2::timestamptz), $2::timestamptz) where owner_party_id = $1 and status = 'active'", [partyId, until]);
  await notifyParty(ctx, { partyId, template: 'account.contact_changed', vars: { what: input.mobile ? 'mobile number' : 'email address' }, channel: 'sms' });
  audit(ctx, 'party.contact_changed', 'party', partyId, { before: { mobileTail: before.mobile?.slice(-4), email: before.email ? `${before.email[0]}•••` : null }, coolingOffUntil: until });
  emit(ctx, 'party.contact_changed', { partyId }, {});
}

/** Delegated access (family member tracks claims / uploads / renews) with OTP consent and an end date. */
export async function grantDelegation(ctx: Ctx, partyId: string, input: { granteeUserId: string; scope: Array<'track_claims' | 'upload_documents' | 'renew'>; days: number; otpChallengeId: string }) {
  ownParty(ctx, partyId);
  await assertOtpConsumed(ctx, input.otpChallengeId, 'delegation');
  if (input.days < 1 || input.days > 365) throw new DomainError('invalid', 'Choose up to 365 days');
  const grantee = await ctx.db.maybe<{ id: string }>('select id from insure.users where id = $1 and active', [input.granteeUserId]);
  if (!grantee) throw new DomainError('invalid', 'That person does not have a login yet');
  await ctx.db.query('insert into insure.delegations(grantor_party_id, grantee_user_id, scope, granted_at, expires_at) values ($1,$2,$3,$4,$5)',
    [partyId, input.granteeUserId, input.scope, ctx.now.toISOString(), new Date(ctx.now.getTime() + input.days * 86400_000).toISOString()]);
  await ctx.db.query("insert into insure.role_assignments(user_id, role, status, granted_by, granted_at) values ($1,'member_delegate','active',$2,$3) on conflict (user_id, role) do update set status = 'active'",
    [input.granteeUserId, ctx.actor.id, ctx.now.toISOString()]);
  audit(ctx, 'delegation.granted', 'party', partyId, { grantee: input.granteeUserId, scope: input.scope, days: input.days });
}

export async function revokeDelegation(ctx: Ctx, partyId: string, delegationId: string) {
  ownParty(ctx, partyId);
  await ctx.db.query('update insure.delegations set revoked_at = $3 where id = $1 and grantor_party_id = $2 and revoked_at is null', [delegationId, partyId, ctx.now.toISOString()]);
  audit(ctx, 'delegation.revoked', 'party', partyId, { delegationId });
}

export async function signOutDevice(ctx: Ctx, loginEventId: string) {
  if (ctx.actor.kind !== 'user') throw new ForbiddenError();
  await ctx.db.query('update insure.login_events set signed_out_at = $3 where id = $1 and user_id = $2 and signed_out_at is null', [loginEventId, ctx.actor.id, ctx.now.toISOString()]);
  audit(ctx, 'session.revoked', 'user', ctx.actor.id, { loginEventId });
}

/** Nominee change is an endorsement: a service request completed by operations. */
export async function requestNomineeChange(ctx: Ctx, policyId: string, input: { name: string; relation: string; sharePercent: number }) {
  const p = await ctx.db.one<{ party_id: string; policy_no: string }>('select party_id, policy_no from insure.policies where id = $1', [policyId]);
  ownParty(ctx, p.party_id);
  if (input.name.trim().length < 2 || !input.relation.trim() || input.sharePercent < 1 || input.sharePercent > 100) throw new DomainError('invalid', 'Enter the nominee name, relation and share');
  return raiseServiceRequest(ctx, { partyId: p.party_id, policyId, kind: 'nominee_change', details: input, dueDays: 7 });
}

/** C15: the customer asks to change a policy (fix a detail, add a member or vehicle, cancel or reinstate). The
 * policy is resolved within the customer's own party, so one customer can never raise a change on another's policy.
 * Staff pick it up on the service-request queue. */
export async function raisePolicyChange(ctx: Ctx, input: { policyNo: string; kind: 'correction' | 'endorsement' | 'cancellation' | 'reinstatement'; summary: string }) {
  const a = ctx.actor;
  if (a.kind !== 'user' || !a.partyId) throw new ForbiddenError({ en: 'Sign in to raise a request', hi: 'अनुरोध दर्ज करने के लिए साइन इन करें।' });
  if (input.summary.trim().length < 10) throw new DomainError('invalid', { en: 'Tell us what you want to change, in a sentence.', hi: 'बताइए आप क्या बदलना चाहते हैं, एक वाक्य में।' });
  const policy = await ctx.db.maybe<{ id: string; party_id: string }>('select id, party_id from insure.policies where policy_no = $1', [input.policyNo]);
  if (!policy || policy.party_id !== a.partyId) throw new ForbiddenError({ en: 'That policy is not on your account', hi: 'यह पॉलिसी आपके खाते में नहीं है।' });
  return raiseServiceRequest(ctx, { partyId: a.partyId, policyId: policy.id, kind: input.kind, details: { summary: input.summary.trim() }, dueDays: 7 });
}

export async function raiseServiceRequest(ctx: Ctx, input: { partyId: string; policyId?: string | null; kind: 'port_out' | 'port_in' | 'cancellation' | 'correction' | 'contact_change' | 'endorsement' | 'nominee_change' | 'reinstatement'; details: Record<string, unknown>; dueDays: number }) {
  ownParty(ctx, input.partyId);
  const requestNo = await nextNumber(ctx, 'service_request_no_seq', 'SR-');
  const due = new Date(ctx.now.getTime() + input.dueDays * 86400_000);
  const row = await ctx.db.one<{ id: string }>(
    'insert into insure.service_requests(request_no, party_id, policy_id, kind, details, raised_at, due_at, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id',
    [requestNo, input.partyId, input.policyId ?? null, input.kind, JSON.stringify(input.details), ctx.now.toISOString(), due.toISOString(), ctx.actor.id]);
  await createTask(ctx, { type: 'service_request', title: `${input.kind.replace(/_/g, ' ')} ${requestNo}`, recordType: 'service_request', recordId: row.id, recordRef: requestNo, queueRole: input.kind === 'cancellation' || input.kind === 'port_out' ? 'renewal_ops' : 'contact_centre', dueAt: due, priority: 3 });
  await notifyParty(ctx, { partyId: input.partyId, template: 'service.request_received', recordRef: requestNo, vars: { request_no: requestNo, kind: input.kind.replace(/_/g, ' '), due: due.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium' }) } });
  emit(ctx, 'service_request.raised', { partyId: input.partyId, policyId: input.policyId, recordRef: requestNo }, { kind: input.kind });
  audit(ctx, 'service_request.raised', 'service_request', requestNo, { kind: input.kind });
  return { requestNo, id: row.id };
}

/**
 * Kinds the portal itself can carry out when staff mark the request done. Every other kind (corrections, add-ons,
 * cancellations, reinstatement, porting, contact changes) is closed with a note instead, so the customer is never
 * told a change was made that the portal did not make.
 */
export const APPLICABLE_SERVICE_REQUESTS: readonly string[] = ['nominee_change'];

export function canApplyServiceRequest(kind: string, hasPolicy: boolean): boolean {
  return hasPolicy && APPLICABLE_SERVICE_REQUESTS.includes(kind);
}

export async function completeServiceRequest(ctx: Ctx, id: string, outcome: 'completed' | 'rejected', note: string) {
  requireRole(ctx.actor, 'contact_centre', 'renewal_ops', 'underwriter');
  const sr = await ctx.db.one<{ request_no: string; party_id: string; policy_id: string | null; kind: string; details: Record<string, unknown>; status: string }>(
    'select request_no, party_id, policy_id, kind, details, status from insure.service_requests where id = $1 for update', [id]);
  if (!['open', 'in_progress'].includes(sr.status)) throw new DomainError('state', 'Already closed');
  if (outcome === 'completed' && !canApplyServiceRequest(sr.kind, Boolean(sr.policy_id))) {
    throw new DomainError('not_applicable', 'The portal cannot make this change, so it cannot be marked done. Close it with a note that tells the customer what happens next.');
  }
  if (outcome === 'completed' && sr.kind === 'nominee_change' && sr.policy_id) {
    const d = sr.details as { name: string; relation: string; sharePercent: number };
    await ctx.db.query('insert into insure.nominees(policy_id, name, relation, share_percent) values ($1,$2,$3,$4)', [sr.policy_id, d.name, d.relation, d.sharePercent]);
  }
  await ctx.db.query('update insure.service_requests set status = $2, completed_at = $3 where id = $1', [id, outcome, ctx.now.toISOString()]);
  await completeTasks(ctx, id, ['service_request']);
  await notifyParty(ctx, { partyId: sr.party_id, template: 'service.request_done', recordRef: sr.request_no, vars: { request_no: sr.request_no, outcome: outcome === 'completed' ? 'completed' : 'could not be completed', note } });
  audit(ctx, `service_request.${outcome}`, 'service_request', sr.request_no, {}, note);
}

/** C16: declare a condition mid-term. Reviewed by an underwriter; the customer sees waiting-period effects. Never used for claims or retention scoring. */
export async function declareCondition(ctx: Ctx, memberId: string, input: { condition: string; diagnosedOn?: string | null }) {
  const m = await ctx.db.one<{ party_id: string; name: string }>('select p.party_id, m.name from insure.insured_members m join insure.policies p on p.id = m.policy_id where m.id = $1', [memberId]);
  ownParty(ctx, m.party_id);
  if (input.condition.trim().length < 3) throw new DomainError('invalid', { en: 'Name the condition', hi: 'स्वास्थ्य स्थिति का नाम लिखें।' });
  const row = await ctx.db.one<{ id: string }>('insert into insure.disclosures(member_id, condition, diagnosed_on, declared_at, declared_by) values ($1,$2,$3,$4,$5) returning id',
    [memberId, input.condition.trim(), input.diagnosedOn ?? null, ctx.now.toISOString(), ctx.actor.id]);
  await createTask(ctx, { type: 'disclosure_review', title: `Review disclosure for ${m.name}`, recordType: 'disclosure', recordId: row.id, queueRole: 'underwriter', dueAt: new Date(ctx.now.getTime() + 5 * 86400_000), priority: 3 });
  audit(ctx, 'disclosure.declared', 'member', memberId, { disclosureId: row.id });
  return { id: row.id };
}

export async function reviewDisclosure(ctx: Ctx, disclosureId: string, input: { decision: 'accepted' | 'accepted_with_waiting' | 'referred'; waitingUntil?: string | null; note: string }) {
  requireRole(ctx.actor, 'underwriter', 'medical_officer');
  await ctx.db.query('update insure.disclosures set status = $2, waiting_until = $3, note = $4 where id = $1', [disclosureId, input.decision, input.waitingUntil ?? null, input.note]);
  await completeTasks(ctx, disclosureId, ['disclosure_review']);
  audit(ctx, 'disclosure.reviewed', 'disclosure', disclosureId, { decision: input.decision }, input.note);
}
