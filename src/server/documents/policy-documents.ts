// Policy documents (§7.11 REN-11 policy issuance): the policy schedule, the premium receipt and, for health cover, the
// premium certificate for Section 80D. Built on request from the issued records, so a document always shows what the
// policy says now. Nothing here is stored; the PDF is the record rendered.

import type { Db } from '../db.ts';
import { ADD_ON_LABELS, addOnEffect } from '../engines/product-rules.ts';
import { PdfWriter, day, rupees } from './pdf-kit.ts';

export type PolicyDocumentKind = 'schedule' | 'receipt' | 'tax-certificate';

const ISSUER = 'Abhaya Insurance';
const FOOTER = 'This document is generated electronically from the policy records of Abhaya Insurance and does not need a signature. '
  + 'Read it with the policy wording named on the schedule. For help, use the Help section of your Abhaya account.';

type PolicyRow = {
  id: string; policy_no: string; line: 'health' | 'motor'; plan_name: string; product_name: string; status: string;
  period_start: string; period_end: string; first_inception: string; sum_insured_paise: number; cumulative_bonus_paise: number;
  ncb_percent: number; premium_paise: number; premium_mode: string; deductible_paise: number; copay_percent: number;
  wording_version: string; add_ons: string[]; e_card_no: string | null; financier: string | null; risk: Record<string, unknown>;
  issued_at: string; is_group: boolean; group_name: string | null; previous_policy_no: string | null;
  party_name: string; party_no: string; address: string | null; city: string | null; state: string | null; email: string | null; mobile: string | null;
};
type Member = { member_no: string; name: string; relation: string; dob: string; covered_since: string; e_card_no: string | null };
type Nominee = { name: string; relation: string; share_percent: number };
type Payment = { receipt_no: string; amount_paise: number; method: string; gateway_ref: string | null; completed_at: string | null; initiated_at: string; renewal_no: string | null };

export type PolicyDocumentData = { policy: PolicyRow; members: Member[]; nominees: Nominee[]; payment: Payment | null };

/** Everything the documents need for one policy of this party. Null when the policy is not theirs. */
export async function loadPolicyDocumentData(db: Db, partyId: string, policyNo: string): Promise<PolicyDocumentData | null> {
  const policy = await db.maybe<PolicyRow>(
    `select p.id, p.policy_no, p.line, p.plan_name, pr.name as product_name, p.status, p.period_start::text, p.period_end::text, p.first_inception::text,
            p.sum_insured_paise::float8 as sum_insured_paise, p.cumulative_bonus_paise::float8 as cumulative_bonus_paise, p.ncb_percent,
            p.premium_paise::float8 as premium_paise, p.premium_mode, p.deductible_paise::float8 as deductible_paise, p.copay_percent, p.wording_version,
            p.add_ons, p.e_card_no, p.financier, p.risk, p.issued_at::text, p.is_group, p.group_name, prev.policy_no as previous_policy_no,
            py.name as party_name, py.party_no, py.address, py.city, py.state, py.email, py.mobile
       from insure.policies p
       join insure.products pr on pr.code = p.product_code
       join insure.parties py on py.id = p.party_id
       left join insure.policies prev on prev.id = p.previous_policy_id
      where p.policy_no = $1 and p.party_id = $2`, [policyNo, partyId]);
  if (!policy) return null;
  const [members, nominees, payment] = await Promise.all([
    db.query<Member>(
      `select member_no, name, relation, dob::text, covered_since::text, e_card_no from insure.insured_members where policy_id = $1 and active order by member_no`, [policy.id]),
    db.query<Nominee>('select name, relation, share_percent from insure.nominees where policy_id = $1 order by created_at', [policy.id]),
    // The premium that bought this policy: the renewal payment that issued it, else a payment recorded against it.
    db.maybe<Payment>(
      `select pp.receipt_no, pp.amount_paise::float8 as amount_paise, pp.method, pp.gateway_ref, pp.completed_at::text, pp.initiated_at::text, r.renewal_no
         from insure.premium_payments pp left join insure.renewals r on r.id = pp.renewal_id
        where pp.status = 'success' and (r.new_policy_id = $1 or (pp.renewal_id is null and pp.policy_id = $1))
        order by pp.completed_at desc nulls last limit 1`, [policy.id]),
  ]);
  return { policy, members, nominees, payment };
}

/** Which documents exist for this policy. A receipt needs a recorded payment; the 80D certificate is for health cover. */
export function availableDocuments(data: PolicyDocumentData): PolicyDocumentKind[] {
  const out: PolicyDocumentKind[] = ['schedule'];
  if (data.payment) out.push('receipt');
  if (data.policy.line === 'health') out.push('tax-certificate');
  return out;
}

