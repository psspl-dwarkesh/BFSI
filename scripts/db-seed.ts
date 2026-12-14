// Demo seed (§18.5). Populates the private `insure` schema with a synthetic, fictional insurer — Abhaya Insurance
// (demo) — so every page shows life, not emptiness. All data is made up; every clock is relative to the moment the
// seed runs, so countdowns move on screen. Run with `npm run seed:demo` (add `--reset` to wipe first; the seed wipes
// the insure schema every run anyway). Triggers are bypassed inside one transaction (session_replication_role), so
// rows land in their final demo state; status-history, ledger and audit rows are written here by hand.
//
// SYNTHETIC DATA ONLY. No real person, hospital, vehicle, bank account or medical record. Names, numbers and
// amounts are invented for the demo and carry sample labels in the UI.

import { createHash, createHmac, randomUUID } from 'node:crypto';
import { connectDatabase } from './database.mjs';
import { ensureDemoMobiles, ensureLiveConfig } from './config-catalogue.ts';
import { ROLE_PASSWORD } from '../src/server/auth/sign-in-password.ts';
import { inControlGroup } from '../src/server/domain/renewals/rules.ts';
import { DEFAULT_PLAN_CATALOGUE, PLAN_CATALOGUE_KEY, findPlan } from '../src/server/domain/sales/catalogue.ts';
import { priceSale } from '../src/server/domain/sales/pricing.ts';
import { assessProposal, SALES_ACCEPTANCE_RULES_ID } from '../src/server/domain/sales/underwriting.ts';
import { SALES_TEMPLATES } from '../src/server/domain/sales/templates.ts';

// ------------------------------------------------------------------ helpers

const now = new Date();
const ISO = (d: Date) => d.toISOString();
const mins = (n: number) => n * 60_000;
const hours = (n: number) => n * 3_600_000;
const days = (n: number) => n * 86_400_000;
const ago = (ms: number) => ISO(new Date(now.getTime() - ms));
const ahead = (ms: number) => ISO(new Date(now.getTime() + ms));
const dayAgo = (n: number) => ago(days(n));
const dayAhead = (n: number) => ahead(days(n));
/** IST calendar date (YYYY-MM-DD) offset by n days from now. */
const dateOff = (n: number) => {
  const d = new Date(now.getTime() + days(n) + hours(5.5));
  return d.toISOString().slice(0, 10);
};
const rupees = (n: number) => Math.round(n * 100); // → paise
const lakh = (n: number) => rupees(n * 100_000);

/** Pre-auth, payment and bank instruction numbers follow the claim number (CLM-104209 → PA-104209, PAY-104209). */
const recordNo = (c: { claimNo: string | null; key: string }) => (c.claimNo ? c.claimNo.replace(/^CLM-/, '') : c.key);
/** Deterministic uuid from a label, so FKs are stable and reseeds are repeatable. */
const uid = (label: string) => {
  const h = createHash('sha1').update(label).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

const pick = <T,>(arr: T[], i: number) => arr[i % arr.length];

// derived auth password, same scheme as src/server/auth/derive.ts (kept in step so personas can sign in)
const authSecret = () => process.env.AUTH_DERIVATION_SECRET ?? process.env.DATABASE_URL!;
const derivedPassword = (userId: string) => `In1!${createHmac('sha256', authSecret()).update(`insure-auth:${userId}`).digest('base64url').slice(0, 40)}`;

let client: import('pg').Client;

/** Parameterised INSERT from a plain object; undefined values are skipped (column default / null applies). */
async function ins(table: string, row: Record<string, unknown>) {
  const cols = Object.keys(row).filter((k) => row[k] !== undefined);
  const vals = cols.map((k) => serialise(row[k]));
  const ph = cols.map((_, i) => `$${i + 1}`);
  await client.query(`insert into insure.${table} (${cols.map((c) => `"${c}"`).join(', ')}) values (${ph.join(', ')})`, vals);
}
// text[] / uuid[] columns are passed pre-formatted via arr() (a string), so any raw JS array or object here is jsonb.
function serialise(v: unknown): unknown {
  if (v !== null && typeof v === 'object' && !(v instanceof Date)) return JSON.stringify(v);
  return v;
}
/** Postgres text[] literal. */
const arr = (items: string[]) => `{${items.map((s) => `"${s.replace(/"/g, '\\"')}"`).join(',')}}`;

// hash-chained audit, computed here since the chain trigger is bypassed during the seed
let prevHash: string | null = null;
async function audit(at: string, actor: string, action: string, recordType: string, recordRef: string | null, detail: Record<string, unknown> = {}, reason: string | null = null) {
  // Postgres renders the time and the jsonb, exactly as the chain trigger does, so seeded events verify like live ones.
  const { rows: [{ hash }] } = await client.query<{ hash: string }>(
    `select encode(sha256(convert_to(coalesce($1::text, 'genesis') || '|' || (($2::timestamptz at time zone 'UTC')::text || '+00') || '|' || $3 || '|' || $4 || '|' || $5
       || '|' || coalesce($6::text, '') || '|' || coalesce($7::text, '') || '|' || $8::jsonb::text, 'UTF8')), 'hex') as hash`,
    [prevHash, at, actor, action, recordType, recordRef, reason, JSON.stringify(detail)]);
  await ins('audit_events', { at, actor, actor_label: null, action, record_type: recordType, record_ref: recordRef, reason, detail, prev_hash: prevHash, hash });
  prevHash = hash;
}
// What each seeded cashless admission was for, so the hospital desk reads like a real one.
const PREAUTH_CASE: Record<string, { diagnosis: string; procedure: string; days: number }> = {
  reg1: { diagnosis: 'Dengue fever with thrombocytopenia', procedure: 'Medical management and platelet monitoring', days: 4 },
  appr1: { diagnosis: 'Acute appendicitis', procedure: 'Laparoscopic appendectomy', days: 3 },
  payproc1: { diagnosis: 'Symptomatic gallstones', procedure: 'Laparoscopic cholecystectomy', days: 2 },
  preauthrule1: { diagnosis: 'Viral fever with dehydration', procedure: 'IV fluids and observation (package)', days: 2 },
};


async function claimHistory(claimId: string, chain: Array<{ to: string; from: string | null; actor: string; reason?: string; at: string }>) {
  for (const h of chain) await ins('claim_status_history', { claim_id: claimId, from_status: h.from, to_status: h.to, actor: h.actor, reason: h.reason ?? null, at: h.at });
}

// ------------------------------------------------------------------ actor ids

const SYS = 'system:seed';

// customers
const C = {
  aarav: uid('party:aarav'), priya: uid('party:priya'), rahul: uid('party:rahul'),
  lakshmi: uid('party:lakshmi'), vikram: uid('party:vikram'), meena: uid('party:meena'),
};
const CU = {
  aarav: uid('user:aarav'), priya: uid('user:priya'), rahul: uid('user:rahul'),
  lakshmi: uid('user:lakshmi'), vikram: uid('user:vikram'), meena: uid('user:meena'),
};
// partners
const P = {
  hospA: uid('partner:hospA'), hospB: uid('partner:hospB'), garA: uid('partner:garA'), garB: uid('partner:garB'),
  surv: uid('partner:surv'), invest: uid('partner:invest'), agency: uid('partner:agency'),
};
// staff/partner users
const U = {
  agent: uid('user:agent'), hospDesk: uid('user:hospDesk'), garage: uid('user:garage'), surveyor: uid('user:surveyor'), investigator: uid('user:investigator'),
  processor: uid('user:processor'), senior: uid('user:senior'), manager: uid('user:manager'), medical: uid('user:medical'), motor: uid('user:motor'),
  fraud: uid('user:fraud'), finance: uid('user:finance'), renewal: uid('user:renewal'), retention: uid('user:retention'), underwriter: uid('user:underwriter'),
  grievance: uid('user:grievance'), contact: uid('user:contact'),
  comm1: uid('user:comm1'), comm2: uid('user:comm2'), comm3: uid('user:comm3'),
  userAdmin: uid('user:userAdmin'), rulesAdmin: uid('user:rulesAdmin'), thresholdAdmin: uid('user:thresholdAdmin'),
  securityAdmin: uid('user:securityAdmin'), auditor: uid('user:auditor'), networkAdmin: uid('user:networkAdmin'),
  templateAdmin: uid('user:templateAdmin'), modelOwner: uid('user:modelOwner'), integrationAdmin: uid('user:integrationAdmin'),
};

// ------------------------------------------------------------------ main

async function main() {
  client = await connectDatabase();
  try {
    await client.query('begin');
    await client.query('set local session_replication_role = replica');
    await wipe();
    await seedSettingsAndConfig();
    await seedProducts();
    await seedPartners();
    await seedPeople();
    // checklists, authority matrix and message templates the services read as live config; mobiles for OTP sign-in
    await ensureLiveConfig(client, now);
    await ensureDemoMobiles(client);
    // every role account signs in with its email (or mobile) and the shared role password
    await client.query(
      `insert into insure.user_passwords(user_id, hash)
       select id, extensions.crypt($1, extensions.gen_salt('bf')) from insure.users where persona is not null
       on conflict (user_id) do update set hash = excluded.hash, updated_at = now()`, [ROLE_PASSWORD]);
    await seedPolicies();
    await seedCatastrophe();
    await seedClaims();
    await seedFraud();
    await seedRenewals();
    await seedGrievances();
    await seedCommunicationsAndConsents();
    await seedTasks();
    await seedModels();
    await seedPlans();
    // move numbering sequences past the seeded numbers so records created in the app never collide
    await client.query(
      `select setval('insure.claim_no_seq', 104300), setval('insure.renewal_no_seq', $1::bigint),
              setval('insure.grievance_no_seq', 2300), setval('insure.investigation_no_seq', 3400)`, [renewalSeq + 10]);
    await client.query("update insure.settings set value = to_jsonb($1::text), updated_at = now() where key = 'seeded_at'", [ISO(now)]);
    await client.query('commit');
    console.log('Seed complete.');
  } catch (e) {
    await client.query('rollback');
    throw e;
  } finally {
    await client.end();
  }
}

async function wipe() {
  // delete auth users this app created, then truncate every insure table
  await client.query("delete from auth.identities where user_id in (select id from auth.users where raw_user_meta_data->>'insure_portal' = 'true')");
  await client.query("delete from auth.users where raw_user_meta_data->>'insure_portal' = 'true'");
  const { rows } = await client.query<{ tablename: string }>("select tablename from pg_tables where schemaname = 'insure'");
  const keep = new Set(['settings', 'claim_transitions', 'renewal_transitions']);
  const names = rows.map((r) => r.tablename).filter((t) => !keep.has(t));
  await client.query(`truncate ${names.map((t) => `insure.${t}`).join(', ')} restart identity cascade`);
}

async function ensureAuth(id: string, email: string) {
  const password = derivedPassword(id);
  await client.query(
    `insert into auth.users(id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, confirmation_token, recovery_token, email_change, email_change_token_new,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
     values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, extensions.crypt($3, extensions.gen_salt('bf')), now(), '', '', '', '',
        '{"provider":"email","providers":["email"]}', '{"insure_portal":true}', now(), now())
     on conflict (id) do nothing`, [id, email, password]);
  await client.query(
    `insert into auth.identities(provider_id, user_id, identity_data, provider, created_at, updated_at)
     values ($1::text, $1::uuid, jsonb_build_object('sub', $1::text, 'email', $2::text, 'email_verified', true), 'email', now(), now())
     on conflict do nothing`, [id, email]);
}

// ------------------------------------------------------------------ settings + config

