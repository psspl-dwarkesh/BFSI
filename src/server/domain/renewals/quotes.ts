// Dynamic renewal quotation (§7.5 REN-05, C10/C11). Builds this year's price from last year's policy through the
// filed rating engine (claim history affects price only there, §8.4), adds what the engine does not price
// (underwriter loading, senior-citizen cap relief after review, approved retention offers), and stores an append-only,
// versioned quote with an expiry. Referrals go to an underwriter; a rise after a claim is a C2R signal (§8.1).

import type { Ctx } from '../../db.ts';
import { DomainError, audit, emit } from '../../db.ts';
import type { Line } from '../../core/types.ts';
import { RENEWAL_STATUS_LABELS } from '../../core/types.ts';
import { maybeLiveConfig } from '../../config.ts';
import type { Bilingual, QuoteInput, QuoteLine, QuoteOutput } from '../../engines/types.ts';
import { DEFAULT_ADDON_CATALOGUE, FREQUENCY_TERMS, addOnName, QUOTE_RULES_REF, buildQuote, type QuoteExtras } from '../../engines/quote.ts';
import { ADD_ON_LABELS } from '../../engines/product-rules.ts';
import { formatINR } from '../../core/money.ts';
import { addSignal } from '../c2r.ts';
import {
  QUOTABLE, amountDueNow, assertRenewalAccess, latestQuote, loadRenewal, quoteById, quoteIsCurrent, raiseReferral, refs, renewalThresholds,
  type AddOnMenuItem, type RenewalRow, type StoredQuote, type StoredQuoteOptions,
} from './common.ts';
import {
  addDays, ageOnDay, allowedAddOns, applyQuoteAdjustments, daysFrom, deriveLastYear, netBeforeTax, renewalTaxRate, seniorCapRelief,
  validateQuoteOptions, type Frequency, type QuoteAdjustment, type QuoteOptionsInput, type ResolvedOptions,
} from './rules.ts';

export type EngineInput = QuoteInput & QuoteExtras;
type AddOnCatalogue = Record<string, { label: Bilingual; ratePercent: number; lines?: Line[] }>;

export type QuoteView = {
  quoteId: string;
  version: number;
  expiresAt: string;
  current: boolean;
  lines: QuoteLine[];
  premiumPaise: number;
  taxPaise: number;
  totalPaise: number;
  lastYearTotalPaise: number;
  changePercent: number;
  instalmentPaise?: number;
  amountDueNowPaise: number;
  chosen: ResolvedOptions;
  alternatives: QuoteOutput['alternatives'];
  addOnMenu: AddOnMenuItem[];
  seniorCap: StoredQuote['senior_cap'];
  ncbPercent?: number;
  idvPaise?: number;
  referralRequired: boolean;
  referralReasons: string[];
};

export function toQuoteView(q: StoredQuote, now: Date): QuoteView {
  const o = q.options;
  return {
    quoteId: q.id, version: q.version, expiresAt: q.expires_at, current: quoteIsCurrent(q, now), lines: q.lines,
    premiumPaise: q.premium_paise, taxPaise: q.tax_paise, totalPaise: q.total_paise, lastYearTotalPaise: q.last_year_paise,
    changePercent: o.changePercent, instalmentPaise: o.instalmentPaise, amountDueNowPaise: amountDueNow(q),
    chosen: { sumInsuredPaise: o.sumInsuredPaise, deductiblePaise: o.deductiblePaise, addOns: o.addOns, tenureYears: o.tenureYears, frequency: o.frequency },
    alternatives: o.alternatives ?? [], addOnMenu: o.addOnMenu ?? [], seniorCap: q.senior_cap, ncbPercent: o.ncbPercent, idvPaise: o.idvPaise,
    referralRequired: q.referral_required, referralReasons: q.referral_reasons,
  };
}

async function addOnCatalogue(ctx: Ctx): Promise<{ body: AddOnCatalogue; ref: string | null }> {
  const live = await maybeLiveConfig<AddOnCatalogue>('rule_set', 'renewal_addons', ctx.db);
  return { body: live?.body ?? {}, ref: live?.ref ?? null };
}