const RELATION: Record<string, string> = { self: 'Self', spouse: 'Spouse', son: 'Son', daughter: 'Daughter', father: 'Father', mother: 'Mother', child: 'Child', parent: 'Parent' };
const METHOD: Record<string, string> = { upi: 'UPI', card: 'Card', netbanking: 'Net banking', wallet: 'Wallet', mandate: 'Auto-debit mandate (UPI AutoPay / e-NACH)', invoice: 'Invoice', instalment: 'Instalment' };
const MODE: Record<string, string> = { annual: 'Annual', half_yearly: 'Half-yearly', quarterly: 'Quarterly', monthly: 'Monthly' };
const STATUS: Record<string, string> = { active: 'In force', grace: 'In grace period', lapsed: 'Lapsed', renewed: 'Renewed', expired: 'Expired', cancelled: 'Cancelled', ported_out: 'Moved to another insurer' };

const addOnName = (code: string) => ADD_ON_LABELS[code]?.label.en ?? code.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
const relation = (r: string) => RELATION[r] ?? r;
const address = (p: PolicyRow) => [p.address, p.city, p.state].filter(Boolean).join(', ') || '-';
const maskMobile = (m: string | null) => (m ? `${m.slice(0, 3)}••••${m.slice(-3)}`.replace(/•/g, 'x') : '-');

type Breakdown = { basePaise?: number; addOns?: Record<string, number>; ncbPercent?: number; loadingPercent?: number; discountPaise?: number; taxRatePercent?: number; thirdPartyPaise?: number; idvPaise?: number };

/** Premium split into net premium and GST. The stored total includes tax; the rate comes from the issued breakdown. */
function premiumSplit(p: PolicyRow): { taxRate: number; netPaise: number; taxPaise: number } {
  const b = (p.risk?.premium ?? {}) as Breakdown;
  const taxRate = typeof b.taxRatePercent === 'number' ? b.taxRatePercent : p.line === 'health' && !p.is_group ? 0 : 18;
  const netPaise = Math.round(p.premium_paise / (1 + taxRate / 100));
  return { taxRate, netPaise, taxPaise: p.premium_paise - netPaise };
}

