// Propensity, segmentation and next-best-action for a renewal (§7.1 REN-01, §7.2 REN-02, §7.4 REN-04).
// Inputs are service and payment behaviour only: no diagnosis, no medical content and no protected attributes go into
// propensity, segment or NBA (§7.1 fairness, §8.4). Scored at creation, weekly until 30 days out, then daily, and on
// every relevant event (claim decision, complaint, payment failure, contact).

import type { Ctx } from '../../db.ts';
import { audit, emit } from '../../db.ts';
import type { PropensityInput, PropensityOutput, SegmentOutput, NbaOutput } from '../../engines/types.ts';
import { scorePropensity } from '../../engines/propensity.ts';
import { segmentCustomer } from '../../engines/segment.ts';
import { NBA_RULES_REF, nextBestAction } from '../../engines/nba.ts';
import { reclassify } from '../c2r.ts';
import {
  LIVE_STATUSES, assertRenewalAccess, contactsThisWeek, latestQuote, loadRenewal, offerBudget, refs, renewalThresholds, requireScheduler,
  trySavepoint, type RenewalRow,
} from './common.ts';
import { ageOnDay, daysFrom, istDay } from './rules.ts';

const OPEN_CLAIM = ['registered', 'documents_pending', 'under_validation', 'under_assessment', 'under_investigation', 'rejection_recommended',
  'approved', 'partly_approved', 'payment_in_progress', 'payment_failed', 'under_appeal', 'reopened'];

export type RenewalFacts = PropensityInput & {
  policiesHeld: number;
  senior: boolean;
  openClaim: boolean;
  recentRejection: boolean;
  remindersUnopened: number;
  contactsThisWeek: number;
};

type FactRow = {
  payment_failures: number; late_renewals: number; claims_in_term: number; open_claims: number; recent_rejections: number;
  open_complaints: number; complaints_12m: number; contacts_30d: number; reminders_sent: number; reminders_read: number; unopened: number;
  digital_active: boolean; other_policies: number; has_mandate: boolean; product_since: string | null; senior_member: boolean; signals: string[] | null;
};

