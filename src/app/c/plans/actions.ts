'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { command } from '@/server/command';
import {
  cancelProposal, payProposal, refreshQuote, requoteProposal, retryIssuance, startProposal, submitDeclarations,
} from '@/server/domain/sales/proposals';
import type { Declarations } from '@/server/domain/sales/underwriting';
import { requirePortal } from '@/server/portal';
import type { ActionState } from './copy';

// Every action resolves the signed-in customer here; the domain functions check again that the actor is a
// policyholder and that the application belongs to them (someone else's reads as not found).

const proposalNo = z.string().trim().regex(/^PRP-\d{1,12}$/);
const planCode = z.string().trim().regex(/^[A-Z0-9-]{2,40}$/);
const paise = z.coerce.number().int().min(0).max(1_000_000_000_00);
const addOnCode = z.string().regex(/^[a-z0-9_]{2,40}$/);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const text = (max: number) => z.string().trim().min(2).max(max);
const yesNo = z.enum(['yes', 'no']);

const optionFields = z.object({
  sumInsuredPaise: paise.nullable(),
  deductiblePaise: paise,
  addOns: z.array(addOnCode).max(12),
});

function options(form: FormData) {
  const si = form.get('sumInsuredPaise');
  return optionFields.safeParse({
    sumInsuredPaise: si === null || si === '' ? null : si,
    deductiblePaise: form.get('deductiblePaise') ?? 0,
    addOns: form.getAll('addOns'),
  });
}

const memberFields = z.object({
  name: text(80),
  relation: z.enum(['self', 'spouse', 'son', 'daughter', 'father', 'mother']),
  dob: day,
  gender: z.enum(['female', 'male', 'other']).nullable(),
});

const vehicleFields = z.object({
  regNo: z.string().trim().min(4).max(14),
  make: text(40),
  model: text(40),
  manufactureYear: z.coerce.number().int().min(1980).max(2100),
  cc: z.coerce.number().int().min(1).max(20000),
  exShowroomRupees: z.coerce.number().int().min(0).max(10_00_00_000),
  previousNcbPercent: z.coerce.number().int().refine((n) => [0, 20, 25, 35, 45, 50].includes(n)),
  claimedLastYear: yesNo,
  previousPolicyEnd: day.nullable(),
  financier: z.string().trim().max(80).nullable(),
});

const nomineeFields = z.object({ name: text(80), relation: z.enum(['spouse', 'son', 'daughter', 'father', 'mother', 'brother', 'sister', 'other']) });

const blank = (v: FormDataEntryValue | null) => (v === null || (typeof v === 'string' && v.trim() === '') ? null : v);

function refresh(no?: string) {
  revalidatePath('/c/plans');
  if (no) revalidatePath(`/c/plans/apply/${no}`);
}

/** Starts an application with its first quote, then opens it. */
export async function startAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requirePortal('customer');
  const base = z.object({ planCode, line: z.enum(['health', 'motor']), key: z.uuid() }).safeParse({
    planCode: form.get('planCode'), line: form.get('line'), key: form.get('key'),
  });
  const opts = options(form);
  if (!base.success || !opts.success) return { ok: false, message: null, code: 'input', key: randomUUID() };

  let members: z.infer<typeof memberFields>[] | undefined;
  let vehicle: (Omit<z.infer<typeof vehicleFields>, 'exShowroomRupees' | 'claimedLastYear'> & { exShowroomPaise: number; claimedLastYear: boolean }) | null = null;
  if (base.data.line === 'health') {
    const names = form.getAll('memberName'), relations = form.getAll('memberRelation'), dobs = form.getAll('memberDob'), genders = form.getAll('memberGender');
    const parsed = z.array(memberFields).min(1).max(8).safeParse(names.map((name, i) => ({ name, relation: relations[i], dob: dobs[i], gender: blank(genders[i] ?? null) })));
    if (!parsed.success) return { ok: false, message: null, code: 'input', key: randomUUID() };
    members = parsed.data;
  } else {
    const parsed = vehicleFields.safeParse({
      regNo: form.get('regNo'), make: form.get('make'), model: form.get('model'), manufactureYear: form.get('manufactureYear'), cc: form.get('cc'),
      exShowroomRupees: blank(form.get('exShowroomRupees')) ?? 0, previousNcbPercent: form.get('previousNcbPercent') ?? 0, claimedLastYear: form.get('claimedLastYear') ?? 'no',
      previousPolicyEnd: blank(form.get('previousPolicyEnd')), financier: blank(form.get('financier')),
    });
    if (!parsed.success) return { ok: false, message: null, code: 'input', key: randomUUID() };
    const { exShowroomRupees, claimedLastYear, ...rest } = parsed.data;
    vehicle = { ...rest, exShowroomPaise: exShowroomRupees * 100, claimedLastYear: claimedLastYear === 'yes' };
  }
  const nomineeName = blank(form.get('nomineeName'));
  let nominee: z.infer<typeof nomineeFields> | null = null;
  if (nomineeName) {
    const parsed = nomineeFields.safeParse({ name: nomineeName, relation: form.get('nomineeRelation') });
    if (!parsed.success) return { ok: false, message: null, code: 'input', key: randomUUID() };
    nominee = parsed.data;
  }

  const result = await command('sales.start', (ctx) => startProposal(ctx, {
    planCode: base.data.planCode, options: opts.data, members, vehicle, nominee, key: base.data.key,
  }), { actor });
  if (!result.ok) return { ok: false, message: result.error, code: result.code, key: randomUUID() };
  refresh();
  redirect(`/c/plans/apply/${result.data.proposalNo}`);
}

