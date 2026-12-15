// Automated settlement (§6.10, §12.3): approved claim → payee determined → verified account in the payee's own
// name → second person releases (STP: the system is first approver and sampling is the check) → idempotent
// instruction → bank confirmation → ledger, letter, reserve release. Failed payments go to a queue; late payments
// carry delay interest at bank rate + 2% from intimation, added without being asked for.

import { createHash } from 'node:crypto';
import type { Ctx } from '../../db.ts';
import { DomainError, ForbiddenError, audit, emit } from '../../db.ts';
import type { Actor } from '../../core/types.ts';
import { formatINR } from '../../core/money.ts';
import { liveConfig, type ClaimThresholds } from '../../config.ts';
import { assertMakerChecker, requireRole, maskTail } from '../../policy.ts';
import { failureToggles, pennyDrop, payoutInstruct, payoutStatus } from '../../adapters/index.ts';
import { notifyParty, notifyUser } from '../notify.ts';
import { completeTasks, createTask } from '../tasks.ts';
import { addSignal } from '../c2r.ts';
import { assertOtpConsumed } from '../otp.ts';
import { balances, loadClaim, moveClaim, nextNumber, post, type ClaimRow } from './common.ts';

const DEFAULT_LIMITS = { perTransactionMaxPaise: 50_00_000_00, perPayeeDailyMaxPaise: 1_00_00_000_00, perReleaserDailyMaxPaise: 5_00_00_000_00, autoReleaseMaxPaise: 1_00_000_00 };

async function thresholds(ctx: Ctx) {
  const t = await liveConfig<ClaimThresholds>('threshold', 'claims', ctx.db);
  return { body: t.body, ref: t.ref, limits: t.body.paymentLimits ?? DEFAULT_LIMITS };
}

export type Payee = { accountId: string; label: string; kind: 'customer' | 'hospital' | 'garage' | 'nominee' | 'financier'; verified: boolean; coolingOff: boolean };

/** Who gets paid (§6.10 step 2): hospital on cashless, network garage on motor cashless, verified nominee on death, financier on total loss. */
export async function payeeFor(ctx: Ctx, claim: ClaimRow): Promise<Payee | null> {
  const draft = claim.draft_data as Record<string, unknown>;
  type Acc = { id: string; holder_name: string; verified_at: string | null; cooling_off_until: string | null; account_last4: string };
  const pick = (a: Acc | null, kind: Payee['kind'], label: string): Payee | null => a ? {
    accountId: a.id, kind, label: `${label} · ${a.holder_name} ••${a.account_last4}`, verified: Boolean(a.verified_at),
    coolingOff: Boolean(a.cooling_off_until && Date.parse(a.cooling_off_until) > ctx.now.getTime()),
  } : null;
  const partnerAcc = (partnerId: string) => ctx.db.maybe<Acc>(
    "select id, holder_name, verified_at::text, cooling_off_until::text, account_last4 from insure.payee_accounts where owner_partner_id = $1 and status = 'active' order by created_at desc limit 1", [partnerId]);
  const partyAcc = (partyId: string) => ctx.db.maybe<Acc>(
    "select id, holder_name, verified_at::text, cooling_off_until::text, account_last4 from insure.payee_accounts where owner_party_id = $1 and status = 'active' order by created_at desc limit 1", [partyId]);

  if (claim.claim_type === 'cashless' && claim.hospital_id) return pick(await partnerAcc(claim.hospital_id), 'hospital', 'Network hospital');
  if (claim.line === 'motor' && claim.garage_id && draft.repairMode !== 'reimbursement' && !draft.totalLoss) return pick(await partnerAcc(claim.garage_id), 'garage', 'Network garage');
  if (claim.claim_type === 'death') {
    const nominee = await ctx.db.maybe<{ party_id: string | null }>(
      "select u.party_id from insure.nominees n join insure.users u on u.id = n.user_id where n.policy_id = $1 and n.entitlement_status = 'verified' order by n.share_percent desc limit 1", [claim.policy_id]);
    return nominee?.party_id ? pick(await partyAcc(nominee.party_id), 'nominee', 'Verified nominee') : null;
  }
  if (claim.line === 'motor' && draft.totalLoss) {
    const fin = await ctx.db.maybe<{ financier: string | null }>('select financier from insure.policies where id = $1', [claim.policy_id]);
    if (fin?.financier) {
      const org = await ctx.db.maybe<{ id: string }>("select id from insure.parties where type = 'org' and name = $1", [fin.financier]);
      if (org) return pick(await partyAcc(org.id), 'financier', 'Financier (hypothecation)');
    }
  }
  return pick(await partyAcc(claim.party_id), 'customer', 'Policyholder');
}