async function seedSettingsAndConfig() {
  // settings rows were truncated-kept; ensure the demo ones exist
  for (const [key, value] of [['clock_offset_seconds', '0'], ['demo_mode', 'true'], ['failure_toggles', '{}'], ['catastrophe_mode', 'null'], ['seeded_at', JSON.stringify(ISO(now))]] as const) {
    await client.query('insert into insure.settings(key, value) values ($1, $2::jsonb) on conflict (key) do update set value = excluded.value', [key, value]);
  }

  const claimThresholds = {
    stpCapPaise: { cashless: lakh(1), reimbursement: rupees(50000), own_damage: rupees(50000) },
    fastLaneMaxPaise: rupees(25000), standardMaxPaise: lakh(2), confidenceThreshold: 0.75, amountConfidenceThreshold: 0.9,
    samplingRatePercent: 10, dailyStpCapPaise: lakh(50), providerDailyStpCapPaise: lakh(10), estimateTolerancePercent: 10,
    partnerAccessDaysAfterClosure: 30, coolingOffDays: 2, queryDeadlineDays: 15, queryReminderDays: [1, 3, 7], bankRatePercent: 6.5,
    investigationDays: 30, outerBounds: { stpCapMaxPaise: lakh(5), samplingMinPercent: 5, confidenceMin: 0.6 },
    paymentLimits: { perTransactionMaxPaise: lakh(20), perPayeeDailyMaxPaise: lakh(30), perReleaserDailyMaxPaise: lakh(50), autoReleaseMaxPaise: lakh(1) },
    nameMatchMinScore: 80, totalLossPercentOfIdv: 75, surveyThresholdPaise: rupees(50000),
  };
  const sla = {
    registration: { minutes: 15, label: 'Acknowledge a new claim', regulatory: false },
    cashless_initial: { hours: 1, escalateAtMinutes: 45, label: 'Cashless pre-authorisation', regulatory: true },
    cashless_enhancement: { hours: 1, label: 'Enhancement decision', regulatory: true },
    discharge: { hours: 3, escalateAtMinutes: 150, label: 'Final discharge approval', regulatory: true },
    cashless_settlement: { days: 15, label: 'Cashless claim settlement', regulatory: true },
    reimbursement_settlement: { days: 15, label: 'Reimbursement settlement', regulatory: true },
    motor_settlement: { days: 30, label: 'Motor claim settlement', regulatory: true },
    theft_settlement: { days: 90, label: 'Theft claim settlement', regulatory: true },
    survey_report: { days: 15, label: 'Surveyor report', regulatory: true },
    query_response: { days: 15, label: 'Customer query window', regulatory: false },
    grievance_resolution: { days: 14, escalateAtMinutes: 14 * 1440, label: 'Grievance resolution', regulatory: true },
    preauth_review: { hours: 1, label: 'Pre-auth review', regulatory: true },
  };
  const renewalThresholds = {
    highValueThresholdPaise: lakh(1), weeklyContactCap: 3, offerBudgetPaise: lakh(10), discountCapPercent: 15,
    seniorCapPercent: 10, quoteValidityDays: 30, leadUntouchedDays: 7, controlGroupPercent: 10, renewalWindowDays: 90,
  };
  const offers = {
    offers: [
      { code: 'LOYALTY5', label: '5% loyalty discount', kind: 'discount_percent', value: 5, maxPercent: 15, eligibility: 'tenure>=3', why: 'Three or more years with us' },
      { code: 'CLAIMFREE', label: 'Claim-free 7% off', kind: 'discount_percent', value: 7, maxPercent: 15, eligibility: 'claim_free', why: 'No claims last term' },
      { code: 'EMI', label: 'Pay in instalments', kind: 'instalments', value: 4, maxPercent: 0, eligibility: 'premium>=15000', why: 'Spread the premium over the year' },
    ], budgetPaise: lakh(10),
  };
  const addons = { health: ['opd', 'maternity', 'critical_illness', 'room_rent_waiver'], motor: ['zero_dep', 'engine_protect', 'roadside', 'consumables'] };

  await liveConfig('threshold', 'claims', claimThresholds, U.thresholdAdmin, 'Initial claims thresholds');
  await liveConfig('sla', 'regulatory', sla, U.thresholdAdmin, 'Regulatory promise clocks');
  await liveConfig('threshold', 'renewals', renewalThresholds, U.thresholdAdmin, 'Renewal thresholds');
  await liveConfig('offer', 'renewal_offers', offers, U.rulesAdmin, 'Retention offer catalogue');
  await liveConfig('rule_set', 'renewal_addons', addons, U.rulesAdmin, 'Add-ons offered per line');

  // a draft and an approved version so the admin lifecycle pages (A2/A3) show movement
  await ins('config_items', {
    id: uid('cfg:threshold:claims:draft'), kind: 'threshold', key: 'claims', version: 2, state: 'draft',
    body: { ...claimThresholds, samplingRatePercent: 12 }, reason: 'Raise STP audit sampling to 12%', author: U.userAdmin, business_owner_id: U.manager, created_at: dayAgo(1),
  });
}

/** The accountable business owner of a rule or limit: renewals sit with renewal operations, the rest with the claims manager. */
function businessOwnerFor(kind: string, key: string): string {
  if (key === 'plan_catalogue' || key.startsWith('sales.')) return U.underwriter;
  if (kind === 'offer' || kind === 'cadence' || key.startsWith('renewal')) return U.renewal;
  if (kind === 'template' && key.startsWith('grievance.')) return U.grievance;
  return U.manager;
}

async function liveConfig(kind: string, key: string, body: unknown, author: string, reason: string) {
  await ins('config_items', {
    id: uid(`cfg:${kind}:${key}`), kind, key, version: 1, state: 'live', body, reason, author, business_owner_id: businessOwnerFor(kind, key),
    approver: U.rulesAdmin === author ? U.manager : U.rulesAdmin, third_eye: null,
    effective_from: dayAgo(30), created_at: dayAgo(31), approved_at: dayAgo(30), live_at: dayAgo(30),
  });
}

// ------------------------------------------------------------------ products

async function seedProducts() {
  await ins('products', {
    code: 'HEALTH-FLEX', line: 'health', name: 'Abhaya Health Flex', wording_version: 'HF-2026.1',
    rules: { graceCover: false, graceDaysMonthly: 15, graceDaysOther: 30, moratoriumMonths: 60, roomRentPercent: 1, icuPercent: 2, preExistingWaitYears: 3 },
  });
  await ins('products', {
    code: 'MOTOR-SECURE', line: 'motor', name: 'Abhaya Motor Secure', wording_version: 'MS-2026.1',
    rules: { graceCover: false, ncbSlabs: [20, 25, 35, 45, 50], compulsoryDeductiblePaise: rupees(1000), surveyThresholdPaise: rupees(50000) },
  });
}

// ------------------------------------------------------------------ partners

async function seedPartners() {
  const common = { empanelment_status: 'active', agreement_accepted_at: dayAgo(400), created_at: dayAgo(400), updated_at: dayAgo(10) };
  await ins('partners', { id: P.hospA, partner_no: 'HOSP-9001', type: 'hospital', name: 'Sunrise Multispecialty Hospital', city: 'Pune', region: 'west', address: '12 MG Road, Pune', lat: 18.5204, lng: 73.8567, phone_masked: '+91 98••• ••210', cashless_status: 'live', category: 'A', risk_score: 18, scorecard: { tat_hours: 2.4, dispute_rate: 0.03 }, ...common });
  await ins('partners', { id: P.hospB, partner_no: 'HOSP-9002', type: 'hospital', name: 'CityCare Hospital', city: 'Mumbai', region: 'west', address: '5 Hill Road, Bandra', lat: 19.0544, lng: 72.8402, phone_masked: '+91 98••• ••455', cashless_status: 'suspended', category: 'B', risk_score: 62, scorecard: { tat_hours: 5.1, dispute_rate: 0.11 }, details: { services: ['cashless', 'reimbursement'] }, ...common });
  await ins('partners', { id: P.garA, partner_no: 'GAR-7001', type: 'garage', name: 'AutoFix Garage', city: 'Pune', region: 'west', address: '88 Nagar Road', lat: 18.55, lng: 73.9, phone_masked: '+91 99••• ••771', cashless_status: 'live', category: 'preferred', risk_score: 22, ...common });
  await ins('partners', { id: P.garB, partner_no: 'GAR-7002', type: 'garage', name: 'SpeedWorks Motors', city: 'Mumbai', region: 'west', address: '14 Link Road', lat: 19.1, lng: 72.83, phone_masked: '+91 99••• ••902', cashless_status: 'live', category: 'standard', risk_score: 30, details: { services: ['cashless', 'reimbursement'] }, ...common });
  await ins('partners', { id: P.surv, partner_no: 'SURV-5001', type: 'surveyor', name: 'R. Deshpande Surveyors', city: 'Pune', region: 'west', phone_masked: '+91 98••• ••330', cashless_status: 'not_applicable', risk_score: 15, ...common });
  await ins('partners', { id: P.invest, partner_no: 'INV-4001', type: 'investigator', name: 'SecureCheck Investigations', city: 'Mumbai', region: 'west', phone_masked: '+91 98••• ••640', cashless_status: 'not_applicable', risk_score: 12, ...common });
  await ins('partners', { id: P.agency, partner_no: 'AGY-3001', type: 'agency', name: 'Kumar Insurance Advisors', city: 'Pune', region: 'west', phone_masked: '+91 90••• ••120', cashless_status: 'not_applicable', risk_score: 10, ...common });

  await ins('partner_rate_cards', { partner_id: P.hospA, version: 1, effective_from: dateOff(-400), rates: { room_general: rupees(4000), room_icu: rupees(12000), knee_replacement: lakh(2.2) }, state: 'live', prepared_by: U.networkAdmin, approved_by: U.manager });
  await ins('announcements', { audience: 'hospital', title: 'Updated discharge SLA', body: 'Final bills must be uploaded within 3 hours of discharge request.', published_at: dayAgo(5) });
}

// ------------------------------------------------------------------ people (parties, users, roles, auth)

type UserSpec = { id: string; email: string; name: string; kind: 'customer' | 'partner' | 'staff' | 'admin'; title: string; persona: string; roles: string[]; partyId?: string; partnerId?: string; lines?: string[]; regions?: string[]; authority?: number; inactive?: boolean };