function labelFor(code: string, catalogue: AddOnCatalogue): Bilingual {
  return catalogue[code]?.label ?? DEFAULT_ADDON_CATALOGUE[code]?.label ?? ADD_ON_LABELS[code]?.label ?? addOnName(code);
}

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v !== '' && Number.isFinite(Number(v)) ? Number(v) : undefined);

/** Everything the filed rating engine needs, read from last year's policy and the journey's changes. Never reads medical data. */
export async function engineInput(ctx: Ctx, r: RenewalRow, options: QuoteOptionsInput) {
  const catalogue = await addOnCatalogue(ctx);
  const t = await renewalThresholds(ctx);
  const prior = await latestQuote(ctx, r.id);
  const defaults: ResolvedOptions = {
    sumInsuredPaise: r.line === 'health' ? r.sum_insured_paise : null,
    deductiblePaise: r.deductible_paise,
    addOns: [...r.add_ons],
    tenureYears: 1,
    frequency: (r.premium_mode in FREQUENCY_TERMS ? r.premium_mode : 'annual') as Frequency,
  };
  // Older stored quotes may lack some choices: each missing one falls back to the policy's own value.
  const p = prior?.options;
  const base: ResolvedOptions = p
    ? {
      sumInsuredPaise: p.sumInsuredPaise !== undefined ? p.sumInsuredPaise : defaults.sumInsuredPaise,
      deductiblePaise: p.deductiblePaise ?? defaults.deductiblePaise,
      addOns: Array.isArray(p.addOns) ? p.addOns : defaults.addOns,
      tenureYears: p.tenureYears ?? defaults.tenureYears,
      frequency: p.frequency ?? defaults.frequency,
    }
    : defaults;
  const resolved: ResolvedOptions = {
    sumInsuredPaise: options.sumInsuredPaise ?? base.sumInsuredPaise,
    deductiblePaise: options.deductiblePaise ?? base.deductiblePaise,
    addOns: options.addOns ? [...options.addOns] : [...base.addOns],
    tenureYears: options.tenureYears ?? base.tenureYears,
    frequency: options.frequency ?? base.frequency,
  };
  const allowed = allowedAddOns(r.line, catalogue.body, r.add_ons);
  const invalid = validateQuoteOptions(r.line, r.sum_insured_paise, resolved, allowed);
  if (invalid) throw new DomainError('invalid', invalid);

  const derived = deriveLastYear({
    line: r.line, isGroup: r.is_group, periodStart: r.period_start, premiumPaise: r.premium_paise, premiumMode: r.premium_mode,
    sumInsuredPaise: r.sum_insured_paise, deductiblePaise: r.deductible_paise, addOns: r.add_ons, ncbPercent: r.ncb_percent, risk: r.risk ?? {},
  }, catalogue.body);
  const newStart = addDays(r.period_end, 1);

  let memberAges: QuoteInput['memberAges'];
  if (r.line === 'health') {
    const members = await ctx.db.query<{ id: string; dob: string }>(
      'select id, dob::text as dob from insure.insured_members where policy_id = $1 and active order by member_no', [r.policy_id]);
    const removed = new Set(r.journey_state.members?.removedIds ?? []);
    const added = r.journey_state.members?.added ?? [];
    if (members.length) {
      memberAges = {
        lastYear: members.map((m) => ageOnDay(m.dob, r.period_start)),
        thisYear: [...members.filter((m) => !removed.has(m.id)).map((m) => ageOnDay(m.dob, newStart)), ...added.map((m) => ageOnDay(m.dob, newStart))],
      };
    }
  }
  const claims = await ctx.db.one<{ claims: number; own_damage: number }>(
    `select count(*) filter (where status not in ('draft','withdrawn'))::int as claims,
            count(*) filter (where claim_type in ('own_damage','theft') and status not in ('draft','withdrawn','rejected','closed_awaiting_documents'))::int as own_damage
       from insure.claims where policy_id = $1 and created_at >= $2::date`, [r.policy_id, r.period_start]);
  let vehicleAgeYears: number | undefined;
  if (r.line === 'motor') {
    const regDate = r.risk.registrationDate;
    const registered = typeof regDate === 'string' ? regDate.slice(0, 10) : `${num(r.risk.manufactureYear) ?? Number(newStart.slice(0, 4)) - 3}-07-01`;
    vehicleAgeYears = Math.max(0, Math.round((daysFrom(registered, newStart) / 365.25) * 10) / 10);
  }
  const input: EngineInput = {
    line: r.line,
    asOf: ctx.now.toISOString(),
    lastYear: derived.lastYear,
    memberAges,
    claimsInTerm: claims.claims,
    ownDamageClaimInTerm: claims.own_damage > 0,
    vehicleAgeYears,
    tariffRevisionPercent: num(r.product_rules.tariffRevisionPercent) ?? 0,
    seniorCapPercent: t.body.seniorCapPercent,
    isIndividualHealth: r.line === 'health' && !r.is_group,
    options: {
      sumInsuredPaise: resolved.sumInsuredPaise ?? undefined,
      deductiblePaise: resolved.deductiblePaise,
      addOns: resolved.addOns,
      tenureYears: resolved.tenureYears,
      frequency: resolved.frequency,
    },
    addOnCatalogue: catalogue.body,
  };
  if (r.line === 'motor') {
    const cc = num(r.risk.cc);
    if (cc !== undefined) input.vehicleCc = cc;
    if (derived.thirdPartyPaise !== undefined) input.thirdPartyPaise = derived.thirdPartyPaise;
  }
  return { input, resolved, allowed, catalogue, thresholds: t, lastYearSource: derived.source, claimsInTerm: claims.claims, ownDamage: claims.own_damage > 0 };
}