/** Creates the payment for an approved amount. STP payments within the auto-release ceiling go straight to the bank. */
export async function createSettlementPayment(ctx: Ctx, claim: ClaimRow, amountPaise: number, decisionNo: string, opts: { supplementary?: boolean; purpose?: 'claim_settlement' | 'interest' | 'ombudsman_award' } = {}) {
  if (amountPaise <= 0) return null;
  const payee = await payeeFor(ctx, claim);
  if (!payee) {
    await createTask(ctx, { type: 'payee_missing', title: `Bank details needed to pay ${claim.claim_no}`, recordType: 'claim', recordId: claim.id, recordRef: claim.claim_no, queueRole: 'contact_centre', dueAt: new Date(ctx.now.getTime() + 2 * 86400_000), priority: 2 });
    await notifyParty(ctx, { partyId: claim.party_id, template: 'claim.bank_details_needed', claimId: claim.id, recordRef: claim.claim_no, vars: { claim_no: claim.claim_no, amount: formatINR(amountPaise) } });
    return null;
  }
  const prior = await ctx.db.one<{ n: number }>('select count(*)::int as n from insure.payments where claim_id = $1 and payee_account_id = $2 and amount_paise = $3', [claim.id, payee.accountId, amountPaise]);
  if (prior.n > 0 && !opts.supplementary) return null; // already created: a retry never creates a second payment
  const paymentNo = await nextNumber(ctx, 'payment_no_seq', 'PAY-');
  const instructionId = `${claim.claim_no}/${paymentNo}`;
  const row = await ctx.db.one<{ id: string }>(
    `insert into insure.payments(payment_no, claim_id, policy_id, purpose, payee_account_id, payee_label, amount_paise, rail, instruction_id, attempt, status, created_by, created_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'awaiting_release',$11,$12) returning id`,
    [paymentNo, claim.id, claim.policy_id, opts.purpose ?? 'claim_settlement', payee.accountId, payee.label, amountPaise, amountPaise > 2_00_000_00 ? 'neft' : 'imps', instructionId, prior.n + 1, ctx.actor.id, ctx.now.toISOString()]);
  emit(ctx, 'payment.created', { claimId: claim.id, recordRef: claim.claim_no, partyId: claim.party_id }, { paymentNo, amount: amountPaise, payee: payee.kind, decisionNo });
  audit(ctx, 'payment.created', 'payment', paymentNo, { claim: claim.claim_no, amount: amountPaise, payee: payee.label, decisionNo });
  const t = await thresholds(ctx);
  const isSystem = ctx.actor.kind !== 'user';
  const autoOk = isSystem && payee.verified && !payee.coolingOff && amountPaise <= t.limits.autoReleaseMaxPaise && !(await openBreak(ctx, payee.accountId));
  if (autoOk) {
    await instructPayments(ctx, [row.id], { batchId: null });
  } else {
    await createTask(ctx, {
      type: 'release_payment', title: `Release ${formatINR(amountPaise)} to ${payee.kind} on ${claim.claim_no}${payee.coolingOff ? ' (cooling-off: verify)' : ''}`,
      recordType: 'claim', recordId: claim.id, recordRef: claim.claim_no, queueRole: 'finance_officer', dueAt: new Date(ctx.now.getTime() + 86400_000), priority: payee.coolingOff ? 1 : 2, payload: { paymentId: row.id },
    });
  }
  return row.id;
}

async function openBreak(ctx: Ctx, accountId: string) {
  return ctx.db.maybe("select 1 from insure.recon_breaks b join insure.payments p on p.id = b.payment_id where p.payee_account_id = $1 and b.status = 'open'", [accountId]);
}

