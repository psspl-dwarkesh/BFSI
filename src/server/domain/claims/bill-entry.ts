// Entering itemised hospital bill lines: the hospital at discharge, the customer for a reimbursement, a processor
// who enters, corrects or confirms them. Lines live at claims.draft_data.billLines with a source per line; every
// save is audited, and a processor's correction records the line-level before and after.

import type { Ctx, Db } from '../../db.ts';
import { ConflictError, DomainError, ForbiddenError, asActor, audit, emit } from '../../db.ts';
import { hasRole, systemActor } from '../../core/types.ts';
import { assertNotConflicted, requireRole } from '../../policy.ts';
import { completeTasks, createTask } from '../tasks.ts';
import { loadClaim, type ClaimRow } from './common.ts';
import { adjudicateBill } from './pipeline.ts';
import {
  billMismatches, checkBillLines, linesTotal, mergeProcessorLines, readBreakup, rupeesToPaise, stpBillCondition, toEngineLines, toEnteredLines,
  type BillBreakup, type BillLineInput, type BillLineSource, type BillMismatch, type EnteredBillLine,
} from './bill-lines.ts';

/** Statuses in which bill lines may still change: before any decision of record. */
export const BILL_EDITABLE_STATUSES = ['registered', 'documents_pending', 'under_validation', 'under_assessment', 'reopened'] as const;
export const BILL_PROCESSOR_ROLES = ['claims_processor', 'senior_processor', 'claims_manager', 'medical_officer'] as const;

function assertEditable(claim: ClaimRow) {
  if (claim.line !== 'health') throw new DomainError('invalid', { en: 'Bill lines apply to health claims', hi: 'बिल का ब्यौरा केवल हेल्थ क्लेम पर लागू होता है।' });
  if (!(BILL_EDITABLE_STATUSES as readonly string[]).includes(claim.status)) throw new DomainError('state', { en: 'This claim already has a decision. Bill lines can no longer change.', hi: 'इस क्लेम पर निर्णय हो चुका है। अब बिल की पंक्तियाँ नहीं बदल सकतीं।' });
}

function assertRevision(existing: BillBreakup | null, expected: number | null | undefined) {
  if (expected === undefined || expected === null) return;
  if ((existing?.revision ?? 0) !== expected) throw new ConflictError({ en: 'Someone else saved these bill lines a moment ago. Reload to see the latest lines.', hi: 'अभी-अभी किसी और ने बिल की पंक्तियाँ सहेजी हैं। नई पंक्तियाँ देखने के लिए पेज फिर से लोड करें।' });
}

async function storeBreakup(ctx: Ctx, claimId: string, breakup: BillBreakup) {
  await ctx.db.query("update insure.claims set draft_data = draft_data || jsonb_build_object('billLines', $2::jsonb), updated_at = $3 where id = $1",
    [claimId, JSON.stringify(breakup), ctx.now.toISOString()]);
}

function newBreakup(ctx: Ctx, role: BillLineSource, lines: EnteredBillLine[], billTotalPaise: number, previous: BillBreakup | null, confirmed: boolean): BillBreakup {
  const name = ctx.actor.name;
  return {
    lines, billTotalPaise, revision: (previous?.revision ?? 0) + 1,
    enteredBy: ctx.actor.id, enteredByName: name, enteredByRole: role, enteredAt: ctx.now.toISOString(),
    confirmedBy: confirmed ? ctx.actor.id : null, confirmedByName: confirmed ? name : null, confirmedAt: confirmed ? ctx.now.toISOString() : null,
  };
}

/** The total read from the latest final hospital bill on file, when the extraction found one. */
export async function finalBillTotalPaise(db: Db, claimId: string): Promise<number | null> {
  const doc = await db.maybe<{ extraction: { fields?: Array<{ key: string; value: string }> } }>(
    "select extraction from insure.claim_documents where claim_id = $1 and checklist_code = 'final_bill' and state not in ('superseded','rejected_infected') order by version desc limit 1", [claimId]);
  const raw = doc?.extraction?.fields?.find((f) => f.key === 'total')?.value;
  return raw ? rupeesToPaise(raw) : null;
}