async function seedPeople() {
  // ---- customers (parties + policyholder users)
  const customers: Array<{ id: string; uid: string; no: string; name: string; mobile: string; email: string; dob: string; city: string; lang: 'en' | 'hi'; persona: string }> = [
    { id: C.aarav, uid: CU.aarav, no: 'CUST-10001', name: 'Aarav Sharma', mobile: '9876543210', email: 'aarav@abhaya.example', dob: '1988-04-12', city: 'Pune', lang: 'en', persona: 'cust-clean' },
    { id: C.priya, uid: CU.priya, no: 'CUST-10002', name: 'Priya Patel', mobile: '9876543211', email: 'priya@abhaya.example', dob: '1991-09-03', city: 'Mumbai', lang: 'en', persona: 'cust-midclaim' },
    { id: C.rahul, uid: CU.rahul, no: 'CUST-10003', name: 'Rahul Verma', mobile: '9876543212', email: 'rahul@abhaya.example', dob: '1983-01-22', city: 'Pune', lang: 'hi', persona: 'cust-appeal' },
    { id: C.lakshmi, uid: CU.lakshmi, no: 'CUST-10004', name: 'Lakshmi Iyer', mobile: '9876543213', email: 'lakshmi@abhaya.example', dob: '1952-06-18', city: 'Chennai', lang: 'en', persona: 'cust-senior' },
    { id: C.vikram, uid: CU.vikram, no: 'CUST-10005', name: 'Vikram Singh', mobile: '9876543214', email: 'vikram@abhaya.example', dob: '1990-11-30', city: 'Delhi', lang: 'hi', persona: 'cust-lapsed' },
    { id: C.meena, uid: CU.meena, no: 'CUST-10006', name: 'Meena Nair', mobile: '9876543215', email: 'meena@abhaya.example', dob: '1994-02-14', city: 'Bengaluru', lang: 'en', persona: 'cust-group' },
  ];
  for (const c of customers) {
    await ins('parties', { id: c.id, party_no: c.no, type: 'person', name: c.name, dob: c.dob, gender: null, mobile: c.mobile, email: c.email, address: `${c.city}`, city: c.city, region: 'west', language: c.lang, kyc_status: 'verified', kyc_verified_at: dayAgo(300), preferred_channel: 'whatsapp' });
    await userRow({ id: c.uid, email: c.email, name: c.name, kind: 'customer', title: 'Policyholder', persona: c.persona, roles: ['policyholder'], partyId: c.id });
    await ins('login_events', { user_id: c.uid, device: 'Android app', method: 'otp', at: dayAgo(1) });
    await ins('consents', { party_id: c.id, purpose: 'claims_service', action: 'grant', source: 'onboarding', actor: c.uid, at: dayAgo(300) });
    await ins('consents', { party_id: c.id, purpose: 'renewal_reminders', action: 'grant', source: 'onboarding', actor: c.uid, at: dayAgo(300) });
    await ins('consents', { party_id: c.id, purpose: 'whatsapp', action: 'grant', source: 'onboarding', actor: c.uid, at: dayAgo(300) });
  }
  // Meena is a corporate_hr for her group policy too
  await ins('role_assignments', { user_id: CU.meena, role: 'corporate_hr', status: 'active', granted_by: U.userAdmin, approved_by: U.securityAdmin, granted_at: dayAgo(200) });

  // ---- partner & staff & admin users
  const staff: UserSpec[] = [
    { id: U.agent, email: 'agent@abhaya.example', name: 'Suresh Kumar', kind: 'partner', title: 'Agent / POSP', persona: 'partner-agent', roles: ['agent'], partnerId: P.agency, regions: ['west'] },
    { id: U.hospDesk, email: 'hospital@abhaya.example', name: 'Anita Rao', kind: 'partner', title: 'Hospital insurance desk', persona: 'partner-hospital', roles: ['hospital_desk'], partnerId: P.hospA },
    { id: U.garage, email: 'garage@abhaya.example', name: 'Imran Shaikh', kind: 'partner', title: 'Garage service advisor', persona: 'partner-garage', roles: ['garage'], partnerId: P.garA },
    { id: U.surveyor, email: 'surveyor@abhaya.example', name: 'Ramesh Deshpande', kind: 'partner', title: 'Motor surveyor', persona: 'partner-surveyor', roles: ['surveyor'], partnerId: P.surv, lines: ['motor'] },
    { id: U.investigator, email: 'investigator@abhaya.example', name: 'Farah Khan', kind: 'partner', title: 'SIU field investigator', persona: 'partner-investigator', roles: ['investigator'], partnerId: P.invest },

    { id: U.contact, email: 'contact@abhaya.example', name: 'Neha Joshi', kind: 'staff', title: 'Contact centre', persona: 'ops-contact', roles: ['contact_centre'] },
    { id: U.processor, email: 'processor@abhaya.example', name: 'Sanjay Gupta', kind: 'staff', title: 'Claims processor', persona: 'ops-processor', roles: ['claims_processor'], authority: rupees(50000) },
    { id: U.senior, email: 'senior@abhaya.example', name: 'Deepa Menon', kind: 'staff', title: 'Senior processor', persona: 'ops-senior', roles: ['senior_processor'], authority: lakh(2) },
    { id: U.manager, email: 'manager@abhaya.example', name: 'Arjun Reddy', kind: 'staff', title: 'Claims manager', persona: 'ops-manager', roles: ['claims_manager'], authority: lakh(10) },
    { id: U.medical, email: 'medical@abhaya.example', name: 'Dr. Kavita Shah', kind: 'staff', title: 'Medical officer', persona: 'ops-medical', roles: ['medical_officer'], lines: ['health'], authority: lakh(3) },
    { id: U.motor, email: 'assessor@abhaya.example', name: 'Rohit Malhotra', kind: 'staff', title: 'Motor assessor', persona: 'ops-motor', roles: ['motor_assessor'], lines: ['motor'], authority: lakh(2) },
    { id: U.fraud, email: 'fraud@abhaya.example', name: 'Vivek Nair', kind: 'staff', title: 'Fraud investigator', persona: 'ops-fraud', roles: ['fraud_investigator'] },
    { id: U.finance, email: 'finance@abhaya.example', name: 'Pooja Agarwal', kind: 'staff', title: 'Finance officer', persona: 'ops-finance', roles: ['finance_officer'], authority: lakh(25) },
    { id: U.renewal, email: 'renewal@abhaya.example', name: 'Kiran Rao', kind: 'staff', title: 'Renewal operations', persona: 'ops-renewal', roles: ['renewal_ops'] },
    { id: U.retention, email: 'retention@abhaya.example', name: 'Sneha Pillai', kind: 'staff', title: 'Retention specialist', persona: 'ops-retention', roles: ['retention_specialist'] },
    { id: U.underwriter, email: 'underwriter@abhaya.example', name: 'Manish Jain', kind: 'staff', title: 'Underwriter', persona: 'ops-underwriter', roles: ['underwriter'] },
    { id: U.grievance, email: 'grievance@abhaya.example', name: 'Ritu Saxena', kind: 'staff', title: 'Grievance officer', persona: 'ops-grievance', roles: ['grievance_officer'], authority: lakh(1) },
    { id: U.comm1, email: 'committee1@abhaya.example', name: 'Dr. S. Krishnan', kind: 'staff', title: 'Review committee', persona: 'ops-committee1', roles: ['review_committee'], authority: lakh(50) },
    { id: U.comm2, email: 'committee2@abhaya.example', name: 'A. Banerjee', kind: 'staff', title: 'Review committee', persona: 'ops-committee2', roles: ['review_committee'], authority: lakh(50) },
    { id: U.comm3, email: 'committee3@abhaya.example', name: 'M. Fernandes', kind: 'staff', title: 'Review committee', persona: 'ops-committee3', roles: ['review_committee'], authority: lakh(50) },

    // One administrator holds every admin role; the operations manager is their second person (maker-checker). The
    // earlier single-purpose admin accounts stay in history, switched off.
    { id: U.userAdmin, email: 'admin@abhaya.example', name: 'Administrator', kind: 'admin', title: 'Administrator', persona: 'admin', roles: ['user_admin', 'security_admin', 'rules_configurator', 'threshold_owner', 'template_admin', 'network_admin', 'model_owner', 'integration_admin'] },
    { id: U.securityAdmin, email: 'security@abhaya.example', name: 'Admin: Security', kind: 'admin', title: 'Security admin', persona: 'admin-security', roles: ['security_admin'], inactive: true },
    { id: U.rulesAdmin, email: 'rules@abhaya.example', name: 'Admin: Rules', kind: 'admin', title: 'Rules configurator', persona: 'admin-rules', roles: ['rules_configurator'], inactive: true },
    { id: U.thresholdAdmin, email: 'thresholds@abhaya.example', name: 'Admin: Thresholds', kind: 'admin', title: 'Threshold owner', persona: 'admin-threshold', roles: ['threshold_owner'], inactive: true },
    { id: U.templateAdmin, email: 'templates@abhaya.example', name: 'Admin: Templates', kind: 'admin', title: 'Template admin', persona: 'admin-template', roles: ['template_admin'], inactive: true },
    { id: U.networkAdmin, email: 'network@abhaya.example', name: 'Admin: Network', kind: 'admin', title: 'Network admin', persona: 'admin-network', roles: ['network_admin'], inactive: true },
    { id: U.modelOwner, email: 'models@abhaya.example', name: 'Admin: Models', kind: 'admin', title: 'Model owner', persona: 'admin-model', roles: ['model_owner'], inactive: true },
    { id: U.integrationAdmin, email: 'integration@abhaya.example', name: 'Admin: Integrations', kind: 'admin', title: 'Integration admin', persona: 'admin-integration', roles: ['integration_admin'], inactive: true },
    { id: U.auditor, email: 'auditor@abhaya.example', name: 'Compliance Auditor', kind: 'admin', title: 'Compliance auditor', persona: 'admin-audit', roles: ['compliance_auditor'] },
  ];
  for (const s of staff) await userRow(s);
}

async function userRow(s: UserSpec) {
  await ins('users', {
    id: s.id, email: s.email, display_name: s.name, title: s.title, mobile: null, kind: s.kind,
    party_id: s.partyId ?? null, partner_id: s.partnerId ?? null,
    lines: arr(s.lines ?? ['health', 'motor']), regions: arr(s.regions ?? []),
    authority_limit_paise: s.authority ?? 0, persona: s.persona, active: !s.inactive, onboarded_at: dayAgo(300),
  });
  for (const role of s.roles) {
    // maker-checker: granted by the user admin, approved by the security admin (approver ≠ granter)
    await ins('role_assignments', { user_id: s.id, role, status: s.inactive ? 'revoked' : 'active', granted_by: U.userAdmin, approved_by: U.securityAdmin, granted_at: dayAgo(250), review_due_at: dayAhead(90) });
  }
  await ensureAuth(s.id, s.email);
}

// ------------------------------------------------------------------ policies + members

const POL = {
  aaravH: uid('pol:aaravH'), priyaH: uid('pol:priyaH'), rahulH: uid('pol:rahulH'), lakshmiH: uid('pol:lakshmiH'),
  vikramM: uid('pol:vikramM'), meenaG: uid('pol:meenaG'), aaravM: uid('pol:aaravM'),
};

