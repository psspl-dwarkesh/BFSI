// Who may take a claim when the claims manager assigns or moves it (src/server/domain/claims/assignment.ts).
// Run: node --test tests/assignment.test.ts

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

import type { Ctx } from '../src/server/db.ts';
import type { UserActor } from '../src/server/core/types.ts';
import { assertAssignmentRulesApprover, draftAssignmentRules, replayAssignmentRules, withdrawAssignmentRules } from '../src/server/domain/claims/assignment-rules.ts';

import {
  assignBlock, assignmentRuleProblems, autoAssign, changeAssignmentRules, describeAssignmentRule, handlerRoles, managerCovers, managerCoversRule,
  matchAssignmentRule, parseAssignmentRules, pickAutoAssignee, type AssignTarget, type AssignmentRule, type AutoCandidate,
} from '../src/server/domain/claims/assignment.ts';

const processor: AssignTarget = { kind: 'staff', active: true, roles: ['claims_processor'], lines: ['health', 'motor'], regions: ['west'] };
const healthClaim = { line: 'health', region: 'west', status: 'under_assessment' };
const motorClaim = { line: 'motor', region: 'west', status: 'under_assessment' };

describe('claim assignment', () => {
  it('lets an active processor on the line and region take the claim', () => {
    assert.equal(assignBlock(processor, healthClaim), null);
    assert.equal(assignBlock({ ...processor, regions: [] }, { ...healthClaim, region: 'north' }), null, 'no regions means every region');
  });

  it('refuses customers, partners and switched-off staff', () => {
    assert.match(assignBlock({ ...processor, kind: 'customer' }, healthClaim) ?? '', /not an active member of staff/);
    assert.match(assignBlock({ ...processor, kind: 'partner' }, healthClaim) ?? '', /not an active member of staff/);
    assert.match(assignBlock({ ...processor, active: false }, healthClaim) ?? '', /not an active member of staff/);
  });

  it('refuses staff whose roles do not work claims on that line', () => {
    assert.match(assignBlock({ ...processor, roles: ['contact_centre'] }, healthClaim) ?? '', /does not handle health claims/);
    assert.match(assignBlock({ ...processor, roles: ['motor_assessor'] }, healthClaim) ?? '', /does not handle health claims/);
    assert.match(assignBlock({ ...processor, roles: ['medical_officer'] }, motorClaim) ?? '', /does not handle motor claims/);
    assert.equal(assignBlock({ ...processor, roles: ['medical_officer'] }, healthClaim), null);
    assert.equal(assignBlock({ ...processor, roles: ['motor_assessor'] }, motorClaim), null);
  });

  it('refuses staff off the line or outside the region', () => {
    assert.match(assignBlock({ ...processor, lines: ['motor'] }, healthClaim) ?? '', /does not work on health claims/);
    assert.match(assignBlock(processor, { ...healthClaim, region: 'north' }) ?? '', /does not cover the north region/);
  });

  it('does not assign closed claims', () => {
    for (const status of ['paid', 'closed', 'rejected', 'withdrawn']) {
      assert.match(assignBlock(processor, { ...healthClaim, status }) ?? '', /closed/);
    }
  });

  it('keeps the manager inside their own lines and regions', () => {
    const manager = { lines: ['health'], regions: ['west'] };
    assert.equal(managerCovers(manager, { line: 'health', region: 'west' }), true);
    assert.equal(managerCovers(manager, { line: 'motor', region: 'west' }), false);
    assert.equal(managerCovers(manager, { line: 'health', region: 'north' }), false);
    assert.equal(managerCovers({ lines: ['health'], regions: [] }, { line: 'health', region: 'north' }), true);
  });

  it('names no handlers for an unknown line', () => {
    assert.deepEqual(handlerRoles('travel'), []);
  });
});

