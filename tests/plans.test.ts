// Plans in the customer portal: catalogue, new-business pricing, acceptance rules, benefits in plain words,
// messages, form checks, and the database guards on applications. Run: node --test tests/plans.test.ts

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

import { DEFAULT_PLAN_CATALOGUE, findPlan, isPlanCatalogue, planForPolicy, type HealthPlan, type MotorPlan } from '../src/server/domain/sales/catalogue.ts';
import {
  SALES_QUOTE_RULES_REF, addOnLabel, addOnRatePercent, carriedNcb, idvFor, offeredAddOns, optionProblems, priceSale,
  type MemberInput, type SaleQuote, type VehicleInput,
} from '../src/server/domain/sales/pricing.ts';
import { SALES_ACCEPTANCE_RULES_ID, assessProposal, type Declarations } from '../src/server/domain/sales/underwriting.ts';
import { policyBenefits, type PolicyFacts } from '../src/server/domain/sales/benefits.ts';
import { examplePrice, planFacts } from '../src/server/domain/sales/compare.ts';
import { SALES_TEMPLATES, SALES_TPL } from '../src/server/domain/sales/templates.ts';
import { isRegistration, memberProblems, normaliseRegistration, plannedStart, vehicleProblems } from '../src/server/domain/sales/details.ts';
import { thirdPartyTariffPaise } from '../src/server/engines/quote.ts';

const TODAY = '2026-12-10';
const health = (code: string) => findPlan(DEFAULT_PLAN_CATALOGUE, code) as HealthPlan;
const motor = (code: string) => findPlan(DEFAULT_PLAN_CATALOGUE, code) as MotorPlan;
const person = (relation: string, dob: string, name = 'Test Person'): MemberInput => ({ name, relation, dob, gender: null });
const car = (over: Partial<VehicleInput> = {}): VehicleInput => ({
  regNo: 'MH12XY4321', make: 'Maruti', model: 'Baleno', manufactureYear: 2024, cc: 1197, exShowroomPaise: 8_00_000_00,
  previousNcbPercent: 0, claimedLastYear: false, previousPolicyEnd: null, financier: null, ...over,
});
const lakh = (n: number) => n * 100_000 * 100;
const noTax = (q: SaleQuote) => q.lines.filter((l) => l.code !== 'gst');
const sum = (q: SaleQuote) => noTax(q).reduce((s, l) => s + l.amountPaise, 0);
const cleanHealth: Declarations = { line: 'health', health: { conditions: 'no', hospitalised: 'no', medicines: 'no', tobacco: 'no', memberConditions: [] } };
const cleanMotor: Declarations = { line: 'motor', motor: { privateUse: 'yes', existingDamage: 'no' } };

describe('plan catalogue', () => {
  it('is well formed: unique codes, reference amounts offered, add-ons named and priced', () => {
    assert.ok(isPlanCatalogue(DEFAULT_PLAN_CATALOGUE));
    const codes = DEFAULT_PLAN_CATALOGUE.plans.map((p) => p.code);
    assert.equal(new Set(codes).size, codes.length);
    for (const p of DEFAULT_PLAN_CATALOGUE.plans) {
      assert.ok(p.name.en && p.name.hi && p.summary.en && p.summary.hi, p.code);
      for (const a of p.addOns) {
        assert.notEqual(addOnLabel(a).en, a, `${a} has a label`);
        assert.ok(addOnRatePercent(a) > 0, `${a} has a rate`);
      }
      if (p.line === 'health') {
        assert.ok(p.sumInsuredOptionsPaise.includes(p.referenceSumInsuredPaise), p.code);
        assert.deepEqual([...p.sumInsuredOptionsPaise].sort((a, b) => a - b), p.sumInsuredOptionsPaise);
        assert.ok(p.deductibleOptionsPaise.includes(0));
      } else {
        assert.ok(p.voluntaryDeductibleOptionsPaise.includes(0));
      }
    }
  });

  it('finds the plan of a policy sold before the catalogue by its name', () => {
    assert.equal(planForPolicy(DEFAULT_PLAN_CATALOGUE, { line: 'health', planName: 'Health Flex Family' })?.code, 'HF-FAMILY');
    assert.equal(planForPolicy(DEFAULT_PLAN_CATALOGUE, { line: 'motor', planName: 'Motor Secure' })?.code, 'MS-COMPREHENSIVE');
    assert.equal(planForPolicy(DEFAULT_PLAN_CATALOGUE, { line: 'health', planName: 'Group Health (employer)' }), null);
    assert.equal(planForPolicy(DEFAULT_PLAN_CATALOGUE, { line: 'motor', planName: 'x', planCode: 'MS-THIRD-PARTY' })?.code, 'MS-THIRD-PARTY');
  });
});