async function seedPolicies() {
  // Aarav — clean health, renewal upcoming
  await policy({ id: POL.aaravH, no: 'ABHP-5001', party: C.aarav, product: 'HEALTH-FLEX', line: 'health', plan: 'Health Flex Family', si: lakh(10), cb: lakh(1), premium: rupees(18500), start: -320, end: 45, inception: -1150, agent: U.agent, eCard: 'ECARD-5001', members: [['Aarav Sharma', 'self', '1988-04-12'], ['Sita Sharma', 'spouse', '1990-07-19']] });
  // Aarav also a motor policy
  await policy({ id: POL.aaravM, no: 'ABMP-6001', party: C.aarav, product: 'MOTOR-SECURE', line: 'motor', plan: 'Motor Secure', si: lakh(6), premium: rupees(9200), ncb: 25, start: -200, end: 165, inception: -560, agent: U.agent, financier: null });
  // Priya — mid-claim health
  await policy({ id: POL.priyaH, no: 'ABHP-5002', party: C.priya, product: 'HEALTH-FLEX', line: 'health', plan: 'Health Flex Individual', si: lakh(5), cb: rupees(50000), premium: rupees(12800), start: -335, end: 30, inception: -800, agent: U.agent, eCard: 'ECARD-5002', members: [['Priya Patel', 'self', '1991-09-03']] });
  // Rahul — rejected/appeal health
  await policy({ id: POL.rahulH, no: 'ABHP-5003', party: C.rahul, product: 'HEALTH-FLEX', line: 'health', plan: 'Health Flex Family', si: lakh(7), premium: rupees(21000), start: -240, end: 125, inception: -980, agent: U.agent, eCard: 'ECARD-5003', members: [['Rahul Verma', 'self', '1983-01-22'], ['Anjali Verma', 'spouse', '1986-03-11'], ['Arnav Verma', 'son', '2014-08-20']] });
  // Lakshmi — senior, renewal with cap
  await policy({ id: POL.lakshmiH, no: 'ABHP-5004', party: C.lakshmi, product: 'HEALTH-FLEX', line: 'health', plan: 'Health Flex Senior', si: lakh(5), cb: lakh(2.5), premium: rupees(42000), start: -340, end: 25, inception: -2200, agent: U.agent, eCard: 'ECARD-5004', members: [['Lakshmi Iyer', 'self', '1952-06-18']] });
  // Vikram — lapsed motor
  await policy({ id: POL.vikramM, no: 'ABMP-6002', party: C.vikram, product: 'MOTOR-SECURE', line: 'motor', plan: 'Motor Secure', si: lakh(4.5), premium: rupees(8700), ncb: 20, start: -400, end: -35, inception: -760, agent: U.agent, status: 'lapsed' });
  // Meena — group employee
  await policy({ id: POL.meenaG, no: 'ABHG-7001', party: C.meena, product: 'HEALTH-FLEX', line: 'health', plan: 'Group Health (employer)', si: lakh(3), premium: rupees(9000), start: -305, end: 60, inception: -520, group: 'Nimbus Technologies', agent: U.agent, members: [['Meena Nair', 'self', '1994-02-14']] });

  await ins('nominees', { policy_id: POL.aaravH, name: 'Sita Sharma', relation: 'spouse', share_percent: 100 });
  await ins('nominees', { policy_id: POL.rahulH, name: 'Anjali Verma', relation: 'spouse', share_percent: 100 });

  // a mid-term disclosure for Priya (C16)
  const [pm] = (await client.query<{ id: string }>('select id from insure.insured_members where policy_id = $1 limit 1', [POL.priyaH])).rows;
  if (pm) await ins('disclosures', { member_id: pm.id, condition: 'Hypertension', diagnosed_on: dateOff(-40), declared_by: CU.priya, status: 'accepted_with_waiting', waiting_until: dateOff(1055), note: 'Declared mid-term via disclosure health-check' });

  // payee accounts (masked) for settlements
  await ins('payee_accounts', { id: uid('payee:aarav'), owner_party_id: C.aarav, holder_name: 'Aarav Sharma', bank_name: 'Axis Bank', ifsc: 'UTIB0002468', account_last4: '2468', account_fingerprint: uid('fp:aarav'), name_match_score: 98, verified_at: dayAgo(70), cooling_off_until: dayAgo(68), status: 'active', prepared_by: U.finance, approved_by: U.manager, created_at: dayAgo(72) });
  await ins('payee_accounts', { id: uid('payee:rahul'), owner_party_id: C.rahul, holder_name: 'Rahul Verma', bank_name: 'HDFC Bank', ifsc: 'HDFC0001234', account_last4: '4321', account_fingerprint: uid('fp:rahul'), name_match_score: 96, verified_at: dayAgo(20), cooling_off_until: dayAgo(18), status: 'active', prepared_by: U.finance, approved_by: U.manager, created_at: dayAgo(22) });
  await ins('payee_accounts', { id: uid('payee:priya'), owner_party_id: C.priya, holder_name: 'Priya Patel', bank_name: 'ICICI Bank', ifsc: 'ICIC0005678', account_last4: '8765', account_fingerprint: uid('fp:priya'), name_match_score: 92, verified_at: dayAgo(5), cooling_off_until: dayAhead(1), status: 'active', prepared_by: U.finance, approved_by: U.manager, created_at: dayAgo(6) });
  await ins('payee_accounts', { id: uid('payee:hospA'), owner_partner_id: P.hospA, holder_name: 'Sunrise Multispecialty Hospital', bank_name: 'SBI', ifsc: 'SBIN0009999', account_last4: '1100', account_fingerprint: uid('fp:hospA'), name_match_score: 99, verified_at: dayAgo(100), cooling_off_until: dayAgo(98), status: 'active', prepared_by: U.finance, approved_by: U.manager, created_at: dayAgo(100) });
}

type PolSpec = { id: string; no: string; party: string; product: string; line: 'health' | 'motor'; plan: string; si: number; cb?: number; premium: number; ncb?: number; start: number; end: number; inception: number; agent?: string; eCard?: string; group?: string; financier?: string | null; status?: string; members?: Array<[string, string, string]> };

async function policy(p: PolSpec) {
  await ins('policies', {
    id: p.id, policy_no: p.no, party_id: p.party, product_code: p.product, line: p.line, plan_name: p.plan,
    period_start: dateOff(p.start), period_end: dateOff(p.end), first_inception: dateOff(p.inception),
    sum_insured_paise: p.si, cumulative_bonus_paise: p.cb ?? 0, ncb_percent: p.ncb ?? 0, premium_paise: p.premium,
    premium_mode: 'annual', status: p.status ?? 'active', is_group: !!p.group, group_name: p.group ?? null,
    agent_user_id: p.agent ?? null, wording_version: p.line === 'health' ? 'HF-2026.1' : 'MS-2026.1',
    add_ons: arr(p.line === 'health' ? ['opd'] : ['zero_dep']), e_card_no: p.eCard ?? null, financier: p.financier ?? null,
    cis_acknowledged_at: dayAgo(300), issued_at: dateOff(p.start), created_at: dateOff(p.start),
  });
  let n = 1;
  for (const [name, relation, dob] of p.members ?? []) {
    await ins('insured_members', { policy_id: p.id, member_no: `M${n}`, name, relation, dob, covered_since: dateOff(p.inception), active: true, e_card_no: `${p.eCard ?? 'ECARD'}-${n}` });
    n += 1;
  }
}

// ------------------------------------------------------------------ catastrophe

const CAT = uid('cat:flood');
async function seedCatastrophe() {
  await ins('catastrophe_events', { id: CAT, code: 'CAT-2026-FLOOD-WEST', name: 'West-coast monsoon floods', perils: arr(['flood', 'inundation']), regions: arr(['west']), declared_at: dayAgo(6), declared_by: U.manager, active: true, relaxations: { documentGraceDays: 30, surveyWaiverBelowPaise: rupees(75000) } });
}

// ------------------------------------------------------------------ claims (§9.3 statuses)