async function adjustmentsFor(ctx: Ctx, r: RenewalRow, raw: QuoteOutput, tenure: number) {
  const referrals = await ctx.db.query<{ status: string; loading_percent: number | null; reasons: string[] }>(
    'select status, loading_percent, reasons from insure.underwriting_referrals where renewal_id = $1 order by raised_at', [r.id]);
  const accepted = referrals.filter((x) => x.status === 'accepted' || x.status === 'accepted_with_loading');
  const acceptedReasons = new Set(accepted.flatMap((x) => x.reasons));
  const uwLoading = [...accepted].reverse().find((x) => x.status === 'accepted_with_loading')?.loading_percent ?? 0;
  const adjustments: QuoteAdjustment[] = [];
  if (uwLoading > 0) {
    const amount = Math.round((netBeforeTax(raw) * uwLoading) / 100);
    adjustments.push({
      code: 'uw_loading', label: { en: `Underwriting loading (${uwLoading}%)`, hi: `अंडरराइटिंग लोडिंग (${uwLoading}%)` }, amountPaise: amount,
      explanation: {
        en: `An underwriter reviewed this renewal and added a ${uwLoading}% loading (${formatINR(amount)}) for the reason they recorded. Claims you made are never a reason.`,
        hi: `अंडरराइटर ने इस रिन्यूअल की समीक्षा करके दर्ज कारण से ${uwLoading}% लोडिंग (${formatINR(amount)}) जोड़ी है। आपके किए गए क्लेम कभी कारण नहीं होते।`,
      },
    });
  }
  let relief = 0;
  const seniorReviewed = raw.referralReasons.some((x) => x.startsWith('Senior citizen') && acceptedReasons.has(x));
  if (raw.seniorCap.breached && seniorReviewed) {
    relief = seniorCapRelief(raw, tenure);
    adjustments.push({
      code: 'senior_cap', label: { en: 'Senior citizen cap', hi: 'वरिष्ठ नागरिक सीमा' }, amountPaise: -relief,
      explanation: {
        en: `For senior citizens the increase is limited to ${raw.seniorCap.capPercent}% a year (IRDAI): ${formatINR(relief)} off.`,
        hi: `वरिष्ठ नागरिकों के लिए बढ़ोतरी साल में ${raw.seniorCap.capPercent}% तक सीमित है (IRDAI): ${formatINR(relief)} कम।`,
      },
    });
  }
  const offers = await ctx.db.query<{ offer_code: string; value_paise: number; guardrail: { label?: string; why?: string } }>(
    `select offer_code, value_paise, guardrail from insure.offers_applied
      where renewal_id = $1 and value_paise > 0 and coalesce(guardrail->>'status', 'applied') in ('applied', 'approved')
      order by at`, [r.id]);
  let offerTotal = 0;
  const ceiling = Math.max(0, netBeforeTax(raw) + adjustments.reduce((s, a) => s + a.amountPaise, 0));
  for (const o of offers) {
    const value = Math.min(o.value_paise, Math.max(0, ceiling - offerTotal));
    offerTotal += value;
    adjustments.push({
      code: `offer:${o.offer_code}`,
      label: { en: o.guardrail.label ?? o.offer_code, hi: `रिटेंशन ऑफ़र: ${o.guardrail.label ?? o.offer_code}` },
      amountPaise: -value,
      explanation: { en: `${o.guardrail.why ?? 'Retention offer'}: ${formatINR(value)} off.`, hi: `रिटेंशन ऑफ़र: ${formatINR(value)} की छूट।` },
    });
  }
  return { adjustments, acceptedReasons, uwLoading, relief };
}