describe('automatic assignment', () => {
  const person = (id: string, over: Partial<AutoCandidate> = {}): AutoCandidate =>
    ({ ...processor, id, name: id, openClaims: 0, coversAmount: true, ...over });

  it('gives standard claims to the least busy claims processor', () => {
    const picked = pickAutoAssignee([person('Asha', { openClaims: 3 }), person('Bina', { openClaims: 1 }), person('Chetan', { openClaims: 1 })], healthClaim, 'standard');
    assert.equal(picked?.id, 'Bina', 'fewest open claims, then the name');
  });

  it('prefers a senior processor for complex and suspicious claims, and falls back to a processor', () => {
    const senior = person('Senior', { roles: ['senior_processor'], openClaims: 5 });
    const junior = person('Junior', { openClaims: 0 });
    assert.equal(pickAutoAssignee([junior, senior], healthClaim, 'complex')?.id, 'Senior');
    assert.equal(pickAutoAssignee([junior, senior], healthClaim, 'suspicious')?.id, 'Senior');
    assert.equal(pickAutoAssignee([junior, senior], healthClaim, 'standard')?.id, 'Junior');
    assert.equal(pickAutoAssignee([junior], healthClaim, 'complex')?.id, 'Junior');
  });

  it('puts people whose approval limit covers the amount first', () => {
    assert.equal(pickAutoAssignee([person('Low', { coversAmount: false }), person('High', { coversAmount: true, openClaims: 4 })], healthClaim, 'standard')?.id, 'High');
  });

  it('never picks someone outside the region, off the line, switched off or not a processor', () => {
    const outsiders = [
      person('North', { regions: ['north'] }),
      person('MotorOnly', { lines: ['motor'] }),
      person('Off', { active: false }),
      person('Doctor', { roles: ['medical_officer'] }),
      person('Manager', { roles: ['claims_manager'] }),
    ];
    assert.equal(pickAutoAssignee(outsiders, healthClaim, 'standard'), null, 'the claim waits for the manager instead');
    assert.equal(pickAutoAssignee([...outsiders, person('West')], healthClaim, 'standard')?.id, 'West');
  });
});