async function seedClaims() {
  // 1. draft (Aarav, health reimbursement, not yet submitted)
  await claim({ key: 'draft1', policy: POL.aaravH, party: C.aarav, line: 'health', type: 'reimbursement', status: 'draft', claimNo: null, filedBy: CU.aarav, incident: -2, claimed: rupees(18000), desc: 'Outpatient treatment, bills to upload', history: [] });

  // 2. registered (Priya cashless, just filed at hospital)
  await claim({ key: 'reg1', policy: POL.priyaH, party: C.priya, line: 'health', type: 'cashless', status: 'registered', claimNo: 'CLM-104201', filedBy: U.hospDesk, hospital: P.hospA, incident: -1, claimed: lakh(1.4), desc: 'Dengue admission, cashless at Sunrise', sla: ['cashless_initial', hours(1), mins(20)], history: [{ to: 'registered', from: null, actor: U.hospDesk, at: ago(mins(40)) }] });

  // 3. documents_pending (Rahul health, awaiting documents)
  await claim({ key: 'docp1', policy: POL.rahulH, party: C.rahul, line: 'health', type: 'reimbursement', status: 'documents_pending', claimNo: 'CLM-104202', filedBy: CU.rahul, incident: -12, claimed: rupees(46000), desc: 'Post-hospitalisation reimbursement', sla: ['query_response', days(15), days(11)], history: [{ to: 'registered', from: null, actor: CU.rahul, at: dayAgo(12) }, { to: 'under_validation', from: 'registered', actor: U.processor, at: dayAgo(11) }, { to: 'documents_pending', from: 'under_validation', actor: U.processor, reason: 'Discharge summary illegible', at: dayAgo(10) }] });

  // 4. under_validation (motor own damage, catastrophe-tagged)
  await claim({ key: 'val1', policy: POL.aaravM, party: C.aarav, line: 'motor', type: 'own_damage', status: 'under_validation', claimNo: 'CLM-104203', filedBy: CU.aarav, garage: P.garA, incident: -5, claimed: rupees(38000), desc: 'Flood damage to vehicle', catastrophe: CAT, emergency: false, history: [{ to: 'registered', from: null, actor: CU.aarav, at: dayAgo(5) }, { to: 'under_validation', from: 'registered', actor: U.processor, at: dayAgo(4) }] });

  // 5. under_assessment (motor, garage estimate submitted, with AI compare)
  await claim({ key: 'assess1', policy: POL.vikramM, party: C.vikram, line: 'motor', type: 'own_damage', status: 'under_assessment', claimNo: 'CLM-104204', filedBy: U.garage, garage: P.garA, surveyor: P.surv, incident: -9, claimed: rupees(72000), desc: 'Front-end collision, bumper + bonnet', assignee: U.motor, repairStage: 'estimate_submitted', sla: ['motor_settlement', days(30), days(21)], history: [{ to: 'registered', from: null, actor: U.garage, at: dayAgo(9) }, { to: 'under_validation', from: 'registered', actor: U.processor, at: dayAgo(8) }, { to: 'under_assessment', from: 'under_validation', actor: U.motor, at: dayAgo(7) }], survey: true });

  // 6. under_investigation (fraud opened)
  await claim({ key: 'invest1', policy: POL.rahulH, party: C.rahul, line: 'health', type: 'reimbursement', status: 'under_investigation', claimNo: 'CLM-104205', filedBy: CU.rahul, incident: -25, claimed: lakh(2.8), desc: 'High-value reimbursement, flagged', assignee: U.fraud, history: [{ to: 'registered', from: null, actor: CU.rahul, at: dayAgo(25) }, { to: 'under_validation', from: 'registered', actor: U.processor, at: dayAgo(24) }, { to: 'under_assessment', from: 'under_validation', actor: U.processor, at: dayAgo(22) }, { to: 'under_investigation', from: 'under_assessment', actor: U.fraud, reason: 'Fraud alert accepted', at: dayAgo(20) }] });

  // 7. rejection_recommended (health, awaiting committee)
  await claim({ key: 'rejrec1', policy: POL.priyaH, party: C.priya, line: 'health', type: 'reimbursement', status: 'rejection_recommended', claimNo: 'CLM-104206', filedBy: CU.priya, incident: -30, claimed: rupees(60000), desc: 'Claim within waiting period', assignee: U.senior, history: [{ to: 'registered', from: null, actor: CU.priya, at: dayAgo(30) }, { to: 'under_validation', from: 'registered', actor: U.processor, at: dayAgo(28) }, { to: 'under_assessment', from: 'under_validation', actor: U.senior, at: dayAgo(26) }, { to: 'rejection_recommended', from: 'under_assessment', actor: U.senior, reason: 'Pre-existing waiting period not served', at: dayAgo(24) }], recommend: true });

  // 8. approved (health cashless approved, to pay)
  await claim({ key: 'appr1', policy: POL.meenaG, party: C.meena, line: 'health', type: 'cashless', status: 'approved', claimNo: 'CLM-104207', filedBy: U.hospDesk, hospital: P.hospA, incident: -4, claimed: rupees(85000), desc: 'Appendicitis surgery, cashless', assignee: U.processor, coverage: true, decision: { outcome: 'approved', amount: rupees(78000), by: U.manager }, history: [{ to: 'registered', from: null, actor: U.hospDesk, at: dayAgo(4) }, { to: 'under_validation', from: 'registered', actor: U.processor, at: dayAgo(4) }, { to: 'under_assessment', from: 'under_validation', actor: U.processor, at: dayAgo(3) }, { to: 'approved', from: 'under_assessment', actor: U.manager, at: dayAgo(2) }] });

  // 9. partly_approved (committee reduced)
  await claim({ key: 'partly1', policy: POL.rahulH, party: C.rahul, line: 'health', type: 'reimbursement', status: 'partly_approved', claimNo: 'CLM-104208', filedBy: CU.rahul, incident: -40, claimed: lakh(1.2), desc: 'Room-rent capping applied', assignee: U.senior, settlement: true, decision: { outcome: 'partly_approved', amount: rupees(92000), by: U.comm1, committee: true }, history: [{ to: 'registered', from: null, actor: CU.rahul, at: dayAgo(40) }, { to: 'under_validation', from: 'registered', actor: U.processor, at: dayAgo(38) }, { to: 'under_assessment', from: 'under_validation', actor: U.senior, at: dayAgo(36) }, { to: 'partly_approved', from: 'under_assessment', actor: U.comm1, at: dayAgo(34) }] });

  // 10. payment_in_progress
  await claim({ key: 'payproc1', policy: POL.priyaH, party: C.priya, line: 'health', type: 'cashless', status: 'payment_in_progress', claimNo: 'CLM-104209', filedBy: U.hospDesk, hospital: P.hospA, incident: -14, claimed: rupees(66000), desc: 'Cashless, payment to hospital in progress', decision: { outcome: 'approved', amount: rupees(66000), by: U.manager }, payment: { to: 'hospA', amount: rupees(66000), status: 'instructed' }, history: [{ to: 'registered', from: null, actor: U.hospDesk, at: dayAgo(14) }, { to: 'under_validation', from: 'registered', actor: U.processor, at: dayAgo(13) }, { to: 'under_assessment', from: 'under_validation', actor: U.processor, at: dayAgo(12) }, { to: 'approved', from: 'under_assessment', actor: U.manager, at: dayAgo(11) }, { to: 'payment_in_progress', from: 'approved', actor: U.finance, at: dayAgo(1) }] });

  // 11. paid (settled + ledger + payment confirmed)
  await claim({ key: 'paid1', policy: POL.aaravH, party: C.aarav, line: 'health', type: 'reimbursement', status: 'paid', claimNo: 'CLM-104210', filedBy: CU.aarav, incident: -60, claimed: rupees(54000), desc: 'Day-care procedure reimbursement', settlement: true, decision: { outcome: 'approved', amount: rupees(51000), by: U.manager }, payment: { to: 'aarav', amount: rupees(51000), status: 'confirmed', party: C.aarav }, history: [{ to: 'registered', from: null, actor: CU.aarav, at: dayAgo(60) }, { to: 'under_validation', from: 'registered', actor: U.processor, at: dayAgo(58) }, { to: 'under_assessment', from: 'under_validation', actor: U.processor, at: dayAgo(56) }, { to: 'approved', from: 'under_assessment', actor: U.manager, at: dayAgo(54) }, { to: 'payment_in_progress', from: 'approved', actor: U.finance, at: dayAgo(52) }, { to: 'paid', from: 'payment_in_progress', actor: U.finance, at: dayAgo(50) }] });

  // 12. rejected (committee, with minutes)
  await claim({ key: 'rej1', policy: POL.rahulH, party: C.rahul, line: 'health', type: 'reimbursement', status: 'rejected', claimNo: 'CLM-104211', filedBy: CU.rahul, incident: -75, claimed: rupees(40000), desc: 'Non-disclosure of material fact', decision: { outcome: 'rejected', amount: 0, by: U.comm1, committee: true, minutes: 'Committee reviewed the discharge summary and prior records; material condition was not disclosed at inception. Claim repudiated under clause 4.2.' }, history: [{ to: 'registered', from: null, actor: CU.rahul, at: dayAgo(75) }, { to: 'under_validation', from: 'registered', actor: U.processor, at: dayAgo(73) }, { to: 'under_assessment', from: 'under_validation', actor: U.senior, at: dayAgo(71) }, { to: 'rejection_recommended', from: 'under_assessment', actor: U.senior, at: dayAgo(69) }, { to: 'rejected', from: 'rejection_recommended', actor: U.comm1, at: dayAgo(67) }] });

  // 13. under_appeal (customer appealing the rejection)
  await claim({ key: 'appeal1', policy: POL.rahulH, party: C.rahul, line: 'health', type: 'reimbursement', status: 'under_appeal', claimNo: 'CLM-104212', filedBy: CU.rahul, incident: -90, claimed: rupees(70000), desc: 'Appeal against deduction', assignee: U.manager, history: [{ to: 'registered', from: null, actor: CU.rahul, at: dayAgo(90) }, { to: 'under_validation', from: 'registered', actor: U.processor, at: dayAgo(88) }, { to: 'under_assessment', from: 'under_validation', actor: U.senior, at: dayAgo(86) }, { to: 'rejection_recommended', from: 'under_assessment', actor: U.senior, at: dayAgo(84) }, { to: 'rejected', from: 'rejection_recommended', actor: U.comm1, at: dayAgo(82) }, { to: 'under_appeal', from: 'rejected', actor: CU.rahul, reason: 'Customer submitted new evidence', at: dayAgo(30) }] });

  // 14. closed (paid then closed)
  await claim({ key: 'closed1', policy: POL.aaravM, party: C.aarav, line: 'motor', type: 'own_damage', status: 'closed', claimNo: 'CLM-104213', filedBy: CU.aarav, garage: P.garA, incident: -120, claimed: rupees(28000), desc: 'Minor dent repair, settled and closed', satisfaction: 5, decision: { outcome: 'approved', amount: rupees(26500), by: U.motor }, history: [{ to: 'registered', from: null, actor: CU.aarav, at: dayAgo(120) }, { to: 'under_validation', from: 'registered', actor: U.processor, at: dayAgo(118) }, { to: 'under_assessment', from: 'under_validation', actor: U.motor, at: dayAgo(116) }, { to: 'approved', from: 'under_assessment', actor: U.motor, at: dayAgo(114) }, { to: 'payment_in_progress', from: 'approved', actor: U.finance, at: dayAgo(112) }, { to: 'paid', from: 'payment_in_progress', actor: U.finance, at: dayAgo(110) }, { to: 'closed', from: 'paid', actor: U.processor, at: dayAgo(100) }] });

  // 15. closed_awaiting_documents
  await claim({ key: 'cawd1', policy: POL.priyaH, party: C.priya, line: 'health', type: 'reimbursement', status: 'closed_awaiting_documents', claimNo: 'CLM-104214', filedBy: CU.priya, incident: -50, claimed: rupees(15000), desc: 'Closed pending documents; can reopen', history: [{ to: 'registered', from: null, actor: CU.priya, at: dayAgo(50) }, { to: 'documents_pending', from: 'registered', actor: U.processor, at: dayAgo(48) }, { to: 'closed_awaiting_documents', from: 'documents_pending', actor: U.processor, reason: 'No documents within 15 days', at: dayAgo(30) }] });

  // 16. withdrawn
  await claim({ key: 'wd1', policy: POL.meenaG, party: C.meena, line: 'health', type: 'reimbursement', status: 'withdrawn', claimNo: 'CLM-104215', filedBy: CU.meena, incident: -20, claimed: rupees(8000), desc: 'Customer withdrew the claim', history: [{ to: 'registered', from: null, actor: CU.meena, at: dayAgo(20) }, { to: 'withdrawn', from: 'registered', actor: CU.meena, reason: 'Below deductible', at: dayAgo(18) }] });

  // 17. reopened
  await claim({ key: 'reopen1', policy: POL.aaravH, party: C.aarav, line: 'health', type: 'reimbursement', status: 'reopened', claimNo: 'CLM-104216', filedBy: CU.aarav, incident: -70, claimed: rupees(33000), desc: 'Reopened after new documents', assignee: U.processor, history: [{ to: 'registered', from: null, actor: CU.aarav, at: dayAgo(70) }, { to: 'documents_pending', from: 'registered', actor: U.processor, at: dayAgo(68) }, { to: 'closed_awaiting_documents', from: 'documents_pending', actor: U.processor, at: dayAgo(50) }, { to: 'reopened', from: 'closed_awaiting_documents', actor: U.processor, reason: 'Customer uploaded the discharge summary', at: dayAgo(5) }] });

  // 18. under_investigation with an open case: the field agency has reported, the fraud unit records the outcome next
  await claim({ key: 'invest2', policy: POL.lakshmiH, party: C.lakshmi, line: 'health', type: 'reimbursement', status: 'under_investigation', claimNo: 'CLM-104217', filedBy: CU.lakshmi, incident: -18, claimed: lakh(1.6), desc: 'Reimbursement with a pharmacy bill that matches another claim', assignee: U.fraud, history: [{ to: 'registered', from: null, actor: CU.lakshmi, at: dayAgo(18) }, { to: 'under_validation', from: 'registered', actor: 'rule:VALIDATION@2026.11', at: dayAgo(18) }, { to: 'under_investigation', from: 'under_validation', actor: U.fraud, reason: 'Case INV-3302 opened from alert FA-2204', at: dayAgo(15) }] });

  // 19. approved by rules and paid (straight-through: no person decided it)
  await claim({ key: 'stp1', policy: POL.priyaH, party: C.priya, line: 'health', type: 'reimbursement', status: 'paid', claimNo: 'CLM-104218', filedBy: CU.priya, incident: -9, claimed: rupees(12400), desc: 'Day-care eye procedure, approved straight-through', coverage: true, settlement: true, decision: { outcome: 'approved', amount: rupees(12400), rule: 'rule:STP@2026.11' }, payment: { to: 'priya', amount: rupees(12400), status: 'confirmed' }, history: [{ to: 'registered', from: null, actor: CU.priya, at: dayAgo(9) }, { to: 'under_validation', from: 'registered', actor: 'rule:VALIDATION@2026.11', at: dayAgo(9) }, { to: 'approved', from: 'under_validation', actor: 'rule:STP@2026.11', reason: 'Approved straight-through by rule:STP@2026.11', at: dayAgo(9) }, { to: 'payment_in_progress', from: 'approved', actor: U.finance, at: dayAgo(8) }, { to: 'paid', from: 'payment_in_progress', actor: U.finance, at: dayAgo(7) }] });

  // 20. cashless discharge approved by the pre-authorisation rules
  await claim({ key: 'preauthrule1', policy: POL.meenaG, party: C.meena, line: 'health', type: 'cashless', status: 'approved', claimNo: 'CLM-104219', filedBy: U.hospDesk, hospital: P.hospA, incident: -6, claimed: rupees(48000), desc: 'Viral fever admission, discharge approved by rules', coverage: true, decision: { outcome: 'approved', amount: rupees(48000), rule: 'rule:PREAUTH@2026.11' }, history: [{ to: 'registered', from: null, actor: U.hospDesk, at: dayAgo(6) }, { to: 'approved', from: 'registered', actor: 'rule:PREAUTH@2026.11', reason: 'Discharge approved by rule:PREAUTH@2026.11', at: dayAgo(3) }] });
}

