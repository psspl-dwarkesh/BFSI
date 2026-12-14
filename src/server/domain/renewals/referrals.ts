// Underwriting referrals on renewals (§7.5, O underwriting): the renewal rules refer a renewal they cannot price on
// their own (raiseReferral in common.ts); an underwriter then accepts it, accepts it with a premium loading, or
// declines it. Rules only ever refer. A loading or a decline is an adverse outcome, so it needs the named underwriter,
// a permitted reason code and a note (never the customer's claims, §12.1), and the decline letter carries the
// complaint and porting routes.

import type { Ctx } from '../../db.ts';
import { DomainError, NotFoundError, audit, emit } from '../../db.ts';
import { requireRole } from '../../policy.ts';
import { buildQuote } from '../../engines/quote.ts';
import { notifyParty } from '../notify.ts';
import { completeTasks, createTask } from '../tasks.ts';
import { assertRenewalAccess, customerName, latestQuote, loadRenewal, moveRenewal, refs, renewalLink, trySavepoint } from './common.ts';
import { engineInput, requote } from './quotes.ts';
import { DECLINE_REASON_CODES, LOADING_REASON_CODES, validateUnderwritingReason } from './rules.ts';
import { money } from './support.ts';
import { TPL } from './templates.ts';

export type ReferralOutcome = 'accepted' | 'accepted_with_loading' | 'declined';

/** Reason codes an underwriter may cite, for the decision form. */
export function referralReasonCodes(kind: 'decline' | 'loading', line: 'health' | 'motor', isGroup: boolean) {
  const list = kind === 'decline' ? DECLINE_REASON_CODES : LOADING_REASON_CODES;
  return Object.entries(list).filter(([, d]) => d.lines.includes(line) && (!d.groupOnly || isGroup)).map(([code, d]) => ({ code, label: d.label }));
}

export async function decideReferral(ctx: Ctx, referralId: string, input: { outcome: ReferralOutcome; loadingPercent?: number; reasonCodes: string[]; note: string }) {
  const actor = requireRole(ctx.actor, 'underwriter');
  const ref = await ctx.db.maybe<{ id: string; renewal_id: string; status: string; reasons: unknown }>(
    'select id, renewal_id, status, reasons from insure.underwriting_referrals where id = $1 for update', [referralId]);
  if (!ref) throw new NotFoundError('Referral not found.');
  if (ref.status !== 'open') throw new DomainError('state', 'This referral was already decided.');
  const r = await loadRenewal(ctx, ref.renewal_id, { lock: true });
  await assertRenewalAccess(ctx, r, 'view'); // the underwriter's lines, regions and declared conflicts

  const note = input.note.trim();
  const codes = input.outcome === 'accepted' ? [] : [...new Set(input.reasonCodes.map((c) => c.trim()).filter(Boolean))];
  if (input.outcome === 'accepted') {
    if (note.length < 15) throw new DomainError('invalid', 'Record why you accepted it, in at least a sentence.');
  } else {
    const problem = validateUnderwritingReason(input.outcome === 'declined' ? 'decline' : 'loading', r.line, r.is_group, codes, note);
    if (problem) throw new DomainError('invalid', problem);
  }
  const loading = input.outcome === 'accepted_with_loading' ? Math.round(input.loadingPercent ?? 0) : null;
  if (loading !== null && (loading < 1 || loading > 100)) throw new DomainError('invalid', 'Enter a loading between 1% and 100%.');
  if (input.outcome === 'declined' && r.status !== 'referred') throw new DomainError('state', 'Only a renewal waiting on underwriting can be declined.');

  // The underwriter accepts the renewal as it stands, so the reasons the rules would refer it for today are reviewed too.
  const prior = Array.isArray(ref.reasons) ? (ref.reasons as unknown[]) : [];
  let reviewed: unknown[] = prior;
  if (input.outcome !== 'declined') {
    // A pricing problem must not block the underwriter's decision; the quote is retried below in the same way.
    const current = await trySavepoint(ctx, async () => buildQuote((await engineInput(ctx, r, {})).input).referralReasons);
    if (current.ok) reviewed = [...prior, ...current.value.filter((x) => !prior.includes(x))];
  }
  await ctx.db.query(
    'update insure.underwriting_referrals set status = $2, loading_percent = $3, decided_by = $4, decided_at = $5, note = $6, reasons = $7 where id = $1',
    [referralId, input.outcome, loading, actor.id, ctx.now.toISOString(), codes.length ? `${codes.join(', ')}: ${note}` : note, JSON.stringify(reviewed)]);
  await completeTasks(ctx, r.id, ['underwriting_referral']);
  emit(ctx, 'renewal.referral.decided', refs(r), { referralId, outcome: input.outcome, loadingPercent: loading, reasonCodes: codes, by: actor.name });
  audit(ctx, 'renewal.referral.decided', 'renewal', r.renewal_no, { referralId, outcome: input.outcome, loadingPercent: loading, reasonCodes: codes }, note);

  if (input.outcome === 'declined') {
    await moveRenewal(ctx, r, 'declined', `Declined by ${actor.name} (${codes.join(', ')})`);
    await notifyParty(ctx, { partyId: r.party_id, template: TPL.declined, renewalId: r.id, recordRef: r.renewal_no,
      vars: { name: customerName(r), policy_no: r.policy_no, reason: note, link: renewalLink(r) } });
    return { outcome: input.outcome };
  }

  const cur = r.status === 'referred' ? await moveRenewal(ctx, r, 'in_progress', `Underwriting accepted by ${actor.name}${loading ? ` with a ${loading}% loading` : ''}`) : r;
  const priced = await trySavepoint(ctx, () => requote(ctx, cur, {}, `Underwriter ${actor.name} accepted${loading ? ` with a ${loading}% loading` : ''}`));
  const quote = priced.ok ? priced.value.quote : await latestQuote(ctx, r.id);
  if (quote) {
    await notifyParty(ctx, { partyId: r.party_id, template: TPL.referralAccepted, renewalId: r.id, recordRef: r.renewal_no,
      vars: { name: customerName(r), renewal_no: r.renewal_no, premium: money(quote.total_paise), link: renewalLink(r) } });
  } else {
    await createTask(ctx, { type: 'renewal_quote', title: `Send the renewal quote for ${r.renewal_no} after underwriting`, recordType: 'renewal', recordId: r.id, recordRef: r.renewal_no,
      queueRole: 'renewal_ops', dueAt: new Date(ctx.now.getTime() + 86_400_000), priority: 2 });
  }
  return { outcome: input.outcome, quoted: priced.ok };
}