/** Finance maker: groups awaiting payments into a batch. A different finance officer releases it. */
export async function prepareBatch(ctx: Ctx, paymentIds: string[], note?: string) {
  const actor = requireRole(ctx.actor, 'finance_officer');
  if (!paymentIds.length) throw new DomainError('invalid', 'Choose at least one payment');
  const rows = await ctx.db.query<{ id: string; status: string; batch_id: string | null; payee_account_id: string; created_by: string }>(
    'select id, status, batch_id, payee_account_id, created_by from insure.payments where id = any($1::uuid[]) for update', [paymentIds]);
  if (rows.length !== paymentIds.length || rows.some((r) => r.status !== 'awaiting_release' || r.batch_id)) throw new DomainError('state', 'Some payments are no longer waiting for release. Reload the list.');
  for (const r of rows) {
    if (await openBreak(ctx, r.payee_account_id)) throw new DomainError('recon_block', 'A payee in this selection has an open reconciliation break. Resolve it before batching (§6.10).');
  }
  const batchNo = await nextNumber(ctx, 'batch_no_seq', 'BAT-');
  const b = await ctx.db.one<{ id: string }>('insert into insure.payment_batches(batch_no, prepared_by, prepared_at, note) values ($1,$2,$3,$4) returning id', [batchNo, actor.id, ctx.now.toISOString(), note ?? null]);
  await ctx.db.query('update insure.payments set batch_id = $2 where id = any($1::uuid[])', [paymentIds, b.id]);
  emit(ctx, 'payment.batch.prepared', { recordRef: batchNo }, { count: rows.length });
  audit(ctx, 'payment.batch.prepared', 'payment_batch', batchNo, { payments: paymentIds.length }, note ?? null);
  return { batchId: b.id, batchNo };
}

/** Finance checker: releases a batch prepared by someone else, within per-transaction, per-payee and per-releaser limits. */
export async function releaseBatch(ctx: Ctx, batchId: string) {
  const actor = requireRole(ctx.actor, 'finance_officer');
  const batch = await ctx.db.one<{ batch_no: string; prepared_by: string; status: string }>('select batch_no, prepared_by, status from insure.payment_batches where id = $1 for update', [batchId]);
  if (batch.status !== 'prepared') throw new DomainError('state', 'This batch was already released');
  assertMakerChecker(batch.prepared_by, actor, 'payment batch');
  const payments = await ctx.db.query<{ id: string; amount_paise: number; payee_account_id: string; created_by: string; claim_id: string }>(
    "select id, amount_paise, payee_account_id, created_by, claim_id from insure.payments where batch_id = $1 and status = 'awaiting_release'", [batchId]);
  const t = await thresholds(ctx);
  const releasedToday = await ctx.db.one<{ total: number }>(
    `select coalesce(sum(p.amount_paise),0)::bigint as total from insure.payments p join insure.payment_batches b on b.id = p.batch_id
      where b.released_by = $1 and b.released_at::date = $2::date`, [actor.id, ctx.now.toISOString()]);
  const total = payments.reduce((s, p) => s + p.amount_paise, 0);
  if (releasedToday.total + total > t.limits.perReleaserDailyMaxPaise) throw new DomainError('limit', `This would take you past your daily release limit of ${formatINR(t.limits.perReleaserDailyMaxPaise)}. Ask another approver.`);
  for (const p of payments) {
    if (p.amount_paise > t.limits.perTransactionMaxPaise) throw new DomainError('limit', `A payment of ${formatINR(p.amount_paise)} is above the per-transaction limit`);
    if (p.created_by === actor.id) throw new DomainError('four_eyes', 'You created one of these payments, so you cannot release it', 403);
    const approver = await ctx.db.maybe("select 1 from insure.decisions where claim_id = $1 and decided_by_user = $2", [p.claim_id, actor.id]);
    if (approver) throw new DomainError('four_eyes', 'You approved one of these claims, so you cannot also release its payment', 403);
    const payeeToday = await ctx.db.one<{ total: number }>(
      "select coalesce(sum(amount_paise),0)::bigint as total from insure.payments where payee_account_id = $1 and instructed_at::date = $2::date", [p.payee_account_id, ctx.now.toISOString()]);
    if (payeeToday.total + p.amount_paise > t.limits.perPayeeDailyMaxPaise) throw new DomainError('limit', 'A payee in this batch would pass the per-payee daily limit');
  }
  await ctx.db.query("update insure.payment_batches set status = 'released', released_by = $2, released_at = $3 where id = $1", [batchId, actor.id, ctx.now.toISOString()]);
  audit(ctx, 'payment.batch.released', 'payment_batch', batch.batch_no, { count: payments.length, total });
  return instructPayments(ctx, payments.map((p) => p.id), { batchId });
}

/** Release a single payment (O8 quick action): records an implicit one-item batch so maker-checker still applies. */
export async function releasePayment(ctx: Ctx, paymentId: string) {
  const actor = requireRole(ctx.actor, 'finance_officer');
  const p = await ctx.db.one<{ created_by: string; status: string; batch_id: string | null }>('select created_by, status, batch_id from insure.payments where id = $1', [paymentId]);
  if (p.status !== 'awaiting_release') throw new DomainError('state', 'This payment is not waiting for release');
  if (p.batch_id) throw new DomainError('state', 'This payment is in a batch. Release the batch');
  if (p.created_by === actor.id) throw new DomainError('four_eyes', 'You created this payment, so you cannot release it', 403);
  const batchNo = await nextNumber(ctx, 'batch_no_seq', 'BAT-');
  const b = await ctx.db.one<{ id: string }>(
    "insert into insure.payment_batches(batch_no, prepared_by, prepared_at, note) values ($1,$2,$3,'Single release') returning id", [batchNo, p.created_by, ctx.now.toISOString()]);
  await ctx.db.query('update insure.payments set batch_id = $2 where id = $1', [paymentId, b.id]);
  return releaseBatch(ctx, b.id);
}