/** Service, payment and engagement facts for one renewal. Claims contribute status and timing only. */
export async function gatherFacts(ctx: Ctx, r: RenewalRow): Promise<RenewalFacts> {
  const today = istDay(ctx.now);
  const f = await ctx.db.one<FactRow>(
    `select
       (select count(*)::int from insure.premium_payments pp join insure.policies p2 on p2.id = pp.policy_id
         where p2.party_id = $1 and pp.status = 'failed' and pp.initiated_at > $3::timestamptz - interval '365 days') as payment_failures,
       (select count(distinct h.renewal_id)::int from insure.renewal_status_history h join insure.renewals r2 on r2.id = h.renewal_id
          join insure.policies p2 on p2.id = r2.policy_id where p2.party_id = $1 and h.to_status = 'grace' and r2.id <> $4) as late_renewals,
       (select count(*)::int from insure.claims c where c.policy_id = $2 and c.status not in ('draft','withdrawn') and c.created_at >= $5::date) as claims_in_term,
       (select count(*)::int from insure.claims c join insure.policies p2 on p2.id = c.policy_id where p2.party_id = $1 and c.status = any($6::text[])) as open_claims,
       (select count(*)::int from insure.claims c join insure.policies p2 on p2.id = c.policy_id
         where p2.party_id = $1 and c.status = 'rejected' and c.status_changed_at > $3::timestamptz - interval '180 days') as recent_rejections,
       (select count(*)::int from insure.grievances g where g.party_id = $1 and g.status not in ('resolved','closed')) as open_complaints,
       (select count(*)::int from insure.grievances g where g.party_id = $1 and g.raised_at > $3::timestamptz - interval '365 days') as complaints_12m,
       (select count(*)::int from insure.grievances g where g.party_id = $1 and g.raised_at > $3::timestamptz - interval '30 days')
         + (select count(*)::int from insure.service_requests s where s.party_id = $1 and s.raised_at > $3::timestamptz - interval '30 days') as contacts_30d,
       -- One reminder can leave a failed row plus a fallback row on another channel. Count only rows that went out,
       -- and each (template_key, sent_at) once, so a reminder counts once with or without the fallback_of column.
       (select count(distinct (m.template_key, m.sent_at))::int from insure.communications m where m.party_id = $1 and m.category in ('renewal','statutory')
          and m.status in ('sent','delivered','read') and m.channel <> 'app' and m.sent_at > $3::timestamptz - interval '365 days') as reminders_sent,
       (select count(distinct (m.template_key, m.sent_at))::int from insure.communications m where m.party_id = $1 and m.category in ('renewal','statutory')
          and m.status in ('sent','delivered','read') and m.channel <> 'app'
          and m.read_at is not null and m.sent_at > $3::timestamptz - interval '365 days') as reminders_read,
       (select count(distinct (m.template_key, m.sent_at))::int from insure.communications m where m.renewal_id = $4 and m.category in ('renewal','statutory')
          and m.channel <> 'app' and m.status in ('sent','delivered') and m.read_at is null
          and not exists (select 1 from insure.communications o where o.renewal_id = m.renewal_id and o.template_key = m.template_key
            and o.sent_at = m.sent_at and o.read_at is not null)) as unopened,
       exists (select 1 from insure.login_events le join insure.users u on u.id = le.user_id where u.party_id = $1 and le.at > $3::timestamptz - interval '90 days') as digital_active,
       (select count(*)::int from insure.policies p2 where p2.party_id = $1 and p2.status in ('active','grace') and p2.id <> $2) as other_policies,
       exists (select 1 from insure.mandates md where md.party_id = $1 and md.status in ('active','needs_approval')) as has_mandate,
       (select min(p3.first_inception)::text from insure.policies p3 where p3.product_code = $7) as product_since,
       exists (select 1 from insure.insured_members im where im.policy_id = $2 and im.active and im.dob <= $8::date - interval '60 years') as senior_member,
       (select array_agg(distinct s.code) from insure.c2r_signals s where s.party_id = $1 and s.active) as signals`,
    [r.party_id, r.policy_id, ctx.now.toISOString(), r.id, r.period_start, OPEN_CLAIM, r.product_code, today]);
  const signals = new Set(f.signals ?? []);
  const claimExperience: PropensityInput['claimExperience'] = f.open_claims > 0 ? 'open'
    : f.recent_rejections > 0 || signals.has('claim_rejected') ? 'rejected'
      : signals.has('claim_reduced_heavily') ? 'reduced'
        : signals.has('settlement_late') || signals.has('multiple_queries') ? 'slow'
          : f.claims_in_term > 0 ? 'good' : 'none';
  const q = await latestQuote(ctx, r.id);
  const premium = q ? Math.round(q.total_paise / Math.max(1, q.options.tenureYears)) : r.premium_paise;
  return {
    tenureYears: Math.max(0, Math.round((daysFrom(r.first_inception, today) / 365.25) * 10) / 10),
    pastRenewals: Math.max(0, Math.round(daysFrom(r.first_inception, r.period_start) / 365.25)),
    premiumPaise: premium,
    premiumChangePercent: q?.options.changePercent ?? 0,
    paymentFailures12m: f.payment_failures,
    lateRenewals: f.late_renewals,
    claimsInTerm: f.claims_in_term,
    claimExperience,
    serviceContacts30d: Math.max(f.contacts_30d, signals.has('contacts_3_in_30d') ? 3 : 0),
    openComplaints: f.open_complaints,
    complaints12m: f.complaints_12m,
    reminderResponseRate: f.reminders_sent > 0 ? Math.min(1, f.reminders_read / f.reminders_sent) : 0.5,
    digitalActive: f.digital_active,
    hasAgent: Boolean(r.agent_user_id),
    otherPolicies: f.other_policies,
    hasMandate: f.has_mandate,
    productHasHistory: Boolean(f.product_since && daysFrom(f.product_since, today) > 365),
    policiesHeld: f.other_policies + 1,
    senior: r.line === 'health' ? f.senior_member : Boolean(r.party_dob && ageOnDay(r.party_dob, today) >= 60),
    openClaim: f.open_claims > 0,
    recentRejection: f.recent_rejections > 0 || signals.has('claim_rejected'),
    remindersUnopened: f.unopened,
    contactsThisWeek: await contactsThisWeek(ctx, r.party_id),
  };
}

export type RenewalScore = { propensity: PropensityOutput; segment: SegmentOutput; nba: NbaOutput; controlGroup: boolean };