type ClaimSpec = {
  key: string; policy: string; party: string; line: 'health' | 'motor'; type: string; status: string; claimNo: string | null; filedBy: string;
  hospital?: string; garage?: string; surveyor?: string; incident: number; claimed: number; desc: string; assignee?: string; catastrophe?: string;
  emergency?: boolean; repairStage?: string; satisfaction?: number; sla?: [string, number, number];
  history: Array<{ to: string; from: string | null; actor: string; reason?: string; at: string }>;
  coverage?: boolean; settlement?: boolean; survey?: boolean; recommend?: boolean;
  /** A person decides (`by`), or a rule does (`rule`, for example 'rule:STP@2026.11'); never both. */
  decision?: { outcome: string; amount: number; by?: string; rule?: string; committee?: boolean; minutes?: string };
  payment?: { to: string; amount: number; status: string; party?: string };
};

async function claim(c: ClaimSpec) {
  const id = uid(`claim:${c.key}`);
  // `incident` is negative (days before today). onDay(k) is k days after the incident, never later than now.
  const onDay = (k: number) => dayAgo(Math.max(0, -c.incident - k));
  const slaStart = c.sla ? ago(c.sla[1] - c.sla[2]) : null;
  const slaDue = c.sla ? ahead(c.sla[2]) : null;
  const last = c.history[c.history.length - 1];
  await ins('claims', {
    id, claim_no: c.claimNo, policy_id: c.policy, line: c.line, claim_type: c.type, status: c.status,
    status_reason: last?.reason ?? null, status_changed_at: last?.at ?? null, status_changed_by: last?.actor ?? null,
    lane: c.status === 'under_investigation' ? 'suspicious' : c.line === 'motor' ? 'standard' : 'standard',
    incident_at: onDay(0), reported_at: onDay(0), place: 'Pune', description: c.desc,
    channel: c.hospital ? 'hospital' : c.garage ? 'garage' : 'app', filed_by: c.filedBy, emergency: !!c.emergency,
    catastrophe_event_id: c.catastrophe ?? null, hospital_id: c.hospital ?? null, garage_id: c.garage ?? null, surveyor_id: c.surveyor ?? null,
    assigned_to: c.assignee ?? null, claimed_paise: c.claimed, sla_code: c.sla?.[0] ?? null, sla_started_at: slaStart, sla_due_at: slaDue,
    fraud_score: c.status === 'under_investigation' ? 78 : c.line === 'motor' ? 24 : 15, fraud_band: c.status === 'under_investigation' ? 'high' : 'low',
    repair_stage: c.repairStage ?? null, satisfaction: c.satisfaction ?? null, closed_at: ['closed', 'closed_awaiting_documents', 'withdrawn'].includes(c.status) ? last?.at : null,
    created_by: c.filedBy, created_at: onDay(0),
  });
  await claimHistory(id, c.history);
  if (c.claimNo) await audit(c.history[0]?.at ?? onDay(0), c.filedBy, 'claim.registered', 'claim', c.claimNo, { line: c.line, type: c.type }, c.desc);

  if (c.coverage || c.settlement) {
    await ins('coverage_sheets', { claim_id: id, version: 1, rules_version: 'HF-2026.1', created_by: U.processor, created_at: onDay(1),
      results: [{ rule: 'Policy active on incident date', status: 'pass' }, { rule: 'Within sum insured', status: 'pass' }, { rule: 'Waiting period served', status: c.status === 'rejection_recommended' ? 'fail' : 'pass', clause: '4.2' }],
      summary: { pass: 2, fail: c.status === 'rejection_recommended' ? 1 : 0, refer: 0, estimatedOutOfPocketPaise: rupees(7000) } });
  }
  if (c.survey) {
    await ins('surveys', { claim_id: id, surveyor_id: c.surveyor!, allocated_at: onDay(1), allocation_due_at: onDay(2), status: 'reported', accepted_at: onDay(1), inspection_at: onDay(1), inspection_mode: 'in_person', report_due_at: ahead(days(6)), reported_at: onDay(3), assessed_paise: rupees(64000), report: { damage: 'Front bumper, bonnet, left headlamp', total_loss: false } });
  }
  let assessmentId: string | null = null;
  if (c.settlement || c.status === 'under_assessment' || c.decision?.outcome === 'partly_approved') {
    assessmentId = uid(`assess:${c.key}`);
    const payable = c.decision?.amount ?? Math.round(c.claimed * 0.9);
    await ins('assessments', { id: assessmentId, claim_id: id, version: 1, kind: c.line === 'motor' ? 'garage_estimate' : 'bill', author: c.line === 'motor' ? U.garage : U.processor, author_label: c.line === 'motor' ? 'Garage estimate' : 'Bill adjudication', status: 'accepted', total_claimed_paise: c.claimed, total_payable_paise: payable, created_at: onDay(2) });
    // line 1 fully payable (no reason needed); line 2 carries any deduction with a reason + clause
    // (check: payable = claimed or reason_code is not null).
    const half = Math.round(c.claimed * 0.5);
    const deducted = payable < c.claimed;
    await ins('assessment_lines', { assessment_id: assessmentId, line_no: 1, category: c.line === 'motor' ? 'parts' : 'room', description: c.line === 'motor' ? 'Front bumper assembly' : 'Room rent (3 days)', claimed_paise: half, payable_paise: half, review_state: 'confirmed' });
    await ins('assessment_lines', { assessment_id: assessmentId, line_no: 2, category: c.line === 'motor' ? 'labour' : 'pharmacy', description: c.line === 'motor' ? 'Labour and paint' : 'Pharmacy and consumables', claimed_paise: c.claimed - half, payable_paise: payable - half, reason_code: deducted ? 'NON_PAYABLE_ITEMS' : null, clause: deducted ? '3.4' : null, explanation: deducted ? 'Non-medical consumables are not payable under the policy' : null, review_state: 'confirmed', compare_paise: c.line === 'motor' ? Math.round((c.claimed - half) * 0.95) : null });
  }
  if (c.decision) {
    const decId = uid(`dec:${c.key}`);
    await ins('decisions', {
      id: decId, decision_no: `DEC-${c.key.toUpperCase()}`, claim_id: id, subject: 'claim', outcome: c.decision.outcome,
      amount_paise: c.decision.amount, claimed_paise: c.claimed, reasons: [{ code: c.decision.outcome === 'rejected' ? 'NON_DISCLOSURE' : 'ASSESSED', note: c.desc }],
      rationale: c.desc, decided_by_user: c.decision.rule ? null : c.decision.by, decided_by_rule: c.decision.rule ?? null,
      authority_level: c.decision.rule ? 'STP' : c.decision.committee ? 'committee' : 'L2',
      committee_members: c.decision.committee ? arr([U.comm1, U.comm2, U.comm3]) : arr([]), minutes: c.decision.minutes ?? null,
      assessment_id: assessmentId, record_ref: c.claimNo, decided_at: onDay(4),
    });
  }
  if (c.recommend) {
    await ins('recommendations', { claim_id: id, kind: 'reject', amount_paise: 0, clause: '4.2', reason_code: 'WAITING_PERIOD', rationale: 'Pre-existing condition waiting period not served; recommend repudiation to the committee.', recommended_by: U.senior, recommended_at: onDay(4), status: 'pending_committee' });
  }
  if (c.payment) {
    const payeeId = uid(`payee:${c.payment.to}`);
    const txn = randomUUID();
    await ins('ledger_entries', { txn_id: txn, claim_id: id, account: 'payable', amount_paise: c.payment.amount, reason: 'Approved payable', posted_by: U.finance, posted_at: onDay(5) });
    if (c.payment.status === 'confirmed') await ins('ledger_entries', { txn_id: txn, claim_id: id, account: 'paid', amount_paise: c.payment.amount, reason: 'Settlement paid', posted_by: U.finance, posted_at: onDay(6) });
    await ins('payments', { payment_no: `PAY-${recordNo(c)}`, claim_id: id, purpose: 'claim_settlement', payee_account_id: payeeId, payee_label: c.payment.to === 'hospA' ? 'Sunrise Multispecialty Hospital' : 'Customer bank a/c ••••', amount_paise: c.payment.amount, rail: 'imps', instruction_id: `INSTR-${recordNo(c)}`, status: c.payment.status, bank_ref: c.payment.status === 'confirmed' ? `6${String(parseInt(createHash('sha1').update(`rrn:${c.key}`).digest('hex').slice(0, 10), 16) % 1e11).padStart(11, '0')}` : null, created_by: U.finance, created_at: onDay(5), instructed_at: onDay(5), settled_at: c.payment.status === 'confirmed' ? onDay(6) : null });
  }
  if (c.settlement && c.status === 'partly_approved') {
    await ins('disputes', { claim_id: id, raised_by: c.party, raised_by_kind: 'customer', reason: 'Room-rent deduction disputed', raised_at: onDay(6), due_at: ahead(days(10)), status: 'open' });
  }
  if (c.hospital && (c.type === 'cashless')) {
    await ins('preauth_requests', { request_no: `PA-${recordNo(c)}`, claim_id: id, hospital_id: c.hospital, kind: 'initial', diagnosis: PREAUTH_CASE[c.key]?.diagnosis ?? 'Acute febrile illness', procedure_name: PREAUTH_CASE[c.key]?.procedure ?? 'Medical management', room_category: 'general', expected_days: PREAUTH_CASE[c.key]?.days ?? 3, estimate_paise: c.claimed, status: c.status === 'registered' ? 'requested' : 'approved', approved_paise: c.status === 'registered' ? null : Math.round(c.claimed * 0.9), requested_by: U.hospDesk, requested_at: onDay(0), due_at: ahead(hours(1)), escalate_at: ahead(mins(45)), decided_at: c.status === 'registered' ? null : onDay(0) });
  }
}

// ------------------------------------------------------------------ fraud & investigations