/** The figure the lines are checked against for a cashless discharge: the final bill the hospital submitted. */
async function dischargeBillPaise(db: Db, claimId: string): Promise<number | null> {
  const r = await db.maybe<{ estimate_paise: number }>("select estimate_paise from insure.preauth_requests where claim_id = $1 and kind = 'discharge' order by requested_at desc limit 1", [claimId]);
  return r ? Number(r.estimate_paise) : null;
}

/** Everything the bill-line screens and the pipeline need to judge the lines. */
export async function billLineFacts(db: Db, claim: Pick<ClaimRow, 'id' | 'claim_type' | 'claimed_paise' | 'draft_data'>): Promise<{
  breakup: BillBreakup | null; totalPaise: number; claimedPaise: number | null; finalBillPaise: number | null; mismatches: BillMismatch[]; stp: ReturnType<typeof stpBillCondition>;
}> {
  const breakup = readBreakup(claim.draft_data);
  const finalBill = claim.claim_type === 'cashless' ? await dischargeBillPaise(db, claim.id) : await finalBillTotalPaise(db, claim.id);
  const totalPaise = breakup ? linesTotal(breakup.lines) : 0;
  const mismatches = breakup && breakup.lines.length ? billMismatches(totalPaise, { claimedPaise: claim.claimed_paise, finalBillPaise: finalBill }) : [];
  return { breakup, totalPaise, claimedPaise: claim.claimed_paise, finalBillPaise: finalBill, mismatches, stp: stpBillCondition(breakup) };
}

/**
 * Re-runs line adjudication after the lines change, so the processor's grid matches the lines. Reimbursement
 * claims under review get a fresh bill assessment; a cashless claim with an open discharge request gets a fresh
 * settlement sheet. Nothing is decided here.
 */
export const BILL_ACTOR = systemActor('rule:BILL-LINES@2026.12', 'Bill line adjudication');

async function refreshAssessment(outer: Ctx, claimId: string) {
  return asActor(outer, BILL_ACTOR, (ctx) => refreshAs(ctx, claimId));
}

async function refreshAs(ctx: Ctx, claimId: string) {
  const claim = await loadClaim(ctx, claimId);
  const breakup = readBreakup(claim.draft_data);
  if (!breakup?.lines.length) return;
  const draft = claim.draft_data;
  const opts = { roomCategory: String(draft.roomCategory ?? 'single_private'), roomRentPerDayPaise: Number(draft.roomRentPerDayPaise ?? 0), diagnosis: String(draft.diagnosis ?? '') };
  if (claim.claim_type === 'reimbursement' && ['under_validation', 'under_assessment'].includes(claim.status)) {
    await adjudicateBill(ctx, claim, toEngineLines(breakup), { ...opts, kind: 'bill' });
  } else if (claim.claim_type === 'cashless') {
    const open = await ctx.db.maybe<{ diagnosis: string }>("select diagnosis from insure.preauth_requests where claim_id = $1 and kind = 'discharge' and status in ('requested','referred','queried') order by requested_at desc limit 1", [claim.id]);
    if (open) await adjudicateBill(ctx, claim, toEngineLines(breakup), { ...opts, diagnosis: open.diagnosis, kind: 'settlement' });
  }
}

/** The hospital desk's itemised final bill, saved with the discharge request. Checked to the bill total exactly. */
export async function saveHospitalBillLines(ctx: Ctx, claim: ClaimRow, lines: BillLineInput[], billTotalPaise: number) {
  const check = checkBillLines(lines, billTotalPaise);
  if (!check.ok) throw new DomainError('invalid', { en: check.errors[0], hi: check.errorsHi[0] });
  const previous = readBreakup(claim.draft_data);
  const breakup = newBreakup(ctx, 'hospital', toEnteredLines(lines, 'hospital'), billTotalPaise, previous, false);
  await storeBreakup(ctx, claim.id, breakup);
  audit(ctx, 'claim.bill_lines.entered', 'claim', claim.claim_no, { source: 'hospital', lines: breakup.lines.length, totalPaise: check.totalPaise, revision: breakup.revision });
  emit(ctx, 'claim.bill_lines.entered', { claimId: claim.id, recordRef: claim.claim_no, partyId: claim.party_id, partnerIds: [claim.hospital_id] }, { source: 'hospital', lines: breakup.lines.length, total: check.totalPaise });
  return breakup;
}