/** Builds, adjusts, stores and (when needed) refers a new quote version. The caller holds the renewal lock. */
export async function requote(ctx: Ctx, r: RenewalRow, options: QuoteOptionsInput, reason: string): Promise<{ renewal: RenewalRow; quote: StoredQuote }> {
  if (!QUOTABLE.includes(r.status)) throw new DomainError('state', { en: `A quote cannot be prepared while the renewal is "${RENEWAL_STATUS_LABELS[r.status]}"`, hi: 'रिन्यूअल की मौजूदा स्थिति में नया कोटेशन नहीं बन सकता।' });
  const e = await engineInput(ctx, r, options);
  const raw = buildQuote(e.input);
  const tenure = e.resolved.tenureYears;
  const instalments = FREQUENCY_TERMS[e.resolved.frequency].perYear * tenure;
  const taxRate = renewalTaxRate(r.line, r.is_group);
  const adj = await adjustmentsFor(ctx, r, raw, tenure);
  const out = applyQuoteAdjustments(raw, adj.adjustments, { taxRatePercent: taxRate, instalments, tenureYears: tenure });
  const newReasons = raw.referralReasons.filter((x) => !adj.acceptedReasons.has(x));

  // Add-on picker (§12.1 no dark patterns): each add-on's price delta; selected only if the customer (or last year) chose it.
  const menu: AddOnMenuItem[] = e.allowed.map((code) => {
    const selected = e.resolved.addOns.includes(code);
    const toggled = selected ? e.resolved.addOns.filter((c) => c !== code) : [...e.resolved.addOns, code];
    const alt = buildQuote({ ...e.input, options: { ...e.input.options, addOns: toggled } });
    return { code, label: labelFor(code, e.catalogue.body), selected, deltaPaise: alt.totalPaise - raw.totalPaise };
  });

  const configRefs: Record<string, string> = { thresholds: e.thresholds.ref };
  if (e.catalogue.ref) configRefs.addOns = e.catalogue.ref;
  const stored: StoredQuoteOptions = {
    ...e.resolved,
    alternatives: out.alternatives,
    changePercent: out.changePercent,
    ncbPercent: out.ncbPercent,
    idvPaise: out.idvPaise,
    instalmentPaise: out.instalmentPaise,
    instalments,
    taxRatePercent: taxRate,
    adjustments: adj.adjustments.map((a) => a.code),
    addOnMenu: menu,
    rulesRef: QUOTE_RULES_REF,
    configRefs,
    lastYearSource: e.lastYearSource,
    lastYearLoadingPercent: e.input.lastYear.loadingPercent,
    uwLoadingPercent: adj.uwLoading,
    reliefPaise: adj.relief,
    claimsInTerm: e.claimsInTerm,
  };
  const expires = new Date(ctx.now.getTime() + e.thresholds.body.quoteValidityDays * 86_400_000);
  const row = await ctx.db.one<{ id: string; version: number }>(
    `insert into insure.quotes(renewal_id, version, lines, options, last_year_paise, premium_paise, tax_paise, total_paise, senior_cap, referral_required,
                               referral_reasons, created_by, created_at, expires_at)
     values ($1, (select coalesce(max(version), 0) + 1 from insure.quotes where renewal_id = $1), $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     returning id, version`,
    [r.id, JSON.stringify(out.lines), JSON.stringify(stored), out.lastYearTotalPaise, out.premiumPaise, out.taxPaise, out.totalPaise,
      JSON.stringify({ ...out.seniorCap, reliefPaise: adj.relief }), newReasons.length > 0, JSON.stringify(newReasons), ctx.actor.id,
      ctx.now.toISOString(), expires.toISOString()]);

  let cur = r;
  if (newReasons.length) cur = (await raiseReferral(ctx, cur, newReasons)).renewal;

  // §8.1: a premium rise following a claim (lost bonus, loading) is a renewal-risk signal. Individual health claims
  // never move the price, so there it is only the customer's perception that the rise followed a claim.
  if (e.claimsInTerm > 0 && out.changePercent > 0 && (r.line === 'health' || e.ownDamage)) {
    await addSignal(ctx, { partyId: r.party_id, policyId: r.policy_id, code: 'premium_up_after_claim', sourceRef: r.renewal_no, detail: `+${out.changePercent}%` });
  }
  emit(ctx, 'renewal.quote.generated', refs(r), { quoteId: row.id, version: row.version, totalPaise: out.totalPaise, changePercent: out.changePercent, referral: newReasons.length > 0 });
  audit(ctx, 'renewal.quote', 'renewal', r.renewal_no, {
    version: row.version, totalPaise: out.totalPaise, lastYearPaise: out.lastYearTotalPaise, changePercent: out.changePercent, options: e.resolved,
    adjustments: stored.adjustments, rulesRef: QUOTE_RULES_REF, configRefs, lastYearSource: e.lastYearSource, referralReasons: newReasons,
  }, reason);
  return { renewal: cur, quote: await quoteById(ctx, row.id) };
}