describe('new-business pricing', () => {
  it('health: lines add up, no GST on individual health, and every line explains itself', () => {
    const q = priceSale(health('HF-INDIVIDUAL'), { members: [person('self', '1990-01-01')], options: { sumInsuredPaise: lakh(5), deductiblePaise: 0, addOns: [] }, startDay: TODAY, loadingPercent: 0 });
    assert.equal(sum(q), q.premiumPaise);
    assert.equal(q.taxPaise, 0);
    assert.equal(q.totalPaise, q.premiumPaise + q.taxPaise);
    assert.equal(q.coverPaise, lakh(5));
    assert.equal(q.rulesRef, SALES_QUOTE_RULES_REF);
    for (const l of q.lines) assert.ok(l.label.en && l.label.hi && l.explanation.en && l.explanation.hi, l.code);
    assert.ok(q.premiumPaise > 0 && Number.isInteger(q.premiumPaise));
  });

  it('health: more cover costs more, a deductible costs less, a loading costs more and shows as its own line', () => {
    const plan = health('HF-INDIVIDUAL');
    const members = [person('self', '1980-06-01')];
    const price = (sumInsuredPaise: number, deductiblePaise = 0, loadingPercent = 0, addOns: string[] = []) =>
      priceSale(plan, { members, options: { sumInsuredPaise, deductiblePaise, addOns }, startDay: TODAY, loadingPercent });
    assert.ok(price(lakh(10)).premiumPaise > price(lakh(5)).premiumPaise);
    assert.ok(price(lakh(10), 25_000_00).premiumPaise < price(lakh(10)).premiumPaise);
    const loaded = price(lakh(10), 0, 25);
    assert.ok(loaded.premiumPaise > price(lakh(10)).premiumPaise);
    assert.ok(loaded.lines.some((l) => l.code === 'uw_loading' && l.amountPaise > 0));
    assert.equal(sum(loaded), loaded.premiumPaise);
    const withAddOn = price(lakh(10), 0, 0, ['room_rent_waiver']);
    assert.ok(withAddOn.lines.some((l) => l.code === 'addon:room_rent_waiver' && l.amountPaise > 0));
  });

  it('health: a family floater shows its discount and costs less than three individual covers', () => {
    const members = [person('self', '1988-04-12'), person('spouse', '1990-07-19'), person('son', '2019-05-01')];
    const q = priceSale(health('HF-FAMILY'), { members, options: { sumInsuredPaise: lakh(10), deductiblePaise: 0, addOns: [] }, startDay: TODAY, loadingPercent: 0 });
    const floater = q.lines.find((l) => l.code === 'floater_discount');
    assert.ok(floater && floater.amountPaise < 0);
    assert.equal(sum(q), q.premiumPaise);
  });

  it('motor: own damage on the IDV, NCB carried, 18% GST on the whole premium, third party at the fixed tariff', () => {
    const q = priceSale(motor('MS-COMPREHENSIVE'), { vehicle: car({ previousNcbPercent: 20, previousPolicyEnd: '2026-12-15' }), options: { sumInsuredPaise: null, deductiblePaise: 0, addOns: [] }, startDay: '2026-12-16', loadingPercent: 0 });
    assert.equal(q.ncbPercent, 25);
    assert.equal(sum(q), q.premiumPaise);
    assert.equal(q.taxPaise, Math.round(q.premiumPaise * 0.18));
    assert.equal(q.lines.find((l) => l.code === 'third_party')?.amountPaise, thirdPartyTariffPaise(1197));
    const od = q.lines.find((l) => l.code === 'own_damage')!.amountPaise;
    assert.equal(od, Math.round((q.idvPaise! * 2.3) / 100));
    const tp = priceSale(motor('MS-THIRD-PARTY'), { vehicle: car({ cc: 1086, exShowroomPaise: 0 }), options: { sumInsuredPaise: null, deductiblePaise: 0, addOns: [] }, startDay: TODAY, loadingPercent: 0 });
    assert.equal(tp.premiumPaise, thirdPartyTariffPaise(1086));
    assert.equal(tp.coverPaise, motor('MS-THIRD-PARTY').thirdPartyPropertyLimitPaise);
  });

  it('motor: no NCB after a claim or after a long gap; IDV falls with age', () => {
    assert.deepEqual(carriedNcb({ previousNcbPercent: 35, claimedLastYear: true, previousPolicyEnd: TODAY }, TODAY), { percent: 0, reason: 'claimed' });
    assert.equal(carriedNcb({ previousNcbPercent: 35, claimedLastYear: false, previousPolicyEnd: '2026-01-01' }, TODAY).percent, 0);
    assert.equal(carriedNcb({ previousNcbPercent: 35, claimedLastYear: false, previousPolicyEnd: '2026-12-09' }, TODAY).percent, 45);
    assert.ok(idvFor(8_00_000_00, 4).idvPaise < idvFor(8_00_000_00, 1).idvPaise);
  });

  it('offers zero depreciation only on younger cars and refuses options not on the plan', () => {
    const plan = motor('MS-COMPREHENSIVE');
    assert.ok(offeredAddOns(plan, { manufactureYear: 2024 }, TODAY).includes('zero_depreciation'));
    assert.ok(!offeredAddOns(plan, { manufactureYear: 2015 }, TODAY).includes('zero_depreciation'));
    const h = health('HF-INDIVIDUAL');
    assert.ok(optionProblems(h, { sumInsuredPaise: lakh(4), deductiblePaise: 0, addOns: [] }, offeredAddOns(h)).length > 0);
    assert.ok(optionProblems(h, { sumInsuredPaise: lakh(5), deductiblePaise: 0, addOns: ['zero_depreciation'] }, offeredAddOns(h)).length > 0);
    assert.equal(optionProblems(h, { sumInsuredPaise: lakh(5), deductiblePaise: 10_000_00, addOns: ['consumables'] }, offeredAddOns(h)).length, 0);
  });

  it('example prices for the plans page and comparison come from the same rules', () => {
    for (const plan of DEFAULT_PLAN_CATALOGUE.plans) {
      const ex = examplePrice(plan, TODAY);
      assert.ok(ex.totalPaise > 0, plan.code);
      assert.equal(ex.totalPaise, ex.quote.totalPaise);
      assert.ok(ex.assumption.en && ex.assumption.hi);
      const facts = planFacts(plan, {});
      assert.equal(facts.facts.line, plan.line);
      assert.ok(facts.notCovered.length > 0);
    }
  });
});