/** Customer bill break-up for a reimbursement claim. Optional, encouraged; a processor confirms it. */
export async function saveCustomerBillLines(ctx: Ctx, claimId: string, input: { lines: BillLineInput[]; billTotalPaise: number; expectedRevision?: number | null }) {
  const claim = await loadClaim(ctx, claimId, { lock: true });
  const a = ctx.actor;
  if (a.kind !== 'user' || !hasRole(a, 'policyholder', 'member_delegate') || a.partyId !== claim.party_id) throw new ForbiddenError({ en: 'This claim is not on your account', hi: 'यह क्लेम आपके खाते में नहीं है।' });
  if (claim.claim_type !== 'reimbursement') throw new DomainError('invalid', { en: 'The bill break-up is for hospital reimbursement claims', hi: 'बिल का ब्यौरा अस्पताल खर्च की प्रतिपूर्ति वाले क्लेम के लिए है।' });
  assertEditable(claim);
  const previous = readBreakup(claim.draft_data);
  assertRevision(previous, input.expectedRevision);
  if (previous?.confirmedBy) throw new DomainError('state', { en: 'Our team has already checked your bill lines. If something is wrong, raise a complaint or message us.', hi: 'हमारी टीम आपकी बिल की पंक्तियाँ पहले ही जाँच चुकी है। कुछ गलत हो तो शिकायत दर्ज करें या हमें संदेश भेजें।' });
  const check = checkBillLines(input.lines, input.billTotalPaise);
  if (!check.ok) throw new DomainError('invalid', { en: check.errors[0], hi: check.errorsHi[0] });
  const breakup = newBreakup(ctx, 'customer', toEnteredLines(input.lines, 'customer'), input.billTotalPaise, previous, false);
  await storeBreakup(ctx, claim.id, breakup);
  if (claim.claimed_paise == null) {
    await ctx.db.query('update insure.claims set claimed_paise = $2 where id = $1 and claimed_paise is null', [claim.id, input.billTotalPaise]);
  }
  audit(ctx, previous ? 'claim.bill_lines.updated' : 'claim.bill_lines.entered', 'claim', claim.claim_no, {
    source: 'customer', lines: breakup.lines.length, totalPaise: check.totalPaise, revision: breakup.revision,
    previousTotalPaise: previous ? linesTotal(previous.lines) : null,
  });
  emit(ctx, 'claim.bill_lines.entered', { claimId: claim.id, recordRef: claim.claim_no, partyId: claim.party_id }, { source: 'customer', lines: breakup.lines.length, total: check.totalPaise });
  await refreshAssessment(ctx, claim.id);
  if (claim.status === 'under_assessment') {
    await createTask(ctx, {
      type: 'enter_bill_lines', title: `Confirm the customer's bill lines on ${claim.claim_no}`, recordType: 'claim', recordId: claim.id, recordRef: claim.claim_no,
      assigneeId: claim.assigned_to, queueRole: claim.assigned_to ? null : 'claims_processor', dueAt: claim.sla_due_at ? new Date(claim.sla_due_at) : null, priority: 3,
    });
  }
  return { revision: breakup.revision, totalPaise: check.totalPaise };
}

/**
 * A processor enters, corrects or confirms the lines. Saving confirms the whole set. Lines kept unchanged keep their
 * source; edited and new lines become the processor's. A correction over earlier lines needs a reason.
 */