async function seedFraud() {
  // one proven (case opened → investigation outcome proven)
  const a1 = uid('fraud:proven');
  await ins('fraud_alerts', { id: a1, alert_no: 'FA-2201', claim_id: uid('claim:invest1'), score: 82, band: 'high', layers: arr(['identity', 'provider', 'network', 'document', 'behaviour']), reasons: [{ code: 'PROVIDER_RISK', note: 'Provider on watchlist' }, { code: 'DOC_REUSE', note: 'Bill image reused across claims' }], model_ref: 'model:fraud-score@2.3', status: 'case_opened', disposition: 'investigate', disposition_reason: 'Multiple high-risk layers triggered', dispositioned_by: U.fraud, dispositioned_at: dayAgo(19), raised_at: dayAgo(21) });
  await ins('investigations', { case_no: 'INV-3301', alert_id: a1, claim_id: uid('claim:invest1'), investigator_id: U.investigator, field_partner_id: P.invest, brief: 'Verify hospitalisation and document authenticity.', tasks: [{ task: 'Hospital visit', done: true }, { task: 'Document forensics', done: true }], findings: [{ finding: 'Admission not found in hospital records' }], outcome: 'proven', fraud_category: 'policyholder', outcome_note: 'Fabricated hospitalisation', outcome_by: U.fraud, outcome_approved_by: U.manager, opened_at: dayAgo(19), deadline_at: ahead(days(11)), closed_at: dayAgo(2) });

  // one case still open: the field agency has reported its findings; the fraud unit records the outcome on /ops/fraud
  // and a different claims manager approves it
  const a4 = uid('fraud:case-open');
  await ins('fraud_alerts', { id: a4, alert_no: 'FA-2204', claim_id: uid('claim:invest2'), score: 76, band: 'high', layers: arr(['document', 'behaviour']), reasons: [{ code: 'DOC_REUSE', note: 'Pharmacy bill matches one on another claim' }, { code: 'FREQUENCY', note: 'Third claim in 120 days' }], model_ref: 'model:fraud-score@2.3', status: 'case_opened', disposition: 'investigate', disposition_reason: 'Bill reuse needs a field check', dispositioned_by: U.fraud, dispositioned_at: dayAgo(15), raised_at: dayAgo(16) });
  await ins('investigations', { case_no: 'INV-3302', alert_id: a4, claim_id: uid('claim:invest2'), investigator_id: U.investigator, field_partner_id: P.invest, brief: 'Check the pharmacy bill with the pharmacy and the treating doctor.', tasks: [{ task: 'Pharmacy visit', done: true }, { task: 'Doctor statement', done: true }], findings: [{ text: 'The pharmacy confirms the bill number was issued to a different patient on the same day.', byName: 'Farah Khan', at: dayAgo(6) }, { text: 'The treating doctor confirms the admission and the prescribed medicines, but not this bill.', byName: 'Farah Khan', at: dayAgo(4) }], costs_paise: rupees(2500), opened_at: dayAgo(15), deadline_at: ahead(days(15)) });

  // one dismissed
  await ins('fraud_alerts', { id: uid('fraud:dismissed'), alert_no: 'FA-2202', claim_id: uid('claim:assess1'), score: 55, band: 'medium', layers: arr(['behaviour', 'network']), reasons: [{ code: 'FREQUENCY', note: 'Two claims in 90 days' }], model_ref: 'model:fraud-score@2.3', status: 'dismissed', disposition: 'dismiss', disposition_reason: 'Both claims genuine and unrelated', dispositioned_by: U.fraud, dispositioned_at: dayAgo(6), raised_at: dayAgo(8) });

  // one open
  await ins('fraud_alerts', { id: uid('fraud:open'), alert_no: 'FA-2203', claim_id: uid('claim:partly1'), score: 68, band: 'medium', layers: arr(['document', 'amount']), reasons: [{ code: 'AMOUNT_OUTLIER', note: 'Bill above typical package' }], model_ref: 'model:fraud-score@2.3', status: 'open', raised_at: dayAgo(3) });
}

// ------------------------------------------------------------------ renewals (agent's 30-row book + lifecycle)

/** Names for the agent's book of 30 customers. */
const BOOK_NAMES = [
  'Sunil Deshmukh', 'Kavita Kulkarni', 'Rohan Joshi', 'Anjali Patil', 'Manoj Pawar', 'Sneha Gokhale', 'Amit Shinde', 'Pooja Bhosale',
  'Rajesh Jadhav', 'Neha Apte', 'Vikas More', 'Shreya Karande', 'Nitin Chavan', 'Swati Deshpande', 'Prakash Salunkhe', 'Madhuri Phadke',
  'Sachin Gaikwad', 'Ashwini Sawant', 'Ganesh Kale', 'Rupali Thakur', 'Yogesh Nikam', 'Smita Ranade', 'Abhijit Mane', 'Deepali Kadam',
  'Tushar Wagh', 'Archana Bhide', 'Kiran Sutar', 'Meghana Limaye', 'Omkar Dalvi', 'Vaishali Kamble',
];

async function seedRenewals() {
  // Named-customer renewals showing distinct lifecycle states
  await renewal({ key: 'r-aarav', policy: POL.aaravH, due: 45, status: 'notified', band: 'likely', propensity: 0.88, tier: 'high', risk: 'green', owner: U.renewal, journey: { statutorySentAt: dayAgo(1) } });
  await renewal({ key: 'r-lakshmi', policy: POL.lakshmiH, due: 25, status: 'referred', band: 'uncertain', propensity: 0.6, tier: 'high', risk: 'amber', owner: U.renewal, referral: true });
  await renewal({ key: 'r-vikram', policy: POL.vikramM, due: -35, status: 'lapsed', band: 'very_high_risk', propensity: 0.18, tier: 'low', risk: 'red', owner: U.retention, journey: { grace: { startedAt: dayAgo(35), endsOn: dateOff(-5), graceDays: 30 }, lapse: { lapsedOn: dayAgo(5), lastDate: dateOff(-5) } }, c2r: true });
  await renewal({ key: 'r-meena', policy: POL.meenaG, due: 60, status: 'upcoming', band: 'likely', propensity: 0.8, tier: 'low', risk: 'green', owner: U.renewal });
  // Priya in-progress with a quote
  await renewal({ key: 'r-priya', policy: POL.priyaH, due: 30, status: 'in_progress', band: 'uncertain', propensity: 0.55, tier: 'high', risk: 'amber', owner: U.renewal, quote: true, journey: { startedAt: dayAgo(2), lastActivityAt: dayAgo(1) } });

  // Agent's book: 30 renewals across statuses, spread over the window. Generates light-weight parties+policies.
  const statuses: Array<{ s: string; band: string; prop: number; risk: string; due: number }> = [
    { s: 'upcoming', band: 'likely', prop: 0.9, risk: 'green', due: 80 }, { s: 'notified', band: 'likely', prop: 0.85, risk: 'green', due: 55 },
    { s: 'quote_viewed', band: 'uncertain', prop: 0.62, risk: 'amber', due: 40 }, { s: 'in_progress', band: 'uncertain', prop: 0.58, risk: 'amber', due: 35 },
    { s: 'payment_pending', band: 'likely', prop: 0.75, risk: 'green', due: 20 }, { s: 'grace', band: 'at_risk', prop: 0.35, risk: 'red', due: -8 },
    { s: 'issued', band: 'likely', prop: 0.95, risk: 'green', due: -2 }, { s: 'lost', band: 'very_high_risk', prop: 0.1, risk: 'red', due: -40 },
  ];
  for (let i = 0; i < 30; i++) {
    const st = pick(statuses, i);
    const pid = uid(`book:party:${i}`);
    const polId = uid(`book:pol:${i}`);
    const line = i % 3 === 0 ? 'motor' : 'health';
    await ins('parties', { id: pid, party_no: `CUST-2${String(1000 + i).slice(1)}`, type: 'person', name: BOOK_NAMES[i % BOOK_NAMES.length], mobile: `98765${String(10000 + i).slice(1)}`, email: `${BOOK_NAMES[i % BOOK_NAMES.length].toLowerCase().replace(/[^a-z]+/g, '.')}${i + 1}@abhaya.example`, city: pick(['Pune', 'Mumbai', 'Nashik', 'Thane'], i), region: 'west', language: i % 4 === 0 ? 'hi' : 'en', kyc_status: 'verified' });
    await ins('policies', { id: polId, policy_no: `${line === 'motor' ? 'ABMP' : 'ABHP'}-8${String(1000 + i).slice(1)}`, party_id: pid, product_code: line === 'motor' ? 'MOTOR-SECURE' : 'HEALTH-FLEX', line, plan_name: line === 'motor' ? 'Motor Secure' : 'Health Flex', period_start: dateOff(st.due - 365), period_end: dateOff(st.due), first_inception: dateOff(st.due - 365 * (2 + (i % 5))), sum_insured_paise: lakh(line === 'motor' ? 5 : 5 + (i % 6)), premium_paise: rupees(9000 + i * 500), ncb_percent: line === 'motor' ? pick([20, 25, 35, 45, 50], i) : 0, cumulative_bonus_paise: line === 'health' ? lakh((i % 3) * 0.5) : 0, status: st.s === 'issued' ? 'renewed' : st.s === 'lost' ? 'lapsed' : 'active', agent_user_id: U.agent, wording_version: line === 'motor' ? 'MS-2026.1' : 'HF-2026.1', issued_at: dateOff(st.due - 365), created_at: dateOff(st.due - 365) });
    await renewal({ key: `book-${i}`, policy: polId, due: st.due, status: st.s, band: st.band, propensity: st.prop, tier: i % 2 ? 'high' : 'low', risk: st.risk, owner: U.renewal, agentBook: true });
    await ins('commission_entries', { agent_user_id: U.agent, policy_id: polId, premium_paise: rupees(9000 + i * 500), rate_percent: 15, amount_paise: Math.round(rupees(9000 + i * 500) * 0.15), status: st.s === 'issued' ? 'paid' : 'accrued', at: dayAgo(10) });
  }

  // a mandate for Aarav (C12) and a pre-debit coming up
  await ins('mandates', { mandate_ref: 'MND-9001', party_id: C.aarav, policy_id: POL.aaravH, rail: 'upi_autopay', max_amount_paise: lakh(1), status: 'active', next_debit_at: ahead(days(43)), next_debit_paise: rupees(18500), consent_ref: 'CONSENT-9001', created_at: dayAgo(200), updated_at: dayAgo(200) });
}

type RenSpec = { key: string; policy: string; due: number; status: string; band: string; propensity: number; tier: string; risk: string; owner: string; journey?: Record<string, unknown>; quote?: boolean; referral?: boolean; c2r?: boolean; agentBook?: boolean };

let renewalSeq = 40101; // matches insure.renewal_no_seq's start; reset below so app-made renewals continue after
const RENEWAL_NO: Record<string, string> = {};
async function renewal(r: RenSpec) {
  const id = uid(`ren:${r.key}`);
  const renewalNo = `REN-${renewalSeq++}`;
  RENEWAL_NO[r.key] = renewalNo;
  await ins('renewals', {
    id, renewal_no: renewalNo, policy_id: r.policy, due_date: dateOff(r.due), status: r.status,
    status_reason: 'Renewal opened', status_changed_at: dayAgo(2), propensity: r.propensity, band: r.band, scored_at: dayAgo(2),
    model_ref: 'model:renewal-propensity@3.1', value_tier: r.tier, segment: r.tier === 'high' ? 'high_value' : 'mass', risk_class: r.risk,
    top_reasons: [{ code: r.band === 'likely' ? 'LONG_TENURE' : 'PRICE_SENSITIVE', weight: 0.4 }], risk_reasons: r.risk === 'red' ? [{ code: 'PRIOR_COMPLAINT' }] : [],
    control_group: inControlGroup(r.policy, 10), nba_action: r.band === 'likely' ? 'remind' : 'call', nba_reason: 'Model next-best-action', owner_id: r.owner,
    journey_step: r.status === 'in_progress' ? 'review' : null, journey_state: r.journey ?? {}, created_at: dayAgo(5), created_by: SYS,
  });
  await ins('renewal_status_history', { renewal_id: id, from_status: null, to_status: 'upcoming', actor: SYS, reason: 'Renewal cycle opened', at: dayAgo(5) });
  if (r.status !== 'upcoming') await ins('renewal_status_history', { renewal_id: id, from_status: 'upcoming', to_status: r.status, actor: r.owner, reason: 'Renewal opened', at: dayAgo(2) });

  if (r.quote) {
    await ins('quotes', { id: uid(`quote:${r.key}`), renewal_id: id, version: 1, lines: [{ code: 'base', label: 'Base premium', amountPaise: rupees(12800) }, { code: 'gst', label: 'GST', amountPaise: 0 }], options: { frequency: 'annual', tenureYears: 1, addOns: [], instalments: 1, taxRatePercent: 0, changePercent: 0 }, last_year_paise: rupees(12800), premium_paise: rupees(12800), tax_paise: 0, total_paise: rupees(12800), senior_cap: {}, created_by: U.renewal, created_at: dayAgo(1), expires_at: dayAhead(29) });
  }
  if (r.referral) {
    await ins('underwriting_referrals', { renewal_id: id, reasons: [{ code: 'SENIOR_CAP', note: 'Premium increase above senior cap' }], raised_at: dayAgo(2), due_at: ahead(hours(48)), status: 'open' });
  }
  if (r.c2r) {
    await ins('c2r_signals', { party_id: (await polParty(r.policy)), policy_id: r.policy, code: 'CLAIM_REJECTED', effect: 'strong_increase', weight: 40, detail: 'Recent rejection likely to reduce renewal', at: dayAgo(30), active: true });
    await ins('retention_cases', { party_id: (await polParty(r.policy)), renewal_id: id, class: 'red', playbook: 'rejection_recovery', owner_id: U.retention, opened_at: dayAgo(10), first_contact_due_at: ahead(days(1)), status: 'open', outcome: 'pending' });
  }
}