/** Sends instructions to the payout adapter. The unique instruction id makes a retry idempotent. */
async function instructPayments(ctx: Ctx, paymentIds: string[], _opts: { batchId: string | null }) {
  const toggles = await failureToggles(ctx.db);
  const t = await thresholds(ctx);
  const results: Array<{ paymentNo: string; status: string }> = [];
  for (const id of paymentIds) {
    const p = await ctx.db.one<{ id: string; payment_no: string; claim_id: string; amount_paise: number; rail: string; instruction_id: string; payee_account_id: string; purpose: string }>(
      'select id, payment_no, claim_id, amount_paise, rail, instruction_id, payee_account_id, purpose from insure.payments where id = $1 for update', [id]);
    let claim = await loadClaim(ctx, p.claim_id, { lock: true });
    const interest = p.purpose === 'claim_settlement' ? delayInterest(claim, p.amount_paise, ctx.now, t.body.bankRatePercent) : 0;
    await ctx.db.query("update insure.payments set status = 'instructed', instructed_at = $2, positive_pay_sent_at = $2, interest_paise = $3 where id = $1", [id, ctx.now.toISOString(), interest]);
    if (['approved', 'partly_approved', 'payment_failed'].includes(claim.status)) {
      claim = await moveClaim(ctx, claim, 'payment_in_progress', `Payment ${p.payment_no} instructed`);
    }
    emit(ctx, 'payment.instructed', { claimId: claim.id, recordRef: claim.claim_no, partyId: claim.party_id }, { paymentNo: p.payment_no, amount: p.amount_paise, interest });
    const res = payoutInstruct({ instructionId: p.instruction_id, amountPaise: p.amount_paise + interest, rail: p.rail, fail: Boolean(toggles.bank_returns_payment) });
    if (res.status === 'confirmed') await confirmPayment(ctx, id, res.bankRef!);
    else await failPayment(ctx, id, res.reason ?? 'Bank return');
    await completeTasks(ctx, p.claim_id, ['release_payment']);
    results.push({ paymentNo: p.payment_no, status: res.status });
  }
  return results;
}

/** Bank rate + 2% a year from intimation, when payment is later than the settlement promise (§12.1). */
export function delayInterest(claim: Pick<ClaimRow, 'sla_code' | 'sla_due_at' | 'reported_at' | 'created_at'>, amountPaise: number, now: Date, bankRatePercent: number): number {
  if (!claim.sla_due_at || !claim.sla_code?.includes('settlement')) return 0;
  if (now.getTime() <= Date.parse(claim.sla_due_at)) return 0;
  const from = Date.parse(claim.reported_at ?? claim.created_at);
  const days = Math.max(0, Math.ceil((now.getTime() - from) / 86400_000));
  return Math.round((amountPaise * ((bankRatePercent + 2) / 100) * days) / 365);
}