export async function saveProcessorBillLines(ctx: Ctx, claimId: string, input: { lines: BillLineInput[]; billTotalPaise: number; note?: string; expectedRevision?: number | null }) {
  const actor = requireRole(ctx.actor, ...BILL_PROCESSOR_ROLES);
  const claim = await loadClaim(ctx, claimId, { lock: true });
  assertNotConflicted(actor, claim.party_id);
  assertEditable(claim);
  const previous = readBreakup(claim.draft_data);
  assertRevision(previous, input.expectedRevision);
  const check = checkBillLines(input.lines, input.billTotalPaise);
  if (!check.ok) throw new DomainError('invalid', { en: check.errors[0], hi: check.errorsHi[0] });
  const { lines, changes } = mergeProcessorLines(previous?.lines ?? [], input.lines);
  const note = input.note?.trim() ?? '';
  const corrected = Boolean(previous?.lines.length) && (changes.length > 0 || previous!.billTotalPaise !== input.billTotalPaise);
  if (corrected && note.length < 5) throw new DomainError('invalid', 'Say why you changed the lines. The reason is kept with the audit trail.');
  const breakup = newBreakup(ctx, 'processor', lines, input.billTotalPaise, previous, true);
  await storeBreakup(ctx, claim.id, breakup);
  const action = !previous?.lines.length ? 'claim.bill_lines.entered' : corrected ? 'claim.bill_lines.corrected' : 'claim.bill_lines.confirmed';
  audit(ctx, action, 'claim', claim.claim_no, {
    source: 'processor', revision: breakup.revision, totalPaise: check.totalPaise,
    billTotal: { before: previous?.billTotalPaise ?? null, after: input.billTotalPaise },
    changes: changes.map((c) => ({
      kind: c.kind, lineNo: c.lineNo,
      before: c.kind === 'added' ? null : { category: c.before.category, description: c.before.description, days: c.before.days, quantity: c.before.quantity, amountPaise: c.before.amountPaise, source: c.before.source },
      after: c.kind === 'removed' ? null : { category: c.after.category, description: c.after.description, days: c.after.days, quantity: c.after.quantity, amountPaise: c.after.amountPaise },
    })),
  }, note || null);
  emit(ctx, 'claim.bill_lines.confirmed', { claimId: claim.id, recordRef: claim.claim_no, partyId: claim.party_id, partnerIds: [claim.hospital_id] }, { by: actor.name, changes: changes.length, total: check.totalPaise });
  await completeTasks(ctx, claim.id, ['enter_bill_lines']);
  await refreshAssessment(ctx, claim.id);
  return { revision: breakup.revision, changes: changes.length, totalPaise: check.totalPaise };
}

/** Read for the bill-line screens (customer, processor): the lines, their checks and whether they may change. */
export async function billView(db: Db, claimNo: string, opts: { partyId?: string } = {}) {
  const claim = await db.maybe<Pick<ClaimRow, 'id' | 'claim_no' | 'line' | 'claim_type' | 'status' | 'claimed_paise' | 'draft_data'> & { has_final_bill: boolean }>(
    `select c.id, c.claim_no, c.line, c.claim_type, c.status, c.claimed_paise, c.draft_data,
            exists (select 1 from insure.claim_documents d where d.claim_id = c.id and d.checklist_code = 'final_bill' and d.state not in ('superseded','rejected_infected')) as has_final_bill
       from insure.claims c join insure.policies p on p.id = c.policy_id
      where c.claim_no = $1${opts.partyId ? ' and p.party_id = $2' : ''}`, opts.partyId ? [claimNo, opts.partyId] : [claimNo]);
  if (!claim || claim.line !== 'health') return null;
  const facts = await billLineFacts(db, claim);
  const editable = (BILL_EDITABLE_STATUSES as readonly string[]).includes(claim.status);
  return {
    claimId: claim.id, claimNo: claim.claim_no, claimType: claim.claim_type, status: claim.status, hasFinalBill: claim.has_final_bill,
    editable, customerCanEdit: editable && claim.claim_type === 'reimbursement' && !facts.breakup?.confirmedBy,
    ...facts,
  };
}

export type BillView = NonNullable<Awaited<ReturnType<typeof billView>>>;
