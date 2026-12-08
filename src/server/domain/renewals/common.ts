// Shared renewal helpers: loading a renewal with its policy, party and product; status moves through the DB-enforced
// transition table (§9.4); access checks; journey state; underwriting referrals; service requests; writing the
// renewal outcome back against the retention class (§8.3 step 5); config readers with documented defaults.

import { randomUUID } from 'node:crypto';
import type { Ctx } from '../../db.ts';
import { DomainError, ForbiddenError, NotFoundError, asActor, audit, emit } from '../../db.ts';
import type { Line, RenewalStatus, Role } from '../../core/types.ts';
import { hasRole, systemActor } from '../../core/types.ts';
import { maybeLiveConfig, type OfferCatalogue, type RenewalThresholds } from '../../config.ts';
import { requireRole } from '../../policy.ts';
import type { Bilingual, QuoteLine, QuoteOutput } from '../../engines/types.ts';
import type { FollowUpTrigger } from '../../engines/cadence.ts';
import { createTask } from '../tasks.ts';
import { notifyParty, notifyUser } from '../notify.ts';
import { nextNumber } from '../claims/common.ts';
import { DEFAULT_OFFERS, DEFAULT_RENEWAL_THRESHOLDS, TPL } from './templates.ts';
import { REFERRAL_SLA_HOURS, RENEWAL_RULES_ID, firstName, fmtDateTime, monthStartIst, weekStartIst, type Channel, type ResolvedOptions } from './rules.ts';

export const RENEWAL_RULES = systemActor(RENEWAL_RULES_ID, 'Renewal rules');

export const LIVE_STATUSES: RenewalStatus[] = ['upcoming', 'notified', 'quote_viewed', 'in_progress', 'referred', 'payment_pending', 'payment_failed', 'grace', 'reinstatement_in_progress'];
export const PRE_JOURNEY: RenewalStatus[] = ['upcoming', 'notified', 'quote_viewed'];
export const QUOTABLE: RenewalStatus[] = ['upcoming', 'notified', 'quote_viewed', 'in_progress', 'referred', 'payment_failed', 'grace', 'reinstatement_in_progress'];
export const TERMINAL: RenewalStatus[] = ['issued', 'declined', 'lost', 'ported_out', 'cancelled'];