export async function confirmPayment(ctx: Ctx, paymentId: string, bankRef: string) {
  const p = await ctx.db.one<{ payment_no: string; claim_id: string; amount_paise: number; interest_paise: number; payee_account_id: string; purpose: string; status: string }>(
    'select payment_no, claim_id, amount_paise, interest_paise, payee_account_id, purpose, status from insure.payments where id = $1', [paymentId]);
  if (p.status === 'confirmed') return;
  await ctx.db.query("update insure.payments set status = 'confirmed', bank_ref = $2, settled_at = $3 where id = $1", [paymentId, bankRef, ctx.now.toISOString()]);
  let claim = await loadClaim(ctx, p.claim_id, { lock: true });
  await post(ctx, [
    { claimId: claim.id, policyId: claim.policy_id, account: 'payable', amountPaise: -p.amount_paise, reason: `Paid under ${p.payment_no}` },
    { claimId: claim.id, policyId: claim.policy_id, account: 'paid', amountPaise: p.amount_paise, reason: `Bank ref ${bankRef}` },
    ...(p.interest_paise > 0 ? [{ claimId: claim.id, policyId: claim.policy_id, account: 'interest', amountPaise: p.interest_paise, reason: `Delay interest paid with ${p.payment_no}` }] : []),
  ]);
  const outstanding = await ctx.db.one<{ n: number }>("select count(*)::int as n from insure.payments where claim_id = $1 and status in ('awaiting_release','instructed','unknown')", [claim.id]);
  const wasLate = Boolean(claim.sla_due_at && Date.parse(claim.sla_due_at) < ctx.now.getTime());
  if (claim.status === 'payment_in_progress' && outstanding.n === 0) {
    claim = await moveClaim(ctx, claim, 'paid', `Paid: bank reference ${bankRef}`);
    await ctx.db.query('update insure.claims set sla_code = null, sla_due_at = null, sla_paused_at = null where id = $1', [claim.id]);
  }
  const acc = await ctx.db.one<{ account_last4: string; holder_name: string }>('select account_last4, holder_name from insure.payee_accounts where id = $1', [p.payee_account_id]);
  const bal = await balances(ctx, claim.id);
  await notifyParty(ctx, {
    partyId: claim.party_id, template: 'claim.paid', claimId: claim.id, recordRef: claim.claim_no,
    vars: { claim_no: claim.claim_no, amount: formatINR(p.amount_paise), interest: formatINR(p.interest_paise ?? 0), bank_ref: bankRef, account: `${acc.holder_name} ${maskTail(acc.account_last4)}`, total_paid: formatINR(bal.paid ?? 0) },
  });
  if (claim.hospital_id || claim.garage_id) {
    const partnerUsers = await ctx.db.query<{ id: string }>('select id from insure.users where partner_id = any($1::uuid[]) and active', [[claim.hospital_id, claim.garage_id].filter(Boolean)]);
    for (const u of partnerUsers) await notifyUser(ctx, { userId: u.id, template: 'partner.payment_advice', vars: { claim_no: claim.claim_no, amount: formatINR(p.amount_paise), bank_ref: bankRef }, claimId: claim.id, recordRef: claim.claim_no });
  }
  emit(ctx, 'payment.confirmed', { claimId: claim.id, recordRef: claim.claim_no, partyId: claim.party_id, partnerIds: [claim.hospital_id, claim.garage_id] }, { paymentNo: p.payment_no, bankRef, amount: p.amount_paise, interest: p.interest_paise });
  audit(ctx, 'payment.confirmed', 'payment', p.payment_no, { bankRef, amount: p.amount_paise, interest: p.interest_paise });
  // C2R: a fast clean claim lowers lapse risk; a late one raises it (§8.1).
  const queries = await ctx.db.one<{ n: number }>('select count(*)::int as n from insure.claim_queries where claim_id = $1 and status <> $2', [claim.id, 'cancelled']);
  if (wasLate) await addSignal(ctx, { partyId: claim.party_id, policyId: claim.policy_id, code: 'settlement_late', sourceRef: claim.claim_no, detail: 'Paid after the promised date' });
  else if (queries.n === 0) await addSignal(ctx, { partyId: claim.party_id, policyId: claim.policy_id, code: 'fast_clean_claim', sourceRef: claim.claim_no, detail: 'Paid within the promise with no queries' });
}

export async function failPayment(ctx: Ctx, paymentId: string, reason: string) {
  const p = await ctx.db.one<{ payment_no: string; claim_id: string; amount_paise: number }>('select payment_no, claim_id, amount_paise from insure.payments where id = $1', [paymentId]);
  await ctx.db.query("update insure.payments set status = 'failed', failure_reason = $2 where id = $1", [paymentId, reason]);
  let claim = await loadClaim(ctx, p.claim_id, { lock: true });
  if (claim.status === 'payment_in_progress') claim = await moveClaim(ctx, claim, 'payment_failed', `Bank returned the payment: ${reason}`);
  await createTask(ctx, { type: 'payment_failed', title: `Failed payment ${p.payment_no} on ${claim.claim_no}`, recordType: 'claim', recordId: claim.id, recordRef: claim.claim_no, queueRole: 'finance_officer', dueAt: new Date(ctx.now.getTime() + 86400_000), priority: 1, payload: { paymentId, reason } });
  await notifyParty(ctx, { partyId: claim.party_id, template: 'claim.payment_failed', claimId: claim.id, recordRef: claim.claim_no, vars: { claim_no: claim.claim_no, reason, amount: formatINR(p.amount_paise) } });
  emit(ctx, 'payment.failed', { claimId: claim.id, recordRef: claim.claim_no, partyId: claim.party_id }, { paymentNo: p.payment_no, reason });
  audit(ctx, 'payment.failed', 'payment', p.payment_no, { reason });
}