describe('assignment rules the claims manager sets', () => {
  const person = (id: string, over: Partial<AutoCandidate> = {}): AutoCandidate =>
    ({ ...processor, id, name: id, openClaims: 0, coversAmount: true, ...over });
  const rule = (id: string, over: Partial<AssignmentRule> = {}): AssignmentRule =>
    ({ id, line: 'motor', region: null, claimType: null, lane: null, people: [{ id: 'Asha', name: 'Asha Rao' }], ...over });
  const motorWest = { line: 'motor', region: 'west', claimType: 'own_damage', lane: 'standard' };

  it('applies the narrowest rule that covers the claim', () => {
    const anyMotor = rule('any');
    const west = rule('west', { region: 'west' });
    const westTheft = rule('west-theft', { region: 'west', claimType: 'theft' });
    const westComplex = rule('west-complex', { region: 'west', lane: 'complex' });
    const rules = [anyMotor, west, westTheft, westComplex];
    assert.equal(matchAssignmentRule(rules, motorWest)?.id, 'west');
    assert.equal(matchAssignmentRule(rules, { ...motorWest, claimType: 'theft' })?.id, 'west-theft');
    assert.equal(matchAssignmentRule(rules, { ...motorWest, lane: 'complex' })?.id, 'west-complex');
    assert.equal(matchAssignmentRule(rules, { ...motorWest, region: 'north' })?.id, 'any');
    assert.equal(matchAssignmentRule(rules, { ...motorWest, line: 'health' }), null, 'a motor rule never covers a health claim');
    assert.equal(matchAssignmentRule([westTheft, westComplex], { ...motorWest, claimType: 'theft', lane: 'complex' })?.id, 'west-theft', 'the earlier rule wins a tie');
  });

  it('gives the claim to the least busy person the rule names', () => {
    const people = [person('Asha', { lines: ['motor'], openClaims: 4 }), person('Bina', { lines: ['motor'], openClaims: 2 }), person('Chetan', { lines: ['motor'], openClaims: 0 })];
    const r = rule('west', { region: 'west', people: [{ id: 'Asha', name: 'Asha' }, { id: 'Bina', name: 'Bina' }] });
    const out = autoAssign(people, { line: 'motor', region: 'west', status: 'registered', claimType: 'own_damage' }, 'standard', [r]);
    assert.equal(out.picked?.id, 'Bina', 'Chetan is less busy but not in the group');
    assert.equal(out.via, 'rule');
    assert.equal(out.rule?.id, 'west');
    assert.equal(out.inGroup, 2);
  });

  it('still applies every eligibility check to the people a rule names', () => {
    const people = [
      person('Off', { lines: ['motor'], active: false }),
      person('North', { lines: ['motor'], regions: ['north'] }),
      person('Doctor', { lines: ['motor'], roles: ['medical_officer'] }),
      person('Team', { lines: ['motor'], openClaims: 9 }),
    ];
    const r = rule('west', { region: 'west', people: ['Off', 'North', 'Doctor', 'Filer'].map((id) => ({ id, name: id })) });
    const out = autoAssign(people, { line: 'motor', region: 'west', status: 'registered', claimType: 'own_damage' }, 'standard', [r]);
    assert.equal(out.via, 'fallback', 'nobody in the group can take it, so the whole team is considered');
    assert.equal(out.picked?.id, 'Team');
    assert.equal(out.inGroup, 0);
  });

  it('works as before when no rule covers the claim, and leaves the claim for the manager when nobody fits', () => {
    const out = autoAssign([person('Asha', { lines: ['motor'] })], { line: 'motor', region: 'west', status: 'registered', claimType: 'theft' }, 'standard', [rule('health', { line: 'health' })]);
    assert.equal(out.via, 'team');
    assert.equal(out.rule, null);
    assert.equal(out.picked?.id, 'Asha');
    const nobody = autoAssign([person('North', { lines: ['motor'], regions: ['north'] })], { line: 'motor', region: 'west', status: 'registered', claimType: 'theft' }, 'standard', [rule('west', { region: 'west', people: [{ id: 'North', name: 'North' }] })]);
    assert.equal(nobody.via, 'fallback');
    assert.equal(nobody.picked, null);
  });

  it('reads stored rules defensively and leaves malformed ones out', () => {
    assert.deepEqual(parseAssignmentRules(null), []);
    assert.deepEqual(parseAssignmentRules({ rules: 'x' }), []);
    const parsed = parseAssignmentRules({ rules: [
      rule('good'),
      { id: 'no-people', line: 'motor', region: null, claimType: null, lane: null, people: [] },
      { id: 'bad-line', line: 'travel', people: [{ id: 'a', name: 'A' }] },
      { id: 'bad-type', line: 'health', claimType: 'theft', people: [{ id: 'a', name: 'A' }] },
      7,
    ] });
    assert.deepEqual(parsed.map((r) => r.id), ['good']);
  });

  it('names what is wrong with a rule', () => {
    assert.deepEqual(assignmentRuleProblems(rule('ok')), []);
    assert.match(assignmentRuleProblems(rule('x', { people: [] })).join(' '), /at least one person/);
    assert.match(assignmentRuleProblems(rule('x', { lane: 'urgent' })).join(' '), /lane/);
    assert.match(assignmentRuleProblems(rule('x', { claimType: 'cashless' })).join(' '), /motor rule cannot name cashless/);
    assert.match(assignmentRuleProblems(rule('x', { people: [{ id: 'a', name: 'A' }, { id: 'a', name: 'A' }] })).join(' '), /named twice/);
  });

  it('describes a rule in plain words', () => {
    assert.equal(describeAssignmentRule(rule('w', { region: 'west', people: [{ id: 'a', name: 'Asha Rao' }, { id: 'b', name: 'Bina Shah' }] })), 'Motor claims, in the west region, go to Asha Rao or Bina Shah.');
    assert.equal(describeAssignmentRule(rule('h', { line: 'health', claimType: 'cashless', lane: 'complex' })), 'Health cashless claims, complex, in any region, go to Asha Rao.');
  });

  it('keeps a manager to their own lines and regions when they change the rules', () => {
    const westManager = { lines: ['motor'], regions: ['west'] };
    assert.equal(managerCoversRule(westManager, { line: 'motor', region: 'west' }), true);
    assert.equal(managerCoversRule(westManager, { line: 'motor', region: null }), false, 'a regional manager cannot write an any-region rule');
    assert.equal(managerCoversRule(westManager, { line: 'health', region: 'west' }), false);
    assert.equal(managerCoversRule({ lines: ['motor'], regions: [] }, { line: 'motor', region: null }), true);

    const live = [rule('w', { region: 'west' }), rule('n', { region: 'north' }), rule('h', { line: 'health', region: 'west' })];
    const added = changeAssignmentRules(live, { remove: ['w'], add: rule('w2', { region: 'west', lane: 'complex' }) }, westManager);
    assert.ok('rules' in added);
    assert.deepEqual(added.rules.map((r) => r.id), ['n', 'h', 'w2'], 'rules outside their reach stay as they are');
    assert.match((changeAssignmentRules(live, { remove: ['n'], add: null }, westManager) as { error: string }).error, /own lines and regions/);
    assert.match((changeAssignmentRules(live, { remove: [], add: rule('x', { region: 'north' }) }, westManager) as { error: string }).error, /your regions: west/);
    assert.match((changeAssignmentRules(live, { remove: [], add: rule('x', { region: 'west' }) }, westManager) as { error: string }).error, /already exists/);
    assert.match((changeAssignmentRules(live, { remove: ['gone'], add: null }, westManager) as { error: string }).error, /no longer live/);
    assert.match((changeAssignmentRules(live, { remove: [], add: null }, westManager) as { error: string }).error, /Remove a rule or add one/);
    const replaced = changeAssignmentRules(live, { remove: ['w'], add: rule('w3', { region: 'west' }) }, westManager);
    assert.ok('rules' in replaced, 'a rule for the same claims can replace one removed in the same change');
  });
});