async function polParty(policyId: string): Promise<string> {
  return (await client.query<{ party_id: string }>('select party_id from insure.policies where id = $1', [policyId])).rows[0].party_id;
}

// ------------------------------------------------------------------ grievances

async function seedGrievances() {
  await ins('grievances', { complaint_no: 'GRV-2201', party_id: C.rahul, category: 'claim_rejection', linked_ref: 'CLM-104211', channel: 'app', description: 'Disagree with the rejection of my claim.', raised_at: dayAgo(12), acknowledged_at: dayAgo(12), due_at: ahead(days(2)), status: 'investigating', level: 'gro', assigned_to: U.grievance, decision_owner: U.manager, created_by: CU.rahul });
  await ins('grievances', { complaint_no: 'GRV-2202', party_id: C.lakshmi, category: 'renewal_premium', channel: 'call_centre', description: 'Premium increased sharply at renewal.', raised_at: dayAgo(30), acknowledged_at: dayAgo(30), info_requested_at: dayAgo(27), due_at: dayAgo(16), status: 'resolved', level: 'gro', assigned_to: U.grievance, resolution: 'Explained senior-citizen cap and applied available discount.', root_cause: 'pricing_communication', resolved_at: dayAgo(18), created_by: CU.lakshmi });
}

// ------------------------------------------------------------------ tasks (ops queues)

async function seedTasks() {
  await ins('tasks', { type: 'sla_risk', title: 'Pre-auth clock at risk: CLM-104201', record_type: 'claim', record_id: uid('claim:reg1'), record_ref: 'CLM-104201', queue_role: 'claims_processor', due_at: ahead(mins(20)), priority: 1, created_by: SYS, created_at: dayAgo(1) });
  await ins('tasks', { type: 'underwriting_referral', title: `Underwrite renewal ${RENEWAL_NO['r-lakshmi']}: senior premium cap`, record_type: 'renewal', record_id: uid('ren:r-lakshmi'), record_ref: RENEWAL_NO['r-lakshmi'], queue_role: 'underwriter', due_at: ahead(hours(48)), priority: 2, created_by: SYS, created_at: dayAgo(2) });
  await ins('tasks', { type: 'approval', title: 'Approval above limit: CLM-104208', record_type: 'claim', record_id: uid('claim:partly1'), record_ref: 'CLM-104208', queue_role: 'claims_manager', priority: 2, created_by: SYS, created_at: dayAgo(3) });
  await ins('tasks', { type: 'fraud_alert', title: 'Open fraud alert FA-2203', record_type: 'fraud_alert', record_id: uid('fraud:open'), record_ref: 'FA-2203', queue_role: 'fraud_investigator', priority: 2, created_by: SYS, created_at: dayAgo(3) });
  await ins('tasks', { type: 'retention_overdue', title: 'Retention first contact due: lapsed motor', record_type: 'retention_case', record_ref: RENEWAL_NO['r-vikram'], queue_role: 'retention_specialist', due_at: ahead(days(1)), priority: 2, created_by: SYS, created_at: dayAgo(2) });
}

// ------------------------------------------------------------------ communications (90 days) + consents

async function seedCommunicationsAndConsents() {
  const parties = [C.aarav, C.priya, C.rahul, C.lakshmi, C.vikram, C.meena];
  const templates: Array<{ key: string; cat: string; subject: string; body: string }> = [
    { key: 'claim.registered', cat: 'transactional', subject: 'Claim received', body: 'We have registered your claim and will keep you posted.' },
    { key: 'claim.query', cat: 'service', subject: 'We need a document', body: 'Please upload the discharge summary to continue your claim.' },
    { key: 'renewal.reminder', cat: 'renewal', subject: 'Your renewal is coming up', body: 'Renew before the due date to keep your cover and benefits.' },
    { key: 'payment.received', cat: 'transactional', subject: 'Payment received', body: 'We have settled your claim. The amount is on its way to your bank.' },
    { key: 'grievance.ack', cat: 'statutory', subject: 'Complaint acknowledged', body: 'We have logged your complaint and will respond within 14 days.' },
  ];
  for (let d = 90; d >= 0; d -= 1) {
    if (d % 7 !== 0 && d % 11 !== 0) continue; // scatter across 90 days
    const party = pick(parties, d);
    const tpl = pick(templates, d);
    await ins('communications', { party_id: party, template_key: tpl.key, channel: pick(['whatsapp', 'sms', 'email', 'app'], d), language: 'en', subject: tpl.subject, body: tpl.body, category: tpl.cat, status: d % 13 === 0 ? 'read' : 'delivered', sent_at: dayAgo(d), read_at: d % 13 === 0 ? dayAgo(d) : null });
  }
}

// ------------------------------------------------------------------ models + kill switches

async function seedModels() {
  await ins('models', { model_key: 'fraud-score', version: '2.3', purpose: 'Claims fraud scoring', owner_id: U.userAdmin, business_owner_id: U.fraud, stage: 'champion', training_data: 'Claims 2024–2026', validation_report: 'AUC 0.86 on holdout', risk_tier: 'high', metrics: { auc: 0.86, precision: 0.72 }, drift: [{ month: '2026-10', psi: 0.04 }, { month: '2026-11', psi: 0.06 }], registered_at: dayAgo(120), promoted_at: dayAgo(60) });
  await ins('models', { model_key: 'renewal-propensity', version: '3.1', purpose: 'Renewal propensity', owner_id: U.userAdmin, business_owner_id: U.renewal, stage: 'champion', training_data: 'Renewals 2023–2026', validation_report: 'AUC 0.81', risk_tier: 'medium', metrics: { auc: 0.81 }, registered_at: dayAgo(150), promoted_at: dayAgo(90) });
  await ins('models', { model_key: 'fraud-score', version: '2.4', purpose: 'Claims fraud scoring (challenger)', owner_id: U.userAdmin, business_owner_id: U.fraud, stage: 'shadow', training_data: 'Claims 2026', risk_tier: 'high', metrics: {}, registered_at: dayAgo(15) });
  for (const dp of ['claim_stp', 'preauth_auto', 'motor_auth', 'renewal_auto_debit']) await ins('kill_switches', { decision_point: dp, scope: 'all', active: false });
}

// ------------------------------------------------------------------ plans sold to new customers (C portal, Plans)

async function seedPlans() {
  // the plan catalogue and the buying messages, live like every other rule set and template (unless already added)
  const isLive = async (kind: string, key: string) => ((await client.query('select 1 from insure.config_items where kind = $1 and key = $2', [kind, key])).rowCount ?? 0) > 0;
  if (!(await isLive('rule_set', PLAN_CATALOGUE_KEY))) await liveConfig('rule_set', PLAN_CATALOGUE_KEY, DEFAULT_PLAN_CATALOGUE, U.rulesAdmin, 'Plans sold to new customers');
  for (const [key, body] of Object.entries(SALES_TEMPLATES)) {
    if (!(await isLive('template', key))) await liveConfig('template', key, body, U.templateAdmin, 'Approved message template');
  }

  // Aarav applied yesterday for Health Flex Senior for his father and declared high blood pressure: the rules referred
  // it to the underwriter (they never decline). Priced and assessed by the same code the portal uses.
  const plan = findPlan(DEFAULT_PLAN_CATALOGUE, 'HF-SENIOR');
  if (!plan || plan.line !== 'health') return;
  const id = uid('proposal:aarav-senior');
  const startDay = dateOff(-1);
  const members = [{ name: 'Mohan Sharma', relation: 'father', dob: dateOff(-(68 * 365 + 120)), gender: 'male' }];
  const options = { sumInsuredPaise: lakh(5), deductiblePaise: 0, addOns: [] as string[] };
  const declarations = { line: 'health' as const, health: { conditions: 'yes' as const, hospitalised: 'no' as const, medicines: 'yes' as const, tobacco: 'no' as const, memberConditions: [{ member: 0, text: 'High blood pressure since 2019, on daily medicine' }] } };
  const quote = priceSale(plan, { members, options, startDay, loadingPercent: 0 });
  const acceptance = assessProposal({ plan, startDay, kycVerified: true, sumInsuredPaise: quote.coverPaise, members, declarations });
  const ref = `rule_set:${PLAN_CATALOGUE_KEY}@v1`;
  const declaredAt = ago(hours(26));
  await ins('proposals', {
    id, proposal_no: 'PRP-4001', party_id: C.aarav, plan_code: plan.code, plan_name: plan.name.en, product_code: plan.productCode, line: 'health',
    status: acceptance.outcome, status_reason: `Referred: ${acceptance.reasons.map((r) => r.code).join(', ')}`, status_changed_at: declaredAt,
    details: { members, nominee: null }, options, declarations, declared_at: declaredAt,
    consent: { wording: 'proposal-consent@2026.12', truthful: true, dataUse: true, cis: true, at: declaredAt, by: CU.aarav }, cis_acknowledged_at: declaredAt,
    referral_reasons: acceptance.reasons, catalogue_ref: ref, created_by: CU.aarav, created_at: ago(hours(26.2)), updated_at: declaredAt, version: 3,
  });
  const quoteId = uid('proposal-quote:aarav-senior:1');
  await ins('proposal_quotes', {
    id: quoteId, proposal_id: id, version: 1, options, lines: quote.lines, breakdown: quote.breakdown, premium_paise: quote.premiumPaise, tax_rate_percent: quote.taxRatePercent,
    tax_paise: quote.taxPaise, total_paise: quote.totalPaise, cover_paise: quote.coverPaise, ncb_percent: 0, loading_percent: 0, rules_ref: quote.rulesRef,
    config_refs: { catalogue: ref, ratingTables: quote.tableRef }, inputs: quote.inputs, created_by: CU.aarav, created_at: ago(hours(26.2)), expires_at: dayAhead(14),
  });
  await ins('proposal_decisions', { proposal_id: id, outcome: acceptance.outcome, decided_by_rule: acceptance.ruleRef, reasons: acceptance.reasons, inputs: acceptance.inputs, quote_id: quoteId, decided_at: declaredAt });
  await ins('proposal_status_history', { proposal_id: id, from_status: null, to_status: 'quoted', actor: CU.aarav, reason: 'Application started', at: ago(hours(26.2)) });
  await ins('proposal_status_history', { proposal_id: id, from_status: 'quoted', to_status: acceptance.outcome, actor: SALES_ACCEPTANCE_RULES_ID, reason: 'Referred to an underwriter', at: declaredAt });
  if (acceptance.outcome === 'referred') {
    await ins('tasks', {
      type: 'proposal_underwriting', title: 'Underwrite application PRP-4001 (Health Flex Senior)', record_type: 'proposal', record_id: id, record_ref: 'PRP-4001',
      queue_role: 'underwriter', due_at: ahead(hours(22)), priority: 2, created_by: SALES_ACCEPTANCE_RULES_ID, created_at: declaredAt,
      payload: { reasons: acceptance.reasons.map((r) => r.code), quoteId },
    });
  }
  await client.query("select setval('insure.proposal_no_seq', 4001), setval('insure.sales_policy_no_seq', 30001, false)");
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