/** ISO-8601 UTC text for a timestamptz column, so JavaScript parses it without guessing the server's time zone. */
export function iso(column: string): string {
  return `to_char(${column} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;
}

// ---------------------------------------------------------------- types

export type Band = 'likely' | 'uncertain' | 'at_risk' | 'very_high_risk';
export type NewMember = { name: string; relation: string; dob: string; gender?: string | null };
export type FollowUpEntry = { trigger: FollowUpTrigger; dueAt: string; createdAt: string; done?: boolean; outcome?: string };

export type JourneyState = {
  startedAt?: string;
  startedBy?: string;
  preparedBy?: string | null;
  awaitingCustomerApproval?: boolean;
  lastActivityAt?: string;
  firstViewedAt?: string;
  steps?: Record<string, { confirmed: boolean; prepared?: boolean; at: string; by: string }>;
  members?: { added: NewMember[]; removedIds: string[] };
  nomineeChange?: { name: string; relation: string; sharePercent: number } | null;
  addressChange?: { address: string; city: string; state?: string | null } | null;
  vehicle?: { modifications?: string | null; financier?: string | null } | null;
  disclosures?: { required: boolean; confirmed: boolean; declaredCount: number; at: string };
  reminders?: { sent: number[]; log: Array<{ offset: number; template: string; status: string; channel: string; at: string }> };
  statutorySentAt?: string;
  followUps?: FollowUpEntry[];
  nextReminderVariant?: 'premium_explainer' | null;
  channelOverride?: Channel | null;
  link?: { tokenHash: string; expiresAt: string; sentBy: string; channel: string };
  mandateOptIn?: boolean;
  payment?: { receiptNo: string; at: string; method: string };
  coverFrom?: string;
  issuanceDelayNotified?: boolean;
  grace?: { startedAt: string; endsOn: string; graceDays: number };
  lapse?: { lapsedOn: string; lastDate: string };
  reinstatement?: { startedAt: string; requiresInspection: boolean; inspection?: { ref: string; clear: boolean; at: string } | null; approved: boolean; approvedBy?: string | null };
  portOut?: { requestId: string; requestNo: string; newInsurer: string; requestedAt: string; dataDueAt: string };
  crossSellSentAt?: string;
  abandonedNotified?: string[];
  cancelReason?: string;
};

export type RenewalRow = {
  id: string; renewal_no: string; policy_id: string; due_date: string; status: RenewalStatus; status_reason: string | null;
  status_changed_at: string | null; propensity: number | null; band: Band | null; top_reasons: Bilingual[]; scored_at: string | null;
  model_ref: string | null; value_tier: 'high' | 'low' | null; segment: string | null; overlays: string[];
  risk_class: 'red' | 'amber' | 'green' | null; risk_reasons: { playbook?: string; reasons?: string[]; actions?: string[] } | unknown[];
  control_group: boolean; nba_action: string | null; nba_reason: string | null; owner_id: string | null; journey_step: string | null;
  journey_state: JourneyState; reminders_suppressed: boolean; suppress_reason: string | null; last_contact_outcome: string | null;
  last_contact_at: string | null; lost_reason: string | null; new_policy_id: string | null; version: number; created_at: string;
  // policy
  policy_no: string; party_id: string; product_code: string; line: Line; plan_name: string; period_start: string; period_end: string;
  first_inception: string; sum_insured_paise: number; cumulative_bonus_paise: number; ncb_percent: number; premium_paise: number;
  premium_mode: string; policy_status: string; is_group: boolean; group_name: string | null; agent_user_id: string | null;
  add_ons: string[]; deductible_paise: number; copay_percent: number; risk: Record<string, unknown>; wording_version: string;
  financier: string | null; e_card_no: string | null;
  // party and product
  party_name: string; party_type: 'person' | 'org'; party_mobile: string | null; party_email: string | null; party_dob: string | null;
  party_address: string | null; party_city: string | null; region: string | null; party_language: 'en' | 'hi'; kyc_status: string;
  product_rules: Record<string, unknown>; product_wording_version: string;
};

export const RENEWAL_SELECT = `
  select r.id, r.renewal_no, r.policy_id, r.due_date::text as due_date, r.status, r.status_reason, ${iso('r.status_changed_at')} as status_changed_at,
         r.propensity, r.band, r.top_reasons, ${iso('r.scored_at')} as scored_at, r.model_ref, r.value_tier, r.segment, r.overlays, r.risk_class,
         r.risk_reasons, r.control_group, r.nba_action, r.nba_reason, r.owner_id, r.journey_step, r.journey_state, r.reminders_suppressed,
         r.suppress_reason, r.last_contact_outcome, ${iso('r.last_contact_at')} as last_contact_at, r.lost_reason, r.new_policy_id, r.version,
         ${iso('r.created_at')} as created_at,
         p.policy_no, p.party_id, p.product_code, p.line, p.plan_name, p.period_start::text as period_start, p.period_end::text as period_end,
         p.first_inception::text as first_inception, p.sum_insured_paise, p.cumulative_bonus_paise, p.ncb_percent, p.premium_paise, p.premium_mode,
         p.status as policy_status, p.is_group, p.group_name, p.agent_user_id, p.add_ons, p.deductible_paise, p.copay_percent, p.risk,
         p.wording_version, p.financier, p.e_card_no,
         py.name as party_name, py.type as party_type, py.mobile as party_mobile, py.email as party_email, py.dob::text as party_dob,
         py.address as party_address, py.city as party_city, py.region, py.language as party_language, py.kyc_status,
         pr.rules as product_rules, pr.wording_version as product_wording_version
    from insure.renewals r
    join insure.policies p on p.id = r.policy_id
    join insure.parties py on py.id = p.party_id
    join insure.products pr on pr.code = p.product_code`;

export async function loadRenewal(ctx: Ctx, renewalId: string, opts: { lock?: boolean } = {}): Promise<RenewalRow> {
  const row = await ctx.db.maybe<RenewalRow>(`${RENEWAL_SELECT} where r.id = $1 ${opts.lock ? 'for update of r' : ''}`, [renewalId]);
  if (!row) throw new NotFoundError({ en: 'Renewal not found', hi: 'रिन्यूअल नहीं मिला।' });
  return row;
}

export async function loadRenewalByNo(ctx: Ctx, renewalNo: string, opts: { lock?: boolean } = {}): Promise<RenewalRow> {
  const row = await ctx.db.maybe<RenewalRow>(`${RENEWAL_SELECT} where r.renewal_no = $1 ${opts.lock ? 'for update of r' : ''}`, [renewalNo]);
  if (!row) throw new NotFoundError({ en: 'Renewal not found', hi: 'रिन्यूअल नहीं मिला।' });
  return row;
}

export function refs(r: RenewalRow) {
  return { renewalId: r.id, policyId: r.policy_id, partyId: r.party_id, recordRef: r.renewal_no };
}

/** The path of the customer's renewal journey (C10). The page asks for a one-time code before showing personal data. */
export function renewalLink(r: { renewal_no: string }): string {
  return `/c/renew/${r.renewal_no}`;
}

export function customerName(r: RenewalRow): string {
  return r.party_type === 'org' ? (r.group_name ?? r.party_name) : firstName(r.party_name);
}

// ---------------------------------------------------------------- status moves (§9.4: DB trigger validates)

const EVENT_FOR_STATUS: Partial<Record<RenewalStatus, string>> = { quote_viewed: 'quote.viewed' };

/** The only way application code changes a renewal status. The DB trigger checks the transition and the actor's roles. */
export async function moveRenewal(ctx: Ctx, r: RenewalRow, to: RenewalStatus, reason: string, extra: Record<string, unknown> = {}): Promise<RenewalRow> {
  if (r.status === to) return r;
  const sets = ['status = $2', 'status_reason = $3'];
  const params: unknown[] = [r.id, to, reason];
  for (const [k, v] of Object.entries(extra)) {
    if (!/^[a-z_]+$/.test(k)) throw new DomainError('invalid', 'Bad column');
    params.push(v);
    sets.push(`${k} = $${params.length}`);
  }
  const updated = await ctx.db.one<{ version: number; status: RenewalStatus }>(
    `update insure.renewals set ${sets.join(', ')} where id = $1 returning version, status`, params);
  emit(ctx, `renewal.${EVENT_FOR_STATUS[to] ?? to}`, refs(r), { from: r.status, to, reason });
  audit(ctx, 'renewal.status', 'renewal', r.renewal_no, { from: r.status, to, ...extra }, reason);
  const next: RenewalRow = { ...r, ...(extra as unknown as Partial<RenewalRow>), status: updated.status, version: updated.version, status_reason: reason };
  await writeBackOutcome(ctx, next, to, reason);
  return next;
}

/** Status change by the renewal rules (automation), whoever triggered it. */
export async function moveAsRules(ctx: Ctx, r: RenewalRow, to: RenewalStatus, reason: string, extra: Record<string, unknown> = {}): Promise<RenewalRow> {
  return asActor(ctx, RENEWAL_RULES, (inner) => moveRenewal(inner, r, to, reason, extra));
}

/** People move as themselves (the trigger checks their roles); system jobs move as the renewal rules. */
export async function moveAuto(ctx: Ctx, r: RenewalRow, to: RenewalStatus, reason: string, extra: Record<string, unknown> = {}): Promise<RenewalRow> {
  return ctx.actor.kind === 'system' ? moveAsRules(ctx, r, to, reason, extra) : moveRenewal(ctx, r, to, reason, extra);
}

const OUTCOME_FOR: Partial<Record<RenewalStatus, { outcome: 'renewed' | 'lapsed' | 'ported_out'; close: boolean }>> = {
  issued: { outcome: 'renewed', close: true },
  ported_out: { outcome: 'ported_out', close: true },
  lost: { outcome: 'lapsed', close: true },
  cancelled: { outcome: 'lapsed', close: true },
  lapsed: { outcome: 'lapsed', close: false }, // reinstatement and win-back can still change it
};

/** §8.3 step 5: the outcome is written back against the signal class so claims teams see which failures cost customers. */
async function writeBackOutcome(ctx: Ctx, r: RenewalRow, to: RenewalStatus, reason: string) {
  const o = OUTCOME_FOR[to];
  if (!o) return;
  const cases = await ctx.db.query<{ id: string; class: string; playbook: string }>(
    `update insure.retention_cases set outcome = $2, outcome_reason = $3,
            status = case when $4::boolean then 'closed' else status end,
            closed_at = case when $4::boolean then $5::timestamptz else closed_at end
      where renewal_id = $1 and status <> 'closed' returning id, class, playbook`,
    [r.id, o.outcome, reason, o.close, ctx.now.toISOString()]);
  if (!cases.length) return;
  const signals = await activeSignalCodes(ctx, r.party_id);
  for (const c of cases) {
    emit(ctx, 'retention.outcome', refs(r), { caseId: c.id, class: c.class, playbook: c.playbook, outcome: o.outcome, closed: o.close, signals, controlGroup: r.control_group });
    audit(ctx, 'retention.outcome', 'retention_case', r.renewal_no, { caseId: c.id, class: c.class, playbook: c.playbook, outcome: o.outcome, signals }, reason);
  }
  if (o.close) {
    await ctx.db.query(`update insure.tasks set status = 'cancelled', completed_at = $2 where record_id = any($1::uuid[]) and status in ('open','in_progress')`,
      [cases.map((c) => c.id), ctx.now.toISOString()]);
  }
}

export async function activeSignalCodes(ctx: Ctx, partyId: string): Promise<string[]> {
  const rows = await ctx.db.query<{ code: string }>('select distinct code from insure.c2r_signals where party_id = $1 and active order by code', [partyId]);
  return rows.map((s) => s.code);
}

// ---------------------------------------------------------------- access (§5.3 role plus record attributes)

export type AccessKind = 'system' | 'customer' | 'delegate' | 'hr' | 'agent' | 'staff';
export type AccessNeed = 'view' | 'renew' | 'pay';

const STAFF_VIEW: Role[] = ['renewal_ops', 'retention_specialist', 'underwriter', 'finance_officer', 'contact_centre', 'compliance_auditor'];
const STAFF_RENEW: Role[] = ['renewal_ops', 'retention_specialist', 'contact_centre'];

export function isCustomerSide(kind: AccessKind): boolean {
  return kind === 'customer' || kind === 'delegate' || kind === 'hr';
}

/**
 * Customers act on their own policy (or as a delegate holding the "renew" scope; corporate HR on its group policy);
 * agents on their own book and never to pay (§7.8); staff within their lines and regions and outside their conflict list.
 */
export async function assertRenewalAccess(ctx: Ctx, r: RenewalRow, need: AccessNeed): Promise<AccessKind> {
  const a = ctx.actor;
  if (a.kind !== 'user') return 'system';
  if (hasRole(a, 'policyholder') && a.partyId === r.party_id) return 'customer';
  if (hasRole(a, 'corporate_hr') && a.partyId === r.party_id && r.is_group) return 'hr';
  if (hasRole(a, 'member_delegate')) {
    const d = await ctx.db.maybe(
      `select 1 from insure.delegations where grantor_party_id = $1 and grantee_user_id = $2 and revoked_at is null and expires_at > $3
          and ($4 = 'view' or 'renew' = any(scope))`, [r.party_id, a.id, ctx.now.toISOString(), need]);
    if (d) return 'delegate';
  }
  if (hasRole(a, 'agent') && r.agent_user_id === a.id) {
    if (need === 'pay') throw new ForbiddenError('An agent can send a payment link but cannot pay or accept terms for the customer.');
    return 'agent';
  }
  const roles = need === 'view' ? STAFF_VIEW : need === 'renew' ? STAFF_RENEW : [];
  if (roles.length && hasRole(a, ...roles)) {
    if (a.conflicts.includes(r.party_id)) throw new ForbiddenError('Conflict of interest: you cannot handle this customer. The attempt was logged.');
    if (!hasRole(a, 'compliance_auditor')) {
      if (!a.lines.includes(r.line)) throw new ForbiddenError(`This renewal is on a ${r.line} policy, outside your lines`);
      if (a.regions.length && r.region && !a.regions.includes(r.region)) throw new ForbiddenError('This renewal is outside your regions');
    }
    return 'staff';
  }
  throw new ForbiddenError({ en: 'You do not have access to this renewal', hi: 'आपको इस रिन्यूअल तक पहुँच नहीं है।' });
}

/** Scheduler entry points run as a system actor; a person may run them only with one of the given roles. */
export function requireScheduler(ctx: Ctx, ...roles: Role[]) {
  if (ctx.actor.kind === 'system') return;
  requireRole(ctx.actor, ...roles);
}

// ---------------------------------------------------------------- journey state

/** Shallow-merges into journey_state (and updates the row in memory). */
export async function patchJourney(ctx: Ctx, r: RenewalRow, patch: Partial<JourneyState>, step?: string | null) {
  await ctx.db.query('update insure.renewals set journey_state = journey_state || $2::jsonb, journey_step = coalesce($3, journey_step) where id = $1',
    [r.id, JSON.stringify(patch), step ?? null]);
  r.journey_state = { ...r.journey_state, ...patch };
  if (step) r.journey_step = step;
}

export async function scheduleFollowUp(ctx: Ctx, r: RenewalRow, trigger: FollowUpTrigger, delayHours: number) {
  const existing = (r.journey_state.followUps ?? []).filter((f) => !(f.trigger === trigger && !f.done));
  const entry: FollowUpEntry = { trigger, dueAt: new Date(ctx.now.getTime() + delayHours * 3_600_000).toISOString(), createdAt: ctx.now.toISOString() };
  await patchJourney(ctx, r, { followUps: [...existing, entry] });
}

/**
 * Starts (or resumes) the pre-filled journey: moves to in_progress where the transition table allows the actor, and to
 * referred when an underwriter must look first. An agent prepares the journey; the customer approves it (§7.6).
 */
export async function beginJourney(ctx: Ctx, r: RenewalRow, kind: AccessKind): Promise<RenewalRow> {
  let cur = r;
  if ([...PRE_JOURNEY, 'grace'].includes(cur.status)) {
    cur = await moveAuto(ctx, cur, 'in_progress', kind === 'agent' ? `Journey prepared by ${ctx.actor.name}` : 'Renewal journey started');
  }
  const now = ctx.now.toISOString();
  const patch: Partial<JourneyState> = { lastActivityAt: now };
  if (!cur.journey_state.startedAt) { patch.startedAt = now; patch.startedBy = ctx.actor.id; }
  if (kind === 'agent') { patch.preparedBy = ctx.actor.id; patch.awaitingCustomerApproval = true; }
  if (isCustomerSide(kind)) patch.awaitingCustomerApproval = false;
  await patchJourney(ctx, cur, patch, cur.journey_step ?? 'review');
  if (cur.status === 'in_progress' && await openReferral(ctx, cur.id)) {
    cur = await moveAsRules(ctx, cur, 'referred', 'An underwriter reviews this renewal before payment');
  }
  return cur;
}

// ---------------------------------------------------------------- quotes (stored rows)

export type AddOnMenuItem = { code: string; label: Bilingual; selected: boolean; deltaPaise: number };

export type StoredQuoteOptions = ResolvedOptions & {
  alternatives: QuoteOutput['alternatives'];
  changePercent: number;
  ncbPercent?: number;
  idvPaise?: number;
  instalmentPaise?: number;
  instalments: number;
  taxRatePercent: number;
  adjustments: string[];
  addOnMenu: AddOnMenuItem[];
  rulesRef: string;
  configRefs: Record<string, string>;
  lastYearSource: 'stored' | 'derived';
  lastYearLoadingPercent: number;
  uwLoadingPercent: number;
  reliefPaise: number;
  claimsInTerm: number;
};

export type StoredQuote = {
  id: string; renewal_id: string; version: number; lines: QuoteLine[]; options: StoredQuoteOptions; last_year_paise: number;
  premium_paise: number; tax_paise: number; total_paise: number; senior_cap: QuoteOutput['seniorCap'] & { reliefPaise?: number };
  referral_required: boolean; referral_reasons: string[]; created_by: string; created_at: string; expires_at: string;
};

const QUOTE_COLUMNS = `id, renewal_id, version, lines, options, last_year_paise, premium_paise, tax_paise, total_paise, senior_cap, referral_required,
  referral_reasons, created_by, ${iso('created_at')} as created_at, ${iso('expires_at')} as expires_at`;

export async function latestQuote(ctx: Ctx, renewalId: string): Promise<StoredQuote | null> {
  return ctx.db.maybe<StoredQuote>(`select ${QUOTE_COLUMNS} from insure.quotes where renewal_id = $1 order by version desc limit 1`, [renewalId]);
}

export async function quoteById(ctx: Ctx, quoteId: string): Promise<StoredQuote> {
  return ctx.db.one<StoredQuote>(`select ${QUOTE_COLUMNS} from insure.quotes where id = $1`, [quoteId]);
}

export function quoteIsCurrent(q: StoredQuote | null, now: Date): boolean {
  // A quote stored before the explainer existed (no alternatives list) cannot be shown or paid line by line:
  // treat it as stale so the journey refreshes it with the same choices.
  return q !== null && Array.isArray(q.options.alternatives) && Date.parse(q.expires_at) > now.getTime();
}

/** First instalment when paying by instalments, otherwise the whole premium. */
export function amountDueNow(q: StoredQuote): number {
  return q.options.frequency !== 'annual' && q.options.instalmentPaise ? q.options.instalmentPaise : q.total_paise;
}

// ---------------------------------------------------------------- underwriting referrals (§7.5)

export async function openReferral(ctx: Ctx, renewalId: string) {
  return ctx.db.maybe<{ id: string; reasons: string[]; due_at: string }>(
    `select id, reasons, ${iso('due_at')} as due_at from insure.underwriting_referrals where renewal_id = $1 and status = 'open' order by raised_at desc limit 1`, [renewalId]);
}

/**
 * Sends a renewal outside automatic rules to an underwriter with a time limit. Reasons never contain medical detail;
 * the underwriter reads declarations from the disclosure record. Moves in_progress → referred as the renewal rules.
 */
export async function raiseReferral(ctx: Ctx, r: RenewalRow, reasons: string[]): Promise<{ referralId: string; created: boolean; renewal: RenewalRow }> {
  const open = await openReferral(ctx, r.id);
  if (open) {
    const merged = [...new Set([...open.reasons, ...reasons])];
    if (merged.length !== open.reasons.length) await ctx.db.query('update insure.underwriting_referrals set reasons = $2 where id = $1', [open.id, JSON.stringify(merged)]);
    return { referralId: open.id, created: false, renewal: r };
  }
  const due = new Date(ctx.now.getTime() + REFERRAL_SLA_HOURS * 3_600_000);
  const row = await ctx.db.one<{ id: string }>(
    'insert into insure.underwriting_referrals(renewal_id, reasons, raised_at, due_at) values ($1,$2,$3,$4) returning id',
    [r.id, JSON.stringify(reasons), ctx.now.toISOString(), due.toISOString()]);
  await createTask(ctx, {
    type: 'underwriting_referral', title: `Underwrite renewal ${r.renewal_no}: ${reasons[0] ?? 'review'}`, recordType: 'renewal', recordId: r.id,
    recordRef: r.renewal_no, queueRole: 'underwriter', dueAt: due, priority: 2, payload: { referralId: row.id, reasons },
  });
  let cur = r;
  if (cur.status === 'in_progress') cur = await moveAsRules(ctx, cur, 'referred', `Outside automatic rules: ${reasons.join('; ')}`);
  await notifyParty(ctx, { partyId: r.party_id, template: TPL.referred, renewalId: r.id, recordRef: r.renewal_no,
    vars: { name: customerName(r), renewal_no: r.renewal_no, due: fmtDateTime(due) } });
  await nudgeUnderwriters(ctx, r, reasons, fmtDateTime(due));
  emit(ctx, 'renewal.referral.raised', refs(r), { referralId: row.id, reasons, dueAt: due.toISOString() });
  audit(ctx, 'renewal.referral', 'renewal', r.renewal_no, { referralId: row.id, reasons, dueAt: due.toISOString() });
  return { referralId: row.id, created: true, renewal: cur };
}

/** Staff alert for a new referral (the queue task is the source of truth; this is the nudge). */
export async function nudgeUnderwriters(ctx: Ctx, r: RenewalRow, reasons: string[], due: string) {
  const users = await ctx.db.query<{ id: string }>(
    `select u.id from insure.users u join insure.role_assignments ra on ra.user_id = u.id and ra.role = 'underwriter' and ra.status = 'active'
      where u.active and $1 = any(u.lines) limit 5`, [r.line]);
  for (const u of users) await notifyUser(ctx, { userId: u.id, template: TPL.staffReferral, recordRef: r.renewal_no, vars: { renewal_no: r.renewal_no, reasons: reasons.join('; '), due } });
}

// ---------------------------------------------------------------- service requests (regulated clocks)

export type ServiceRequestKind = 'port_out' | 'port_in' | 'cancellation' | 'correction' | 'endorsement' | 'reinstatement';

export async function openServiceRequest(ctx: Ctx, input: {
  partyId: string; policyId: string; kind: ServiceRequestKind; details: Record<string, unknown>; dueAt: Date; queueRole: Role; title: string; priority?: number;
}): Promise<{ id: string; requestNo: string }> {
  const requestNo = await nextNumber(ctx, 'service_request_no_seq', 'SR-');
  const row = await ctx.db.one<{ id: string }>(
    'insert into insure.service_requests(request_no, party_id, policy_id, kind, details, raised_at, due_at, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id',
    [requestNo, input.partyId, input.policyId, input.kind, JSON.stringify(input.details), ctx.now.toISOString(), input.dueAt.toISOString(), ctx.actor.id]);
  await createTask(ctx, { type: 'service_request', title: `${input.title} ${requestNo}`, recordType: 'service_request', recordId: row.id, recordRef: requestNo,
    queueRole: input.queueRole, dueAt: input.dueAt, priority: input.priority ?? 3, payload: { kind: input.kind } });
  emit(ctx, 'service_request.raised', { partyId: input.partyId, policyId: input.policyId, recordRef: requestNo }, { kind: input.kind, dueAt: input.dueAt.toISOString() });
  audit(ctx, 'service_request.raised', 'service_request', requestNo, { kind: input.kind, dueAt: input.dueAt.toISOString() });
  return { id: row.id, requestNo };
}

// ---------------------------------------------------------------- contact guardrails (§7.3)

export async function grantedPurposes(ctx: Ctx, partyId: string): Promise<Set<string>> {
  const rows = await ctx.db.query<{ purpose: string; action: string }>(
    'select distinct on (purpose) purpose, action from insure.consents where party_id = $1 order by purpose, id desc', [partyId]);
  return new Set(rows.filter((c) => c.action === 'grant').map((c) => c.purpose));
}

/** Renewal and marketing messages plus outbound staff contacts since Monday 00:00 IST (in-app mirrors counted once). */
export async function contactsThisWeek(ctx: Ctx, partyId: string): Promise<number> {
  const since = weekStartIst(ctx.now).toISOString();
  const row = await ctx.db.one<{ n: number }>(
    `select (select count(*)::int from (select distinct template_key, sent_at from insure.communications
               where party_id = $1 and category in ('renewal','marketing') and status <> 'suppressed' and sent_at >= $2) m)
          + (select count(*)::int from insure.renewal_contacts rc join insure.renewals r on r.id = rc.renewal_id join insure.policies p on p.id = r.policy_id
               where p.party_id = $1 and rc.at >= $2 and rc.outcome <> 'link_sent') as n`, [partyId, since]);
  return row.n;
}

export async function partyPreferences(ctx: Ctx, partyId: string) {
  return ctx.db.one<{ preferred_channel: string; quiet_hours: { from: string; to: string }; marketing_opt_out: boolean; language: 'en' | 'hi' }>(
    'select preferred_channel, quiet_hours, marketing_opt_out, language from insure.parties where id = $1', [partyId]);
}

export async function openComplaintCount(ctx: Ctx, partyId: string): Promise<number> {
  const row = await ctx.db.one<{ n: number }>("select count(*)::int as n from insure.grievances where party_id = $1 and status not in ('resolved','closed')", [partyId]);
  return row.n;
}

// ---------------------------------------------------------------- configuration (§10.3: live version, defaults documented)

export async function renewalThresholds(ctx: Ctx): Promise<{ body: RenewalThresholds; ref: string }> {
  const live = await maybeLiveConfig<RenewalThresholds>('threshold', 'renewals', ctx.db);
  return live ? { body: { ...DEFAULT_RENEWAL_THRESHOLDS, ...live.body }, ref: live.ref } : { body: DEFAULT_RENEWAL_THRESHOLDS, ref: 'default:threshold/renewals' };
}

export async function offerCatalogue(ctx: Ctx): Promise<{ body: OfferCatalogue; ref: string }> {
  const live = await maybeLiveConfig<OfferCatalogue>('offer', 'renewal_offers', ctx.db);
  return live ? { body: live.body, ref: live.ref } : { body: DEFAULT_OFFERS, ref: 'default:offer/renewal_offers' };
}

/** Retention offer budget for the current IST month: the lower of the catalogue budget and the threshold budget. */
export async function offerBudget(ctx: Ctx) {
  const [t, c] = await Promise.all([renewalThresholds(ctx), offerCatalogue(ctx)]);
  const budget = Math.min(c.body.budgetPaise, t.body.offerBudgetPaise);
  const spent = await ctx.db.one<{ n: number }>(
    "select coalesce(sum(value_paise), 0)::bigint as n from insure.offers_applied where at >= $1 and coalesce(guardrail->>'status', 'applied') <> 'rejected'",
    [monthStartIst(ctx.now).toISOString()]);
  return { budgetPaise: budget, spentPaise: spent.n, remainingPaise: Math.max(0, budget - spent.n), catalogue: c, thresholds: t };
}

// ---------------------------------------------------------------- scheduler robustness

/**
 * Runs one item of a batch job inside a savepoint, so a rule failure on one renewal neither aborts the job's
 * transaction nor leaves its events and audit rows behind.
 */
export async function trySavepoint<T>(ctx: Ctx, fn: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  const name = `sp_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const marks = { events: ctx.events.length, audits: ctx.audits.length, after: ctx.after.length };
  await ctx.db.query(`savepoint ${name}`);
  try {
    const value = await fn();
    await ctx.db.query(`release savepoint ${name}`);
    return { ok: true, value };
  } catch (error) {
    await ctx.db.query(`rollback to savepoint ${name}`);
    ctx.events.length = marks.events;
    ctx.audits.length = marks.audits;
    ctx.after.length = marks.after;
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