/** A new quote with changed choices. Changing choices after the answers asks for the answers again. */
export async function requoteAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requirePortal('customer');
  const no = proposalNo.safeParse(form.get('proposalNo'));
  const opts = options(form);
  if (!no.success || !opts.success) return { ok: false, message: null, code: 'input' };
  const result = await command('sales.requote', (ctx) => requoteProposal(ctx, no.data, opts.data), { actor });
  if (!result.ok) return { ok: false, message: result.error, code: result.code };
  refresh(no.data);
  return { ok: true, message: 'updated' };
}

/** Today's price when the quote has expired: same choices, new validity. */
export async function refreshAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requirePortal('customer');
  const no = proposalNo.safeParse(form.get('proposalNo'));
  if (!no.success) return { ok: false, message: null, code: 'input' };
  const result = await command('sales.refresh_quote', (ctx) => refreshQuote(ctx, no.data), { actor });
  if (!result.ok) return { ok: false, message: result.error, code: result.code };
  refresh(no.data);
  return { ok: true, message: 'refreshed' };
}

/** The answers and consent. Accepted goes straight to payment; referred stays on the application with the reasons. */
export async function declareAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requirePortal('customer');
  const base = z.object({ proposalNo, quoteId: z.uuid(), line: z.enum(['health', 'motor']) }).safeParse({
    proposalNo: form.get('proposalNo'), quoteId: form.get('quoteId'), line: form.get('line'),
  });
  if (!base.success) return { ok: false, message: null, code: 'input' };
  let declarations: Declarations;
  if (base.data.line === 'health') {
    const answers = z.object({ conditions: yesNo, hospitalised: yesNo, medicines: yesNo, tobacco: yesNo }).safeParse({
      conditions: form.get('conditions'), hospitalised: form.get('hospitalised'), medicines: form.get('medicines'), tobacco: form.get('tobacco'),
    });
    if (!answers.success) return { ok: false, message: null, code: 'input' };
    const anyYes = answers.data.conditions === 'yes' || answers.data.hospitalised === 'yes' || answers.data.medicines === 'yes';
    const memberConditions: Array<{ member: number; text: string }> = [];
    if (anyYes) {
      for (const [field, value] of form.entries()) {
        const m = /^memberCondition_(\d{1,2})$/.exec(field);
        if (!m || typeof value !== 'string' || !value.trim()) continue;
        memberConditions.push({ member: Number(m[1]), text: value.trim().slice(0, 500) });
      }
    }
    declarations = { line: 'health', health: { ...answers.data, memberConditions } };
  } else {
    const answers = z.object({ privateUse: yesNo, existingDamage: yesNo }).safeParse({ privateUse: form.get('privateUse'), existingDamage: form.get('existingDamage') });
    if (!answers.success) return { ok: false, message: null, code: 'input' };
    declarations = { line: 'motor', motor: answers.data };
  }
  const { proposalNo: no, quoteId } = base.data;
  const result = await command('sales.declare', (ctx) => submitDeclarations(ctx, no, {
    quoteId, declarations, truthful: form.get('truthful') === 'on', dataUse: form.get('dataUse') === 'on', cisAcknowledged: form.get('cis') === 'on',
  }), { actor });
  if (!result.ok) return { ok: false, message: result.error, code: result.code };
  refresh(no);
  if (result.data.outcome === 'accepted') redirect(`/c/plans/apply/${no}/pay`);
  return { ok: true, message: 'referred' };
}

const payFields = z.object({ proposalNo, quoteId: z.uuid(), method: z.enum(['upi', 'card', 'netbanking']), key: z.uuid() });

/** One payment attempt against the quote the customer saw. A decline comes back with a fresh key for the retry. */
export async function payAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requirePortal('customer');
  const parsed = payFields.safeParse({ proposalNo: form.get('proposalNo'), quoteId: form.get('quoteId'), method: form.get('method'), key: form.get('key') });
  if (!parsed.success) return { ok: false, message: null, code: 'input', key: randomUUID() };
  const { proposalNo: no, quoteId, method, key } = parsed.data;
  const result = await command('sales.pay', (ctx) => payProposal(ctx, no, { quoteId, method, key }), { actor });
  if (!result.ok) return { ok: false, message: result.error, code: result.code, key: randomUUID() };
  refresh(no);
  revalidatePath('/c/policies');
  revalidatePath('/c/payments');
  if (!result.data.ok) return { ok: false, message: result.data.reason, code: 'payment_failed', key: randomUUID() };
  redirect(`/c/plans/apply/${no}/done`);
}

/** The customer withdraws an application they have not paid for. */
export async function cancelAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requirePortal('customer');
  const no = proposalNo.safeParse(form.get('proposalNo'));
  if (!no.success) return { ok: false, message: null, code: 'input' };
  if (form.get('confirm') !== 'on') return { ok: false, message: null, code: 'confirm_cancel' };
  const result = await command('sales.cancel', (ctx) => cancelProposal(ctx, no.data), { actor });
  if (!result.ok) return { ok: false, message: result.error, code: result.code };
  refresh(no.data);
  redirect('/c/plans');
}

/** Paid but not yet issued: try issuing the policy again. */
export async function retryIssuanceAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requirePortal('customer');
  const no = proposalNo.safeParse(form.get('proposalNo'));
  if (!no.success) return { ok: false, message: null, code: 'input' };
  const result = await command('sales.retry_issuance', (ctx) => retryIssuance(ctx, no.data), { actor });
  if (!result.ok) return { ok: false, message: result.error, code: result.code };
  refresh(no.data);
  revalidatePath('/c/policies');
  return { ok: true, message: result.data.policyNo ? 'issued' : 'pending' };
}