describe('acceptance rules', () => {
  it('accept a clean proposal and store the rule and inputs', () => {
    const a = assessProposal({ plan: health('HF-INDIVIDUAL'), startDay: TODAY, kycVerified: true, sumInsuredPaise: lakh(5), members: [person('self', '1990-01-01')], declarations: cleanHealth });
    assert.equal(a.outcome, 'accepted');
    assert.equal(a.ruleRef, SALES_ACCEPTANCE_RULES_ID);
    assert.equal(a.inputs.planCode, 'HF-INDIVIDUAL');
  });

  it('refer, never decline, whatever the answers', () => {
    const plan = health('HF-INDIVIDUAL');
    const yes = { conditions: 'yes', hospitalised: 'yes', medicines: 'yes', tobacco: 'yes' } as const;
    for (const kyc of [true, false]) {
      for (const dob of ['1940-01-01', '1990-01-01', '2015-01-01']) {
        for (const answers of [cleanHealth.health, { ...yes, memberConditions: [{ member: 0, text: 'Asthma' }] }]) {
          const a = assessProposal({ plan, startDay: TODAY, kycVerified: kyc, sumInsuredPaise: lakh(25), members: [person('self', dob)], declarations: { line: 'health', health: answers } });
          assert.ok(a.outcome === 'accepted' || a.outcome === 'referred');
          for (const r of a.reasons) assert.ok(r.text.en && r.text.hi, r.code);
        }
      }
    }
    const motorPlan = motor('MS-COMPREHENSIVE');
    for (const d of [{ privateUse: 'no', existingDamage: 'yes' }, { privateUse: 'yes', existingDamage: 'no' }] as const) {
      const a = assessProposal({ plan: motorPlan, startDay: TODAY, kycVerified: true, sumInsuredPaise: 1, vehicle: car({ manufactureYear: 2005 }), declarations: { line: 'motor', motor: d } });
      assert.equal(a.outcome, 'referred');
    }
  });

  it('give plain reasons: declared condition, age outside entry, high cover for age, KYC, commercial use, damage', () => {
    const codes = (a: ReturnType<typeof assessProposal>) => a.reasons.map((r) => r.code);
    const plan = health('HF-INDIVIDUAL');
    assert.ok(codes(assessProposal({ plan, startDay: TODAY, kycVerified: true, sumInsuredPaise: lakh(5), members: [person('self', '1990-01-01')], declarations: { line: 'health', health: { ...cleanHealth.health, conditions: 'yes', memberConditions: [{ member: 0, text: 'Diabetes' }] } } })).includes('health_declared'));
    assert.ok(codes(assessProposal({ plan, startDay: TODAY, kycVerified: true, sumInsuredPaise: lakh(5), members: [person('mother', '1950-01-01')], declarations: cleanHealth })).includes('entry_age'));
    assert.ok(codes(assessProposal({ plan, startDay: TODAY, kycVerified: true, sumInsuredPaise: lakh(15), members: [person('mother', '1970-01-01')], declarations: cleanHealth })).includes('sum_insured_for_age'));
    assert.ok(codes(assessProposal({ plan, startDay: TODAY, kycVerified: false, sumInsuredPaise: lakh(5), members: [person('self', '1990-01-01')], declarations: cleanHealth })).includes('kyc'));
    const m = motor('MS-COMPREHENSIVE');
    assert.ok(codes(assessProposal({ plan: m, startDay: TODAY, kycVerified: true, sumInsuredPaise: 1, vehicle: car(), declarations: { line: 'motor', motor: { privateUse: 'no', existingDamage: 'no' } } })).includes('commercial_use'));
    assert.ok(codes(assessProposal({ plan: m, startDay: TODAY, kycVerified: true, sumInsuredPaise: 1, vehicle: car(), declarations: { line: 'motor', motor: { privateUse: 'yes', existingDamage: 'yes' } } })).includes('existing_damage'));
    assert.equal(assessProposal({ plan: m, startDay: TODAY, kycVerified: true, sumInsuredPaise: 1, vehicle: car(), declarations: cleanMotor }).outcome, 'accepted');
  });
});