/** Scores, segments and picks the next-best action; control-group renewals keep the standard journey (§7.1 measurement). */
export async function scoreRenewal(ctx: Ctx, r: RenewalRow, reason: string): Promise<RenewalScore> {
  const facts = await gatherFacts(ctx, r);
  const t = await renewalThresholds(ctx);
  const propensity = scorePropensity(facts);
  const segment = segmentCustomer({
    premiumPaise: facts.premiumPaise, policiesHeld: facts.policiesHeld, band: propensity.band, firstRenewal: facts.pastRenewals === 0,
    senior: facts.senior, claimThisYear: facts.claimsInTerm > 0, openComplaint: facts.openComplaints > 0, lapsed: r.status === 'lapsed',
    group: r.is_group, highValueThresholdPaise: t.body.highValueThresholdPaise,
  });
  const budget = await offerBudget(ctx);
  const modelNba = nextBestAction({
    band: propensity.band, valueTier: segment.valueTier, hasMandate: facts.hasMandate,
    reliablePayer: facts.paymentFailures12m === 0 && facts.lateRenewals === 0, premiumIncreasePercent: facts.premiumChangePercent,
    activeAgent: facts.hasAgent, poorClaimExperience: ['rejected', 'reduced', 'slow'].includes(facts.claimExperience), openClaim: facts.openClaim,
    openComplaint: facts.openComplaints > 0, recentRejection: facts.recentRejection, remindersUnopened: facts.remindersUnopened,
    offerBudgetRemainingPaise: budget.remainingPaise, contactsThisWeek: facts.contactsThisWeek, weeklyContactCap: t.body.weeklyContactCap,
  });
  const nba: NbaOutput = r.control_group && modelNba.action !== 'service_recovery_first'
    ? { action: 'standard_reminder', reason: 'Control group: standard journey, so the uplift of targeted actions can be measured', alternatives: [], guardrailNotes: [`Model choice held back: ${modelNba.action}`] }
    : modelNba;
  await ctx.db.query(
    `update insure.renewals set propensity = $2, band = $3, top_reasons = $4, scored_at = $5, model_ref = $6, value_tier = $7, segment = $8,
            overlays = $9, nba_action = $10, nba_reason = $11 where id = $1`,
    [r.id, propensity.propensity, propensity.band, JSON.stringify(propensity.topReasons), ctx.now.toISOString(), propensity.modelRef,
      segment.valueTier, segment.cell, segment.overlays, nba.action, nba.reason]);
  Object.assign(r, {
    propensity: propensity.propensity, band: propensity.band, top_reasons: propensity.topReasons, value_tier: segment.valueTier,
    segment: segment.cell, overlays: segment.overlays, nba_action: nba.action, nba_reason: nba.reason, scored_at: ctx.now.toISOString(),
  });
  emit(ctx, 'renewal.scored', refs(r), { band: propensity.band, segment: segment.cell, nba: nba.action, modelRef: propensity.modelRef });
  audit(ctx, 'decision.renewal_score', 'renewal', r.renewal_no, {
    propensity: propensity.propensity, band: propensity.band, modelRef: propensity.modelRef, segment: segment.cell, overlays: segment.overlays,
    nba: nba.action, modelNba: modelNba.action, nbaRef: NBA_RULES_REF, guardrails: modelNba.guardrailNotes, controlGroup: r.control_group,
    thresholdsRef: t.ref,
  }, reason);
  return { propensity, segment, nba, controlGroup: r.control_group };
}

/** Event-driven re-score (§7.1, §8.3 step 3): call on claim decisions, complaints, payment failures and contacts. */
export async function rescore(ctx: Ctx, renewalId: string, reason: string): Promise<RenewalScore | null> {
  const r = await loadRenewal(ctx, renewalId, { lock: true });
  if (ctx.actor.kind === 'user') await assertRenewalAccess(ctx, r, 'view');
  if (!LIVE_STATUSES.includes(r.status) && r.status !== 'lapsed') return null;
  const out = await scoreRenewal(ctx, r, reason);
  await reclassify(ctx, r.party_id);
  return out;
}

/** Scheduler: weekly re-score until 30 days before expiry, then daily (§7.1 refresh). */
export async function rescoreDue(ctx: Ctx) {
  requireScheduler(ctx, 'renewal_ops');
  const today = istDay(ctx.now);
  const rows = await ctx.db.query<{ id: string; party_id: string }>(
    `select r.id, p.party_id from insure.renewals r join insure.policies p on p.id = r.policy_id
      where r.status = any($1::text[])
        and (r.scored_at is null
          or (r.due_date > $2::date + 30 and r.scored_at < $3::timestamptz - interval '7 days')
          or (r.due_date <= $2::date + 30 and r.scored_at < $3::timestamptz - interval '20 hours'))
      order by r.due_date limit 300`, [LIVE_STATUSES, today, ctx.now.toISOString()]);
  let scored = 0;
  const failed: string[] = [];
  const parties = new Set<string>();
  for (const row of rows) {
    const res = await trySavepoint(ctx, async () => {
      const r = await loadRenewal(ctx, row.id, { lock: true });
      await scoreRenewal(ctx, r, 'Scheduled re-score');
    });
    if (res.ok) { scored += 1; parties.add(row.party_id); } else failed.push(`${row.id}: ${res.error}`);
  }
  for (const partyId of parties) await trySavepoint(ctx, () => reclassify(ctx, partyId));
  return { scored, failed };
}