/** Indian financial year of a date, "2026-27". */
export function financialYear(iso: string): string {
  const d = new Date(iso);
  const ist = new Date(d.getTime() + 330 * 60_000);
  const y = ist.getUTCFullYear();
  const start = ist.getUTCMonth() >= 3 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

function today(now: Date) {
  return day(now.toISOString());
}

// ------------------------------------------------------------------------------------------------ schedule

export async function renderSchedule(data: PolicyDocumentData, now: Date): Promise<Uint8Array> {
  const p = data.policy;
  const pdf = await PdfWriter.create({ title: 'Policy schedule', reference: p.policy_no, issuedOn: today(now), issuer: ISSUER, footer: FOOTER });

  pdf.heading('Policy');
  pdf.keyValues([
    ['Policy number', p.policy_no], ['Status', STATUS[p.status] ?? p.status],
    ['Product', p.product_name], ['Plan', p.plan_name],
    ['Period of cover', `${day(p.period_start)} to ${day(p.period_end)} (both days inclusive)`], ['Issued on', day(p.issued_at)],
    ['Continuous cover since', day(p.first_inception)], ['Previous policy', p.previous_policy_no ?? '-'],
    ['Premium frequency', MODE[p.premium_mode] ?? p.premium_mode], ['Policy wording', p.wording_version],
    ...(p.is_group && p.group_name ? [['Group', p.group_name] as [string, string]] : []),
  ]);

  pdf.heading(p.line === 'health' ? 'Policyholder' : 'Insured');
  pdf.keyValues([
    ['Name', p.party_name], ['Customer number', p.party_no],
    ['Address', address(p)], ['Mobile', maskMobile(p.mobile)],
    ['Email', p.email ?? '-'], ['Financier', p.financier ?? '-'],
  ]);

  if (p.line === 'health') {
    pdf.heading('Insured members');
    if (data.members.length) {
      pdf.table(
        [{ header: 'Member', width: 0.1 }, { header: 'Name', width: 0.3 }, { header: 'Relation', width: 0.15 }, { header: 'Date of birth', width: 0.17 }, { header: 'Covered since', width: 0.13 }, { header: 'E-card', width: 0.15 }],
        data.members.map((m) => [m.member_no, m.name, relation(m.relation), day(m.dob), day(m.covered_since), m.e_card_no ?? '-']),
      );
    } else pdf.paragraph('Members as recorded on the policy.', { muted: true });

    pdf.heading('Cover');
    pdf.keyValues([
      ['Sum insured', rupees(p.sum_insured_paise)], ['Cumulative bonus', rupees(p.cumulative_bonus_paise)],
      ['Total cover this year', rupees(p.sum_insured_paise + p.cumulative_bonus_paise)], ['Deductible', p.deductible_paise ? rupees(p.deductible_paise) : 'None'],
      ['Co-payment', p.copay_percent ? `${p.copay_percent}% of each admissible claim` : 'None'], ['E-card number', p.e_card_no ?? '-'],
    ]);
  } else {
    const r = p.risk ?? {};
    const b = (r.premium ?? {}) as Breakdown;
    const idv = Number(r.idvPaise ?? b.idvPaise ?? p.sum_insured_paise);
    pdf.heading('Vehicle and cover');
    pdf.keyValues([
      ['Registration number', String(r.regNo ?? '-')], ['Make and model', [r.make, r.model].filter(Boolean).join(' ') || '-'],
      ['Year of manufacture', r.manufactureYear ? String(r.manufactureYear) : '-'], ['Cubic capacity', r.cc ? `${r.cc} cc` : '-'],
      ['Insured declared value (IDV)', rupees(idv)], ['No-claim bonus', `${p.ncb_percent}%`],
      ['Voluntary deductible', p.deductible_paise ? rupees(p.deductible_paise) : 'None'], ['Use', r.use === 'commercial' ? 'Commercial' : 'Private'],
    ]);
  }

  pdf.heading('Add-on covers');
  if (p.add_ons.length) {
    pdf.table([{ header: 'Add-on', width: 0.32 }, { header: 'What it does', width: 0.68 }],
      p.add_ons.map((c) => [addOnName(c), addOnEffect(c, p.line)?.en ?? 'As described in the policy wording.']));
  } else pdf.paragraph('No add-on covers on this policy.', { muted: true });

  pdf.heading('Nominee');
  if (data.nominees.length) {
    pdf.table([{ header: 'Name', width: 0.5 }, { header: 'Relation', width: 0.3 }, { header: 'Share', width: 0.2, align: 'right' }],
      data.nominees.map((n) => [n.name, relation(n.relation), `${n.share_percent}%`]));
  } else pdf.paragraph('No nominee recorded. You can add one under Policy changes in your Abhaya account.', { muted: true });

  pdf.heading('Premium');
  const split = premiumSplit(p);
  const b = (p.risk?.premium ?? {}) as Breakdown;
  const rows: string[][] = [];
  if (typeof b.basePaise === 'number') rows.push([p.line === 'motor' ? 'Own-damage premium' : 'Base premium', rupees(b.basePaise)]);
  if (b.thirdPartyPaise) rows.push(['Third-party premium', rupees(b.thirdPartyPaise)]);
  for (const [code, paise] of Object.entries(b.addOns ?? {})) rows.push([`Add-on: ${addOnName(code)}`, rupees(paise)]);
  if (b.discountPaise) rows.push(['Discount', `- ${rupees(b.discountPaise)}`]);
  rows.push(['Net premium', rupees(split.netPaise)]);
  rows.push([split.taxRate ? `GST at ${split.taxRate}%` : 'GST (exempt for individual health cover)', rupees(split.taxPaise)]);
  pdf.table([{ header: 'Item', width: 0.7 }, { header: 'Amount', width: 0.3, align: 'right' }], rows, { totalRow: ['Total premium', rupees(p.premium_paise)] });
  if (data.payment) pdf.paragraph(`Premium received on ${day(data.payment.completed_at ?? data.payment.initiated_at)} by ${METHOD[data.payment.method] ?? data.payment.method}, receipt ${data.payment.receipt_no}.`, { muted: true });

  pdf.heading('Important');
  pdf.paragraph(p.line === 'health'
    ? 'Waiting periods, exclusions and sub-limits apply as set out in the policy wording. Show your e-card at a network hospital for cashless treatment. You have a free-look period of 30 days from receipt of a new policy document to review its terms.'
    : 'Cover is subject to the policy wording and the Motor Vehicles Act. Keep a copy of this schedule in the vehicle. Report a claim from your Abhaya account or on WhatsApp as soon as it is safe to do so.');
  return pdf.finish();
}

// ------------------------------------------------------------------------------------------------ receipt

export async function renderReceipt(data: PolicyDocumentData, now: Date): Promise<Uint8Array> {
  const p = data.policy;
  const pay = data.payment;
  if (!pay) throw new Error('No payment recorded for this policy');
  const pdf = await PdfWriter.create({ title: 'Premium receipt', reference: pay.receipt_no, issuedOn: today(now), issuer: ISSUER, footer: FOOTER });
  pdf.heading('Receipt');
  pdf.keyValues([
    ['Receipt number', pay.receipt_no], ['Received on', day(pay.completed_at ?? pay.initiated_at)],
    ['Received from', p.party_name], ['Customer number', p.party_no],
    ['Payment method', METHOD[pay.method] ?? pay.method], ['Payment reference', pay.gateway_ref ?? '-'],
    ['Towards policy', p.policy_no], ['Renewal', pay.renewal_no ?? '-'],
  ]);
  const split = premiumSplit(p);
  pdf.heading('Amount');
  pdf.table([{ header: 'Item', width: 0.7 }, { header: 'Amount', width: 0.3, align: 'right' }], [
    [`Premium for ${p.plan_name}, ${day(p.period_start)} to ${day(p.period_end)}`, rupees(split.netPaise)],
    [split.taxRate ? `GST at ${split.taxRate}%` : 'GST (exempt for individual health cover)', rupees(split.taxPaise)],
  ], { totalRow: ['Amount received', rupees(pay.amount_paise)] });
  if (Math.abs(pay.amount_paise - p.premium_paise) > 100) {
    pdf.paragraph('The amount received differs from the annual premium because it covers this instalment only.', { muted: true });
  }
  return pdf.finish();
}

// ------------------------------------------------------------------------------------------------ 80D certificate

export async function renderTaxCertificate(data: PolicyDocumentData, now: Date): Promise<Uint8Array> {
  const p = data.policy;
  if (p.line !== 'health') throw new Error('The premium certificate is for health cover only');
  const paidOn = data.payment?.completed_at ?? data.payment?.initiated_at ?? p.issued_at;
  const amount = data.payment?.amount_paise ?? p.premium_paise;
  const method = data.payment ? METHOD[data.payment.method] ?? data.payment.method : 'Non-cash, as recorded with the policy';
  const fy = financialYear(paidOn);
  const pdf = await PdfWriter.create({ title: 'Premium certificate under Section 80D', reference: `${p.policy_no} / FY ${fy}`, issuedOn: today(now), issuer: ISSUER, footer: FOOTER });

  pdf.paragraph(`This is to certify that ${ISSUER} received the premium below from ${p.party_name} for health insurance policy ${p.policy_no}. `
    + 'It is issued so the premium can be claimed as a deduction under Section 80D of the Income-tax Act, 1961, subject to the limits and conditions of that section.');
  pdf.heading('Premium paid');
  pdf.keyValues([
    ['Policyholder', p.party_name], ['Policy number', p.policy_no],
    ['Plan', p.plan_name], ['Period of cover', `${day(p.period_start)} to ${day(p.period_end)}`],
    ['Premium received on', day(paidOn)], ['Financial year', fy],
    ['Mode of payment', method], ['Receipt number', data.payment?.receipt_no ?? '-'],
  ]);
  pdf.table([{ header: 'Item', width: 0.7 }, { header: 'Amount', width: 0.3, align: 'right' }], [
    ['Health insurance premium received', rupees(amount)],
  ], { totalRow: ['Premium eligible under Section 80D', rupees(amount)] });

  pdf.heading('Persons covered');
  if (data.members.length) {
    pdf.table([{ header: 'Name', width: 0.45 }, { header: 'Relation to policyholder', width: 0.3 }, { header: 'Date of birth', width: 0.25 }],
      data.members.map((m) => [m.name, relation(m.relation), day(m.dob)]));
  } else pdf.paragraph('As recorded on the policy schedule.', { muted: true });

  pdf.heading('Notes');
  pdf.paragraph('Premium paid in cash is not eligible under Section 80D. This premium was paid by a non-cash method. '
    + 'Where a policy runs for more than one year, the premium is allowed in equal parts across those years. '
    + 'Separate limits apply to premium for yourself and your family and for your parents, and higher limits apply to senior citizens. '
    + 'Ask your tax adviser how much of this premium you can claim.', { muted: true });
  return pdf.finish();
}

export async function renderPolicyDocument(kind: PolicyDocumentKind, data: PolicyDocumentData, now: Date): Promise<Uint8Array> {
  if (kind === 'schedule') return renderSchedule(data, now);
  if (kind === 'receipt') return renderReceipt(data, now);
  return renderTaxCertificate(data, now);
}

export const DOCUMENT_TITLES: Record<PolicyDocumentKind, { en: string; hi: string; file: string }> = {
  schedule: { en: 'Policy schedule', hi: 'पॉलिसी शेड्यूल', file: 'policy-schedule' },
  receipt: { en: 'Premium receipt', hi: 'प्रीमियम रसीद', file: 'premium-receipt' },
  'tax-certificate': { en: 'Tax certificate (80D)', hi: 'टैक्स प्रमाणपत्र (80D)', file: 'tax-certificate-80d' },
};