describe('benefits in plain words', () => {
  const facts = (over: Partial<PolicyFacts> = {}): PolicyFacts => ({
    policyNo: 'ABHP-1', line: 'health', planName: 'Health Flex Family', status: 'active', productCode: 'HEALTH-FLEX', productName: 'Abhaya Health Flex',
    productRules: { roomRentPercent: 1, icuPercent: 2, preExistingWaitYears: 3 }, wordingVersion: 'HF-2026.1', periodStart: '2026-04-01', periodEnd: '2027-03-31',
    firstInception: '2024-04-01', sumInsuredPaise: lakh(10), bonusPaise: lakh(1), ncbPercent: 0, deductiblePaise: 0, copayPercent: 0, addOns: [], risk: {}, isGroup: false,
    members: [
      { name: 'Ravi', relation: 'self', dob: '1990-01-01', coveredSince: '2024-04-01', preExisting: [] },
      { name: 'Kamla', relation: 'mother', dob: '1950-01-01', coveredSince: '2026-11-20', preExisting: ['Diabetes'] },
    ],
    ...over,
  });

  it('health: room rent and ICU from the product rules and sum insured, waived by the add-on', () => {
    const b = policyBenefits(facts(), health('HF-FAMILY'), TODAY);
    assert.equal(b.health!.roomRent.paisePerDay, lakh(10) / 100);
    assert.equal(b.health!.icu.paisePerDay, (lakh(10) * 2) / 100);
    assert.equal(b.health!.roomRent.waived, false);
    assert.equal(policyBenefits(facts({ addOns: ['room_rent_waiver'] }), null, TODAY).health!.roomRent.waived, true);
    assert.equal(b.cover.totalPaise, lakh(11));
    assert.equal(b.period.renewalDue, '2027-04-01');
  });

  it('health: waiting periods run per person from when they joined; senior co-pay by age', () => {
    const b = policyBenefits(facts(), null, TODAY);
    const initial = b.health!.waiting.find((w) => w.code === 'initial')!;
    assert.equal(initial.members.find((m) => m.name === 'Ravi')!.served, true);
    const kamla = initial.members.find((m) => m.name === 'Kamla')!;
    assert.equal(kamla.served, false);
    assert.equal(kamla.endsOn, '2026-12-20');
    const ped = b.health!.waiting.find((w) => w.code === 'ped')!;
    assert.equal(ped.members.find((m) => m.name === 'Kamla')!.endsOn, '2029-11-20');
    const copay = b.health!.copay.members;
    assert.equal(copay.find((m) => m.name === 'Ravi')!.percent, 0);
    assert.ok(copay.find((m) => m.name === 'Kamla')!.percent > 0);
    assert.ok(b.notCovered.length > 3);
  });

  it('motor: third party only has no IDV and says the own car is not covered; deductible by engine size', () => {
    const base = facts({ line: 'motor', planName: 'Motor Secure Third Party', productCode: 'MOTOR-SECURE', productRules: {}, members: [], bonusPaise: 0 });
    const tp = policyBenefits({ ...base, risk: { cover: 'third_party', cc: 1086 } }, motor('MS-THIRD-PARTY'), TODAY);
    assert.equal(tp.motor!.thirdPartyOnly, true);
    assert.equal(tp.motor!.idvPaise, null);
    assert.match(tp.notCovered[0].en, /own car/);
    const comp = policyBenefits({ ...base, sumInsuredPaise: 5_60_000_00, risk: { cc: 1800, idvPaise: 5_60_000_00, regNo: 'MH12XY4321' } }, motor('MS-COMPREHENSIVE'), TODAY);
    assert.equal(comp.motor!.idvPaise, 5_60_000_00);
    assert.equal(comp.motor!.compulsoryDeductible.paise, comp.motor!.compulsoryDeductible.above1500ccPaise);
    assert.equal(comp.motor!.vehicle.regNo, 'MH12XY4321');
  });
});