/** Reissue after the payee fixed their details: a new attempt against the current verified account, released again by finance. */
export async function reissuePayment(ctx: Ctx, paymentId: string) {
  const actor = requireRole(ctx.actor, 'finance_officer');
  const p = await ctx.db.one<{ payment_no: string; claim_id: string; amount_paise: number; status: string; attempt: number; purpose: string }>(
    'select payment_no, claim_id, amount_paise, status, attempt, purpose from insure.payments where id = $1 for update', [paymentId]);
  if (!['failed', 'returned'].includes(p.status)) throw new DomainError('state', 'Only a failed or returned payment can be reissued');
  const claim = await loadClaim(ctx, p.claim_id);
  const payee = await payeeFor(ctx, claim);
  if (!payee) throw new DomainError('payee', 'There is no verified bank account to pay into yet');
  const paymentNo = await nextNumber(ctx, 'payment_no_seq', 'PAY-');
  const attempt = p.attempt + 1;
  const row = await ctx.db.one<{ id: string }>(
    `insert into insure.payments(payment_no, claim_id, policy_id, purpose, payee_account_id, payee_label, amount_paise, rail, instruction_id, attempt, status, created_by, created_at, reissue_of)
     values ($1,$2,$3,$4,$5,$6,$7,'imps',$8,$9,'awaiting_release',$10,$11,$12) returning id`,
    [paymentNo, claim.id, claim.policy_id, p.purpose, payee.accountId, payee.label, p.amount_paise, `${claim.claim_no}/${paymentNo}`, attempt, actor.id, ctx.now.toISOString(), paymentId]);
  await ctx.db.query("update insure.payments set status = 'reissued' where id = $1", [paymentId]);
  await completeTasks(ctx, claim.id, ['payment_failed']);
  await createTask(ctx, { type: 'release_payment', title: `Release reissued payment on ${claim.claim_no}`, recordType: 'claim', recordId: claim.id, recordRef: claim.claim_no, queueRole: 'finance_officer', dueAt: new Date(ctx.now.getTime() + 86400_000), priority: 1, payload: { paymentId: row.id } });
  audit(ctx, 'payment.reissued', 'payment', paymentNo, { reissueOf: p.payment_no });
  return { paymentId: row.id, paymentNo };
}

// ---------------------------------------------------------------- reconciliation (finance-owned, §12.3)
export async function runReconciliation(ctx: Ctx) {
  // Instructions older than 2 hours with no bank confirmation become breaks owned by finance (independent of claims).
  const stale = await ctx.db.query<{ id: string; amount_paise: number }>(
    `select p.id, p.amount_paise from insure.payments p where p.status in ('instructed','unknown') and p.instructed_at < $1::timestamptz - interval '2 hours'
       and not exists (select 1 from insure.recon_breaks b where b.payment_id = p.id and b.status = 'open')`, [ctx.now.toISOString()]);
  for (const s of stale) {
    await ctx.db.query("insert into insure.recon_breaks(payment_id, kind, amount_paise, opened_at) values ($1,'instruction_without_bank',$2,$3)", [s.id, s.amount_paise, ctx.now.toISOString()]);
    await ctx.db.query("update insure.payments set status = 'unknown' where id = $1", [s.id]);
  }
  return { opened: stale.length };
}

/**
 * Finance asks the bank about a payment that was sent but never confirmed. The bank's reference confirms the payment
 * (claim, ledger, letters as for any confirmation) and closes its open reconciliation breaks.
 */
export async function checkPaymentWithBank(ctx: Ctx, paymentId: string) {
  const actor = requireRole(ctx.actor, 'finance_officer');
  const p = await ctx.db.one<{ payment_no: string; status: string; instruction_id: string | null; rail: string }>(
    'select payment_no, status, instruction_id, rail from insure.payments where id = $1 for update', [paymentId]);
  if (!['instructed', 'unknown'].includes(p.status)) throw new DomainError('state', 'This payment is not waiting for the bank');
  if (!p.instruction_id) throw new DomainError('state', 'This payment was never sent to the bank');
  const bank = payoutStatus({ instructionId: p.instruction_id, rail: p.rail });
  audit(ctx, 'payment.bank_checked', 'payment', p.payment_no, { instructionId: p.instruction_id, bankStatus: bank.status, bankRef: bank.bankRef });
  await confirmPayment(ctx, paymentId, bank.bankRef);
  const closed = await ctx.db.query<{ id: string }>(
    "update insure.recon_breaks set status = 'resolved', resolution = $2, resolved_at = $3, owner_id = $4 where payment_id = $1 and status = 'open' returning id",
    [paymentId, `The bank confirmed the payment under reference ${bank.bankRef}`, ctx.now.toISOString(), actor.id]);
  for (const b of closed) audit(ctx, 'recon.break.resolved', 'recon_break', b.id, { paymentNo: p.payment_no, bankRef: bank.bankRef }, 'Confirmed by the bank');
  return { paymentNo: p.payment_no, bankRef: bank.bankRef, breaksClosed: closed.length };
}