// ---------------------------------------------------------------- drafting and approving the rules (in-memory Postgres)

describe('drafting assignment rules', () => {
  const MANAGER = '00000000-0000-0000-0000-0000000000a1';
  const OTHER_MANAGER = '00000000-0000-0000-0000-0000000000a2';
  const ADMIN = '00000000-0000-0000-0000-0000000000a3';
  const ASHA = '00000000-0000-0000-0000-0000000000b1';
  const BINA = '00000000-0000-0000-0000-0000000000b2';
  const NORTH = '00000000-0000-0000-0000-0000000000b3';
  const DOCTOR = '00000000-0000-0000-0000-0000000000b4';
  const actor = (id: string, roles: string[], over: Partial<UserActor> = {}): UserActor => ({
    kind: 'user', id, name: id.slice(-2), email: `${id.slice(-2)}@x`, userKind: 'staff', roles, lines: ['motor'], regions: ['west'],
    authorityLimitPaise: 0, partyId: null, partnerId: null, partnerType: null, partnerName: null, persona: null, language: 'en', ...over,
  } as UserActor);

  async function setup() {
    const pg = new PGlite();
    await pg.exec(`
      create schema insure;
      create table insure.users (id uuid primary key, display_name text not null, kind text not null, active boolean not null default true,
        lines text[] not null default '{}', regions text[] not null default '{}');
      create table insure.role_assignments (user_id uuid, role text, status text not null default 'active');
      -- As in the real schema, a claim has no region of its own: it is the policyholder's.
      create table insure.parties (id serial primary key, region text);
      create table insure.policies (id serial primary key, party_id integer references insure.parties(id));
      create table insure.claims (id serial primary key, policy_id integer references insure.policies(id), line text, claim_type text, lane text, status text, created_at timestamptz default now());
      create table insure.config_items (
        id uuid primary key default gen_random_uuid(), kind text not null, key text not null, version integer not null,
        state text not null default 'draft' check (state in ('draft', 'tested', 'approved', 'scheduled', 'live', 'retired', 'rejected')),
        body jsonb not null, reason text not null, test_report jsonb, author text not null, approver text, third_eye text,
        emergency boolean not null default false, effective_from timestamptz, created_at timestamptz not null, approved_at timestamptz,
        live_at timestamptz, retired_at timestamptz, business_owner_id uuid, unique (kind, key, version), check (approver is null or approver <> author));
      insert into insure.users(id, display_name, kind, lines, regions) values
        ('${MANAGER}', 'Meera Manager', 'staff', '{motor}', '{west}'), ('${OTHER_MANAGER}', 'Omar Manager', 'staff', '{motor}', '{west}'),
        ('${ADMIN}', 'Administrator', 'admin', '{}', '{}'),
        ('${ASHA}', 'Asha Rao', 'staff', '{motor}', '{west}'), ('${BINA}', 'Bina Shah', 'staff', '{health,motor}', '{}'),
        ('${NORTH}', 'Nikhil North', 'staff', '{motor}', '{north}'), ('${DOCTOR}', 'Dr Divya', 'staff', '{motor}', '{west}');
      insert into insure.role_assignments(user_id, role) values ('${MANAGER}', 'claims_manager'), ('${OTHER_MANAGER}', 'claims_manager'),
        ('${ADMIN}', 'rules_configurator'), ('${ASHA}', 'claims_processor'), ('${BINA}', 'senior_processor'), ('${NORTH}', 'claims_processor'),
        ('${DOCTOR}', 'motor_assessor');
      insert into insure.parties(region) values ('west');
      insert into insure.policies(party_id) values (1);
      insert into insure.claims(policy_id, line, claim_type, lane, status) values
        (1, 'motor', 'own_damage', 'standard', 'registered'), (1, 'motor', 'theft', 'complex', 'registered'), (1, 'health', 'cashless', 'fast', 'registered');`);
    const db: Ctx['db'] = {
      query: async <T,>(sql: string, params?: unknown[]) => (await pg.query(sql, params)).rows as T[],
      one: async <T,>(sql: string, params?: unknown[]) => (await pg.query(sql, params)).rows[0] as T,
      maybe: async <T,>(sql: string, params?: unknown[]) => ((await pg.query(sql, params)).rows[0] as T | undefined) ?? null,
    };
    const ctx = (a: UserActor): Ctx => ({ db, actor: a, now: new Date(), events: [], audits: [], after: [] });
    return { pg, db, ctx };
  }

  const westMotor = { line: 'motor' as const, region: 'west', claimType: null, lane: null };

  it('lets only a claims manager draft, inside their own reach, naming people who can take the claims', async () => {
    const { pg, ctx } = await setup();
    try {
      const manager = actor(MANAGER, ['claims_manager']);
      await assert.rejects(draftAssignmentRules(ctx(actor(ASHA, ['claims_processor'])), { remove: [], add: { ...westMotor, people: [ASHA] }, reason: 'West motor claims to Asha' }), /claims_manager/);
      await assert.rejects(draftAssignmentRules(ctx(manager), { remove: [], add: { ...westMotor, people: [ASHA] }, reason: 'short' }), /in a sentence/);
      await assert.rejects(draftAssignmentRules(ctx(manager), { remove: [], add: { ...westMotor, people: [NORTH] }, reason: 'West motor claims to Nikhil' }), /Nikhil North does not cover the west region/);
      await assert.rejects(draftAssignmentRules(ctx(manager), { remove: [], add: { ...westMotor, people: [DOCTOR] }, reason: 'West motor claims to the assessor' }), /not a claims processor/);
      await assert.rejects(draftAssignmentRules(ctx(manager), { remove: [], add: { ...westMotor, region: null, people: [ASHA] }, reason: 'All motor claims to Asha' }), /your regions: west/);

      const c = ctx(manager);
      const row = await draftAssignmentRules(c, { remove: [], add: { ...westMotor, people: [ASHA, BINA] }, reason: 'West motor claims to Asha and Bina' });
      assert.equal(row.version, 1);
      const saved = (await pg.query<{ state: string; author: string; body: { rules: AssignmentRule[] }; business_owner_id: string }>('select state, author, body, business_owner_id from insure.config_items')).rows[0];
      assert.equal(saved.state, 'draft');
      assert.equal(saved.author, MANAGER);
      assert.equal(saved.business_owner_id, MANAGER);
      assert.deepEqual(saved.body.rules[0].people.map((p) => p.name), ['Asha Rao', 'Bina Shah']);
      assert.equal(c.audits[0].action, 'config.drafted');

      await assert.rejects(draftAssignmentRules(ctx(actor(OTHER_MANAGER, ['claims_manager'])), { remove: [], add: { ...westMotor, lane: 'complex', people: [BINA] }, reason: 'Complex west motor claims to Bina' }), /still draft/);
    } finally {
      await pg.close();
    }
  });

  it('lets only the author withdraw a draft, and keeps the approval with the administrator', async () => {
    const { pg, ctx } = await setup();
    try {
      const manager = actor(MANAGER, ['claims_manager']);
      const other = actor(OTHER_MANAGER, ['claims_manager']);
      const admin = actor(ADMIN, ['rules_configurator'], { userKind: 'admin', lines: [], regions: [] });
      const { id } = await draftAssignmentRules(ctx(manager), { remove: [], add: { ...westMotor, people: [ASHA] }, reason: 'West motor claims to Asha' });

      await assert.rejects(assertAssignmentRulesApprover(ctx(manager), manager, MANAGER), /cannot approve it/);
      await assert.rejects(assertAssignmentRulesApprover(ctx(other), other, MANAGER), /administrator approves them/);
      await assert.doesNotReject(assertAssignmentRulesApprover(ctx(admin), admin, MANAGER));
      await assert.doesNotReject(assertAssignmentRulesApprover(ctx(other), other, ADMIN), 'a version the administrator wrote goes to the manager as usual');

      await assert.rejects(withdrawAssignmentRules(ctx(other), id), /Only the person who drafted it/);
      await withdrawAssignmentRules(ctx(manager), id);
      assert.equal((await pg.query<{ state: string }>('select state from insure.config_items where id = $1', [id])).rows[0].state, 'rejected');
      const next = await draftAssignmentRules(ctx(manager), { remove: [], add: { ...westMotor, people: [BINA] }, reason: 'West motor claims to Bina instead' });
      assert.equal(next.version, 2, 'a withdrawn draft no longer blocks the next one');
    } finally {
      await pg.close();
    }
  });

  it('replays recent claims against a draft and reports who would get them', async () => {
    const { pg, ctx } = await setup();
    try {
      const admin = actor(ADMIN, ['rules_configurator'], { userKind: 'admin', lines: [], regions: [] });
      const body = { rules: [
        { id: 'r1', line: 'motor', region: 'west', claimType: null, lane: null, people: [{ id: ASHA, name: 'Asha Rao' }] },
        { id: 'r2', line: 'motor', region: 'west', claimType: 'theft', lane: null, people: [{ id: NORTH, name: 'Nikhil North' }] },
      ] };
      const report = await replayAssignmentRules(ctx(admin), body);
      assert.equal(report.replayed, 3);
      assert.equal(report.covered, 2);
      assert.deepEqual((report.rules as Array<{ claims: number }>).map((r) => r.claims), [1, 1]);
      assert.match(String(report.summary), /3 claims from the last 30 days replayed: 2 would go first/);
      assert.match((report.warnings as string[])[0], /Nikhil North does not cover the west region/);
      await assert.rejects(replayAssignmentRules(ctx(admin), { rules: [{ id: 'bad', line: 'travel', people: [] }] }), /incomplete/);
    } finally {
      await pg.close();
    }
  });
});