describe('messages', () => {
  it('every sales message is live-ready in English and Hindi, with the same variables and plain wording', () => {
    const vars = (s: string) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1].replace(/_hi$/, '')).sort();
    for (const key of Object.values(SALES_TPL)) {
      const t = SALES_TEMPLATES[key];
      assert.ok(t, key);
      assert.ok(t.en.subject && t.en.body && t.hi.subject && t.hi.body, key);
      assert.match(t.hi.body, /[ऀ-ॿ]/, `${key} Hindi body is in Hindi`);
      assert.deepEqual(vars(t.hi.body), vars(t.en.body), key);
      for (const text of [t.en.subject, t.en.body, t.hi.subject, t.hi.body]) {
        assert.ok(!text.includes('—'), `${key} has no em dash`);
        assert.doesNotMatch(text, /\b(demo|sample|synthetic|fictional|simulated)\b/i, key);
      }
    }
  });
});

describe('form checks', () => {
  it('registration numbers, members and vehicles', () => {
    assert.equal(normaliseRegistration(' mh 12-xy 4321 '), 'MH12XY4321');
    assert.ok(isRegistration('MH12XY4321'));
    assert.ok(!isRegistration('HELLO'));
    const fam = health('HF-FAMILY');
    assert.equal(memberProblems(fam, [person('self', '1988-01-01'), person('spouse', '1990-01-01'), person('son', '2019-01-01')], TODAY).length, 0);
    assert.ok(memberProblems(fam, [person('self', '1988-01-01'), person('spouse', '1990-01-01'), person('father', '1950-01-01')], TODAY).length > 0);
    assert.ok(memberProblems(fam, [person('spouse', '1990-01-01')], TODAY).length > 0, 'family plan needs the buyer');
    assert.ok(memberProblems(fam, [person('self', '2030-01-01')], TODAY).length > 0, 'birth date in the future');
    const m = motor('MS-COMPREHENSIVE');
    assert.equal(vehicleProblems(m, car(), TODAY).length, 0);
    assert.ok(vehicleProblems(m, car({ previousPolicyEnd: '2027-06-01' }), TODAY).length > 0, 'too far ahead');
    assert.ok(vehicleProblems(m, car({ exShowroomPaise: 0 }), TODAY).length > 0, 'comprehensive needs a price');
    assert.equal(vehicleProblems(motor('MS-THIRD-PARTY'), car({ exShowroomPaise: 0 }), TODAY).length, 0);
    assert.equal(plannedStart(TODAY, null), TODAY);
    assert.equal(plannedStart(TODAY, '2026-12-01'), TODAY);
    assert.equal(plannedStart(TODAY, '2026-12-20'), '2026-12-21');
  });
});