export async function resolveBreak(ctx: Ctx, breakId: string, resolution: string) {
  requireRole(ctx.actor, 'finance_officer');
  if (resolution.trim().length < 10) throw new DomainError('invalid', 'Record how the break was resolved');
  await ctx.db.query("update insure.recon_breaks set status = 'resolved', resolution = $2, resolved_at = $3, owner_id = $4 where id = $1 and status = 'open'", [breakId, resolution, ctx.now.toISOString(), ctx.actor.id]);
  audit(ctx, 'recon.break.resolved', 'recon_break', breakId, {}, resolution);
}

// ---------------------------------------------------------------- payee accounts (§6.10, §12.2)
export function accountFingerprint(accountNo: string, ifsc: string): string {
  return createHash('sha256').update(`${ifsc.toUpperCase()}:${accountNo.replace(/\s/g, '')}`).digest('hex');
}

/**
 * Adds or changes a bank account. Verified by penny drop and name match; a change starts a cooling-off period;
 * a low name-match goes to a manager with documents. A customer change also needs a fresh OTP — but an OTP alone
 * never activates a payee: the cooling-off still applies.
 */
export async function addPayeeAccount(ctx: Ctx, input: { ownerPartyId?: string | null; ownerPartnerId?: string | null; holderName: string; bankName: string; ifsc: string; accountNo: string; otpChallengeId?: string | null }) {
  const a = ctx.actor;
  if (!input.ownerPartyId === !input.ownerPartnerId) throw new DomainError('invalid', 'Choose whose account this is');
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(input.ifsc.toUpperCase())) throw new DomainError('invalid', 'IFSC looks wrong: 4 letters, a zero, then 6 letters or digits');
  const digits = input.accountNo.replace(/\s/g, '');
  if (!/^\d{9,18}$/.test(digits)) throw new DomainError('invalid', 'Account number should be 9 to 18 digits');
  if (input.ownerPartyId) {
    const self = a.kind === 'user' && a.partyId === input.ownerPartyId;
    if (!self && !(a.kind === 'user' && a.roles.includes('contact_centre'))) throw new ForbiddenError();
    await assertOtpConsumed(ctx, input.otpChallengeId, 'payee_change');
  } else if (!(a.kind === 'user' && (a.partnerId === input.ownerPartnerId || a.roles.includes('network_admin')))) throw new ForbiddenError();

  const owner = input.ownerPartyId
    ? await ctx.db.one<{ name: string }>('select name from insure.parties where id = $1', [input.ownerPartyId])
    : await ctx.db.one<{ name: string }>('select name from insure.partners where id = $1', [input.ownerPartnerId]);
  const t = await thresholds(ctx);
  const minScore = t.body.nameMatchMinScore ?? 80;
  const pd = pennyDrop({ accountNo: digits, ifsc: input.ifsc, expectedName: owner.name, bankName: input.bankName });
  const fp = accountFingerprint(digits, input.ifsc);
  const previous = await ctx.db.maybe<{ id: string }>(
    `select id from insure.payee_accounts where ${input.ownerPartyId ? 'owner_party_id' : 'owner_partner_id'} = $1 and status in ('active','pending_approval') order by created_at desc limit 1`,
    [input.ownerPartyId ?? input.ownerPartnerId]);
  const cooling = previous ? new Date(ctx.now.getTime() + (t.body.coolingOffDays ?? 2) * 86400_000).toISOString() : null;
  const status = pd.score >= minScore ? 'active' : 'pending_approval';
  const row = await ctx.db.one<{ id: string }>(
    `insert into insure.payee_accounts(owner_party_id, owner_partner_id, holder_name, bank_name, ifsc, account_last4, account_fingerprint, name_match_score, penny_drop_ref, verified_at, cooling_off_until, status, prepared_by, created_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning id`,
    [input.ownerPartyId ?? null, input.ownerPartnerId ?? null, pd.nameAtBank, input.bankName, input.ifsc.toUpperCase(), digits.slice(-4), fp, pd.score, pd.ref,
      status === 'active' ? ctx.now.toISOString() : null, cooling, status, a.id, ctx.now.toISOString()]);
  if (status === 'active' && previous) {
    await ctx.db.query("update insure.payee_accounts set status = 'deactivated', deactivated_at = $2 where id = $1", [previous.id, ctx.now.toISOString()]);
  }
  if (status === 'pending_approval') {
    await createTask(ctx, { type: 'payee_approval', title: `Bank name mismatch (${pd.score}%): approve or reject`, recordType: 'payee_account', recordId: row.id, recordRef: `••${digits.slice(-4)}`, queueRole: 'claims_manager', dueAt: new Date(ctx.now.getTime() + 86400_000), priority: 2, payload: { nameAtBank: pd.nameAtBank, expected: owner.name, previousId: previous?.id ?? null } });
  }
  if (input.ownerPartyId) {
    await notifyParty(ctx, { partyId: input.ownerPartyId, template: 'account.bank_changed', vars: { last4: digits.slice(-4), cooling_off: cooling ? new Date(cooling).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) : 'none', status } });
    if (status === 'active') await attachWaitingPayments(ctx, input.ownerPartyId);
  }
  emit(ctx, 'payee.added', { partyId: input.ownerPartyId, partnerIds: [input.ownerPartnerId], recordRef: `••${digits.slice(-4)}` }, { score: pd.score, status, coolingOff: Boolean(cooling) });
  audit(ctx, 'payee.added', 'payee_account', row.id, { last4: digits.slice(-4), score: pd.score, status, coolingOffUntil: cooling, previous: previous?.id ?? null });
  return { id: row.id, status, score: pd.score, nameAtBank: pd.nameAtBank, coolingOffUntil: cooling };
}