/** The latest unexpired quote, or a fresh one with the same choices (the price in a reminder is honoured until expiry). */
export async function ensureCurrentQuote(ctx: Ctx, r: RenewalRow): Promise<{ renewal: RenewalRow; quote: StoredQuote }> {
  const q = await latestQuote(ctx, r.id);
  if (q && quoteIsCurrent(q, ctx.now)) return { renewal: r, quote: q };
  return requote(ctx, r, {}, q ? `Quote v${q.version} expired. Refreshed with the same choices` : 'First renewal quote');
}

/** Engine total for a hypothetical set of choices (cover suggestions); nothing is stored. */
export async function priceWithOptions(ctx: Ctx, r: RenewalRow, options: QuoteOptionsInput): Promise<number> {
  const e = await engineInput(ctx, r, options);
  return buildQuote(e.input).totalPaise;
}

/** C11 "why your premium changed": a new quote version with the customer's choices. */
export async function generateQuote(ctx: Ctx, renewalId: string, options: QuoteOptionsInput = {}): Promise<QuoteView> {
  const r = await loadRenewal(ctx, renewalId, { lock: true });
  const kind = await assertRenewalAccess(ctx, r, 'renew');
  if (r.status === 'referred' && kind !== 'system') {
    throw new DomainError('referred', { en: 'An underwriter is reviewing this renewal. Your choices can change after their decision.', hi: 'एक अंडरराइटर इस रिन्यूअल की समीक्षा कर रहे हैं। उनके निर्णय के बाद आप अपने विकल्प बदल सकेंगे।' });
  }
  const res = await requote(ctx, r, options, `Quote requested by ${ctx.actor.name}`);
  return toQuoteView(res.quote, ctx.now);
}