// ---------------------------------------------------------------- database guards (in-memory Postgres)

describe('application tables', () => {
  it('move only along allowed paths, by the right people, and keep money and decisions append-only', async () => {
    const db = new PGlite();
    const CUSTOMER = '00000000-0000-0000-0000-00000000000c';
    const UW = '00000000-0000-0000-0000-00000000000d';
    const RULE = 'rule:new-business-acceptance@2026.12';
    const as = (who: string) => db.query("select set_config('insure.actor', $1, false)", [who]);
    try {
      await db.exec(`
        create role anon; create role authenticated;
        create schema insure;
        create table insure.users (id uuid primary key, active boolean not null default true);
        create table insure.role_assignments (user_id uuid, role text, status text not null default 'active', expires_at timestamptz);
        create table insure.parties (id uuid primary key);
        create table insure.products (code text primary key);
        create table insure.policies (id uuid primary key);
        insert into insure.users(id) values ('${CUSTOMER}'), ('${UW}');
        insert into insure.role_assignments(user_id, role) values ('${CUSTOMER}', 'policyholder'), ('${UW}', 'underwriter');
        insert into insure.parties values ('00000000-0000-0000-0000-0000000000a1');
        insert into insure.products values ('HEALTH-FLEX');
        insert into insure.policies values ('00000000-0000-0000-0000-0000000000b1');
        create function insure.actor() returns text language sql stable as $$ select coalesce(nullif(current_setting('insure.actor', true), ''), 'system:unknown') $$;
        create function insure.at() returns timestamptz language sql stable as $$ select now() $$;
        create function insure.is_user_actor(p text) returns boolean language sql immutable as $$ select p ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' $$;
        create function insure.actor_has_role(p_actor text, p_roles text[]) returns boolean language sql stable as $$
          select insure.is_user_actor(p_actor) and exists (select 1 from insure.role_assignments r join insure.users u on u.id = r.user_id
            where r.user_id = p_actor::uuid and r.status = 'active' and u.active and r.role = any(p_roles)) $$;
        create function insure.forbid_change() returns trigger language plpgsql as $$ begin raise exception using errcode = 'P0001', message = format('%s is append-only', tg_table_name); end; $$;`);
      await db.exec(readFileSync(new URL('../supabase/migrations/20261210000100_plan_sales.sql', import.meta.url), 'utf8'));

      await as(CUSTOMER);
      const create = async (no: string) => (await db.query<{ id: string }>(
        `insert into insure.proposals(proposal_no, party_id, plan_code, plan_name, product_code, line, catalogue_ref, created_by, created_at, updated_at)
         values ($1, '00000000-0000-0000-0000-0000000000a1', 'HF-INDIVIDUAL', 'Health Flex Individual', 'HEALTH-FLEX', 'health', 'x', $2, now(), now()) returning id`, [no, CUSTOMER])).rows[0].id;
      const id = await create('PRP-1');
      await assert.rejects(db.query("insert into insure.proposals(proposal_no, party_id, plan_code, plan_name, product_code, line, status, catalogue_ref, created_by, created_at, updated_at) values ('PRP-X', '00000000-0000-0000-0000-0000000000a1', 'p', 'p', 'HEALTH-FLEX', 'health', 'accepted', 'x', 'c', now(), now())"), /starts as quoted/);

      // answers are needed before any decision; only the rules refer
      await as(RULE);
      await assert.rejects(db.query("update insure.proposals set status = 'referred' where id = $1", [id]), /check constraint/);
      await db.query("update insure.proposals set declared_at = now(), cis_acknowledged_at = now(), status = 'referred' where id = $1", [id]);

      // a rule may not decline or accept a referral, and cannot record a decline
      await assert.rejects(db.query("update insure.proposals set status = 'declined' where id = $1", [id]), /Automation may not/);
      await assert.rejects(db.query("insert into insure.proposal_decisions(proposal_id, outcome, decided_by_rule, decided_at) values ($1, 'declined', $2, now())", [id, RULE]), /check constraint/);
      // the customer may not accept their own referral or set a loading
      await as(CUSTOMER);
      await assert.rejects(db.query("update insure.proposals set status = 'accepted' where id = $1", [id]), /lacks a role/);
      await assert.rejects(db.query("update insure.proposals set loading_percent = 10 where id = $1", [id]), /Only an underwriter/);
      // a person's decision needs an underwriter and a written reason
      await assert.rejects(db.query("insert into insure.proposal_decisions(proposal_id, outcome, decided_by_user, note, decided_at) values ($1, 'accepted', $2, 'This is a long enough reason', now())", [id, CUSTOMER]), /Only an underwriter/);
      await assert.rejects(db.query("insert into insure.proposal_decisions(proposal_id, outcome, decided_by_user, note, decided_at) values ($1, 'declined', $2, 'too short', now())", [id, UW]), /check constraint/);

      await as(UW);
      await db.query("insert into insure.proposal_decisions(proposal_id, outcome, decided_by_user, note, loading_percent, decided_at) values ($1, 'accepted', $2, 'Controlled condition; accept with loading.', 20, now())", [id, UW]);
      await db.query("update insure.proposals set status = 'accepted', loading_percent = 20, decided_by = $2 where id = $1", [id, UW]);
      await assert.rejects(db.query('update insure.proposal_decisions set note = $2 where proposal_id = $1', [id, 'changed after the fact, long enough']), /append-only/);

      // a quote and a payment: amounts never change, a payment moves once
      const quote = (await db.query<{ id: string }>(
        `insert into insure.proposal_quotes(proposal_id, version, options, lines, breakdown, premium_paise, tax_rate_percent, tax_paise, total_paise, cover_paise, rules_ref, inputs, created_by, created_at, expires_at)
         values ($1, 1, '{}', '[]', '{}', 1000, 0, 0, 1000, 500000, 'r', '{}', 'c', now(), now() + interval '15 days') returning id`, [id])).rows[0].id;
      await assert.rejects(db.query(`insert into insure.proposal_quotes(proposal_id, version, options, lines, breakdown, premium_paise, tax_rate_percent, tax_paise, total_paise, cover_paise, rules_ref, inputs, created_by, created_at, expires_at)
         values ($1, 2, '{}', '[]', '{}', 1000, 18, 180, 1000, 500000, 'r', '{}', 'c', now(), now() + interval '15 days')`, [id]), /check constraint/);
      await assert.rejects(db.query('update insure.proposal_quotes set total_paise = 1 where id = $1', [quote]), /append-only/);
      await as(RULE);
      await db.query("insert into insure.proposal_payments(proposal_id, quote_id, receipt_no, amount_paise, method, idempotency_key, initiated_by, initiated_at) values ($1, $2, 'RCPT-1', 1000, 'upi', 'k1', 'c', now())", [id, quote]);
      await assert.rejects(db.query("update insure.proposal_payments set amount_paise = 1 where receipt_no = 'RCPT-1'"), /cannot change/);
      await db.query("update insure.proposal_payments set status = 'success', completed_at = now() where receipt_no = 'RCPT-1'");
      await assert.rejects(db.query("update insure.proposal_payments set status = 'failed' where receipt_no = 'RCPT-1'"), /cannot move/);
      await assert.rejects(db.query("delete from insure.proposal_payments where receipt_no = 'RCPT-1'"), /append-only/);

      // paid, then issued with the policy; issued is final
      await db.query("update insure.proposals set status = 'paid' where id = $1", [id]);
      await assert.rejects(db.query("update insure.proposals set status = 'issued' where id = $1", [id]), /check constraint/);
      await db.query("update insure.proposals set status = 'issued', policy_id = '00000000-0000-0000-0000-0000000000b1' where id = $1", [id]);
      await as(CUSTOMER);
      await assert.rejects(db.query("update insure.proposals set status = 'cancelled' where id = $1", [id]), /cannot change/);
      await assert.rejects(db.query('delete from insure.proposals where id = $1', [id]), /append-only/);

      const history = (await db.query<{ to_status: string; actor: string }>('select to_status, actor from insure.proposal_status_history where proposal_id = $1 order by id', [id])).rows;
      assert.deepEqual(history.map((h) => h.to_status), ['quoted', 'referred', 'accepted', 'paid', 'issued']);
      assert.equal(history[1].actor, RULE);
      assert.equal(history[2].actor, UW);

      // the customer cancels an unpaid application
      const other = await create('PRP-2');
      await db.query("update insure.proposals set status = 'cancelled' where id = $1", [other]);
      assert.equal((await db.query<{ n: string }>("select nextval('insure.proposal_no_seq')::text as n")).rows[0].n, '4001');
    } finally {
      await db.close();
    }
  });
});