/** Manager approves a low name-match account with documents (§6.10 exception). Before/after diff is shown on O5. */
export async function decidePayee(ctx: Ctx, payeeId: string, approve: boolean, note: string) {
  const actor = requireRole(ctx.actor, 'claims_manager');
  if (note.trim().length < 10) throw new DomainError('invalid', 'Record the documents you checked');
  const p = await ctx.db.one<{ prepared_by: string; status: string; owner_party_id: string | null; owner_partner_id: string | null }>(
    'select prepared_by, status, owner_party_id, owner_partner_id from insure.payee_accounts where id = $1 for update', [payeeId]);
  if (p.status !== 'pending_approval') throw new DomainError('state', 'Already decided');
  assertMakerChecker(p.prepared_by, actor, 'bank account');
  if (approve) {
    await ctx.db.query(
      `update insure.payee_accounts set status = 'deactivated', deactivated_at = $3 where id <> $1 and status = 'active' and (owner_party_id = $2 or owner_partner_id = $4)`,
      [payeeId, p.owner_party_id, ctx.now.toISOString(), p.owner_partner_id]);
  }
  await ctx.db.query('update insure.payee_accounts set status = $2, approved_by = $3, verified_at = case when $2 = \'active\' then $4::timestamptz else verified_at end where id = $1',
    [payeeId, approve ? 'active' : 'rejected', actor.id, ctx.now.toISOString()]);
  await completeTasks(ctx, payeeId, ['payee_approval']);
  if (approve && p.owner_party_id) await attachWaitingPayments(ctx, p.owner_party_id);
  audit(ctx, approve ? 'payee.approved' : 'payee.rejected', 'payee_account', payeeId, {}, note);
}

/** After a customer adds a verified account, approved claims that were waiting for bank details get their payment. */
async function attachWaitingPayments(ctx: Ctx, partyId: string) {
  const waiting = await ctx.db.query<{ id: string }>(
    `select c.id from insure.claims c join insure.policies p on p.id = c.policy_id where p.party_id = $1 and c.status in ('approved','partly_approved','payment_failed')
       and not exists (select 1 from insure.payments x where x.claim_id = c.id and x.status in ('awaiting_release','instructed','confirmed'))`, [partyId]);
  for (const w of waiting) {
    const claim = await loadClaim(ctx, w.id);
    const bal = await balances(ctx, w.id);
    if ((bal.payable ?? 0) > 0) await createSettlementPayment(ctx, claim, bal.payable ?? 0, 'pending-bank-details', { supplementary: claim.status === 'payment_failed' });
    await completeTasks(ctx, w.id, ['payee_missing']);
  }
}

export function canSeeFinance(actor: Actor) {
  return actor.kind === 'user' && actor.roles.some((r) => ['finance_officer', 'claims_manager', 'compliance_auditor'].includes(r));
}
