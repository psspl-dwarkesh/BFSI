// Unit tests for the control console data assistant's intent matcher and role filter (pure, no database).
// Run: node --test tests/admin-assistant.test.ts

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  AREA_ORDER, STARTERS, areasFor, deniedAnswer, extractConfigKey, extractDays, extractPerson, extractRole, fallbackAnswer,
  followUps, helpAnswer, helpSuggestions, intentArea, likePattern, matchIntent, openers, startersFor,
} from '../src/server/read/admin-assistant-intents.ts';
import type { AssistantArea, Intent } from '../src/server/read/admin-assistant-intents.ts';

const FORBIDDEN_COPY = /\b(demo|sample|synthetic|fictional|ai|llm|model-generated|bot)\b|—/i;

describe('areasFor (role gates mirror the admin pages)', () => {
  it('gives each admin role only its own areas', () => {
    assert.deepEqual(areasFor(['user_admin']), ['users']);
    assert.deepEqual(areasFor(['rules_configurator']), ['rules']);
    assert.deepEqual(areasFor(['threshold_owner']), ['thresholds']);
    assert.deepEqual(areasFor(['template_admin']), ['templates']);
    assert.deepEqual(areasFor(['model_owner']), ['models']);
    assert.deepEqual(areasFor(['network_admin']), ['network']);
    assert.deepEqual(areasFor(['integration_admin']), ['health']);
    assert.deepEqual(areasFor(['security_admin']), ['users', 'audit', 'health']);
  });
  it('lets a compliance auditor read every area', () => {
    assert.deepEqual(areasFor(['compliance_auditor']), [...AREA_ORDER]);
  });
  it('combines roles and ignores non-admin roles', () => {
    assert.deepEqual(areasFor(['model_owner', 'network_admin']), ['models', 'network']);
    assert.deepEqual(areasFor(['claims_processor', 'policyholder']), []);
    assert.deepEqual(areasFor([]), []);
  });
});

describe('matchIntent', () => {
  const cases: Array<[string, Intent]> = [
    // help and fallback
    ['help', { name: 'help' }],
    ['What can you do?', { name: 'help' }],
    ['hello', { name: 'help' }],
    ['', { name: 'unknown' }],
    ['What is the weather in Mumbai?', { name: 'unknown' }],
    // users and access
    ['How many users are there?', { name: 'users_by_kind', kind: null }],
    ['How many staff users?', { name: 'users_by_kind', kind: 'staff' }],
    ['how many customers do we have', { name: 'users_by_kind', kind: 'customer' }],
    ['How many partner users?', { name: 'users_by_kind', kind: 'partner' }],
    ['Users by role', { name: 'users_by_role' }],
    ['Which users are inactive?', { name: 'users_inactive' }],
    ['who is inactive', { name: 'users_inactive' }],
    ['Who has more than one role?', { name: 'users_multi_role' }],
    ['users with multiple roles', { name: 'users_multi_role' }],
    ['Who has the rules configurator role?', { name: 'users_with_role', role: 'rules_configurator' }],
    ['list security administrators', { name: 'users_with_role', role: 'security_admin' }],
    ['who are the compliance auditors', { name: 'users_with_role', role: 'compliance_auditor' }],
    ['Who has the template & campaign admin role?', { name: 'users_with_role', role: 'template_admin' }],
    ['find user priya', { name: 'user_lookup', query: 'priya' }],
    ['Who is Rahul Mehta?', { name: 'user_lookup', query: 'rahul mehta' }],
    ['look up ops.lead@abhaya.in', { name: 'user_lookup', query: 'ops.lead@abhaya.in' }],
    // rule sets, thresholds, templates
    ['Which rule sets are live?', { name: 'config_live', kind: 'rule_set' }],
    ['Rule set versions in flight', { name: 'config_pending', kind: 'rule_set' }],
    ['draft rules awaiting approval', { name: 'config_pending', kind: 'rule_set' }],
    ['Rule set history', { name: 'config_history', kind: 'rule_set', key: null }],
    ['History of rule set renewal_addons', { name: 'config_history', kind: 'rule_set', key: 'renewal_addons' }],
    ['show the history of renewal_addons', { name: 'config_history', kind: 'rule_set', key: 'renewal_addons' }],
    ['renewal_addons rule set history', { name: 'config_history', kind: 'rule_set', key: 'renewal_addons' }],
    ['Which thresholds are live?', { name: 'config_live', kind: 'threshold' }],
    ['Pending threshold changes', { name: 'config_pending', kind: 'threshold' }],
    ['History of threshold claims', { name: 'config_history', kind: 'threshold', key: 'claims' }],
    ['Which templates are live?', { name: 'config_live', kind: 'template' }],
    ['Pending template changes', { name: 'config_pending', kind: 'template' }],
    ['History of template claim.registered', { name: 'config_history', kind: 'template', key: 'claim.registered' }],
    // models
    ['Models by stage', { name: 'models_by_stage', stage: null }],
    ['list champion models', { name: 'models_by_stage', stage: 'champion' }],
    ['Which model has the highest drift?', { name: 'models_drift' }],
    ['highest PSI', { name: 'models_drift' }],
    // partner network
    ['Partners by type', { name: 'partners_by_type', type: null }],
    ['how many hospitals are empanelled', { name: 'partners_by_type', type: 'hospital' }],
    ['list garages', { name: 'partners_by_type', type: 'garage' }],
    ['Garages in the network', { name: 'partners_by_type', type: 'garage' }],
    ['Inactive or suspended partners', { name: 'partners_inactive' }],
    ['suspended hospitals', { name: 'partners_inactive' }],
    // audit
    ['Recent audit events', { name: 'audit_recent', days: null }],
    ['Audit events today', { name: 'audit_recent', days: 1 }],
    ['audit events in the last 3 days', { name: 'audit_recent', days: 3 }],
    ['events by priya', { name: 'audit_by_person', person: 'priya', days: null }],
    ['Events by Priya Sharma in the last 7 days', { name: 'audit_by_person', person: 'priya sharma', days: 7 }],
    ['what did rahul do this week', { name: 'audit_by_person', person: 'rahul', days: 7 }],
    ['Failed sign-ins in the last 7 days', { name: 'failed_signins', days: 7 }],
    ['failed logins today', { name: 'failed_signins', days: 1 }],
    ['wrong passwords in the past 2 weeks', { name: 'failed_signins', days: 14 }],
    ['failed sign-ins', { name: 'failed_signins', days: 7 }],
    // health
    ['System health summary', { name: 'health_summary' }],
    ['Are any kill switches paused?', { name: 'kill_switches' }],
    ['Is catastrophe mode on?', { name: 'catastrophe' }],
    ['Queue depths', { name: 'queues' }],
  ];
  for (const [question, expected] of cases) {
    it(`"${question}"`, () => assert.deepEqual(matchIntent(question), expected));
  }

  it('is case and whitespace insensitive', () => {
    assert.deepEqual(matchIntent('  WHICH   RULE SETS ARE LIVE  '), matchIntent('which rule sets are live'));
  });

  it('maps every starter question to its own area', () => {
    for (const area of AREA_ORDER) {
      for (const q of STARTERS[area]) assert.equal(intentArea(matchIntent(q)), area, q);
    }
  });
});

describe('entity extraction', () => {
  it('clamps day windows to 1..90', () => {
    assert.equal(extractDays('last 500 days'), 90);
    assert.equal(extractDays('last 0 days'), 1);
    assert.equal(extractDays('this month'), 30);
    assert.equal(extractDays('no window here'), null);
  });
  it('rejects stop words and odd characters as config keys', () => {
    assert.equal(extractConfigKey('history of the rule sets'), null);
    assert.equal(extractConfigKey("history of rule set x'; drop table"), null);
    assert.equal(extractConfigKey('history of rule set renewal_addons.'), 'renewal_addons');
  });
  it('only accepts safe person names', () => {
    assert.equal(extractPerson('events by priya; drop table users'), null);
    assert.equal(extractPerson('events by the last 7 days'), null);
    assert.equal(extractPerson("events by o'brien"), "o'brien");
  });
  it('finds roles by key, label and alias', () => {
    assert.equal(extractRole('SIU people'), 'fraud_investigator');
    assert.equal(extractRole('model owners'), 'model_owner');
    assert.equal(extractRole('nothing here'), null);
  });
  it('escapes LIKE wildcards', () => {
    assert.equal(likePattern('50%_off\\'), '%50\\%\\_off\\\\%');
  });
});

describe('answers that need no database', () => {
  it('refuses areas outside the role, suggesting only visible areas', () => {
    const areas: AssistantArea[] = ['models'];
    const a = deniedAnswer('audit', areas);
    assert.equal(a.kind, 'denied');
    assert.match(a.text, /cannot see the audit area/);
    for (const s of a.suggestions) assert.equal(intentArea(matchIntent(s)), 'models');
  });
  it('help offers a chip for every visible area and only those', () => {
    for (const roles of [['security_admin'], ['compliance_auditor'], ['model_owner']]) {
      const areas = areasFor(roles);
      const a = helpAnswer(areas);
      for (const q of helpSuggestions(areas)) assert.ok(a.suggestions.includes(q), q);
      for (const s of a.suggestions) assert.ok(areas.includes(intentArea(matchIntent(s))!), s);
      assert.ok(a.suggestions.length >= Math.min(4, areas.flatMap((x) => STARTERS[x]).length));
    }
  });
  it('a one-area role still gets several chips when refused or not understood', () => {
    assert.deepEqual(openers(['models']), [...STARTERS.models]);
    assert.ok(deniedAnswer('users', ['network']).suggestions.length >= 2);
    assert.ok(fallbackAnswer(['rules']).suggestions.length >= 2);
  });
  it('help and fallback are honest when no area is open', () => {
    assert.deepEqual(helpAnswer([]).suggestions, []);
    assert.deepEqual(fallbackAnswer([]).suggestions, []);
  });
  it('follow-ups are 2 to 4 chips, never outside the visible areas, never the same question', () => {
    const roleSets: string[][] = [['compliance_auditor'], ['security_admin'], ['model_owner'], ['network_admin', 'template_admin'], ['rules_configurator']];
    for (const roles of roleSets) {
      const areas = areasFor(roles);
      for (const area of areas) {
        for (const q of STARTERS[area]) {
          const intent = matchIntent(q);
          const chips = followUps(intent, areas);
          assert.ok(chips.length >= 2 && chips.length <= 4, `${roles.join('+')} / ${q}: ${chips.length} chips`);
          assert.ok(!chips.includes(q), `${q} repeats itself`);
          for (const c of chips) {
            const ca = intentArea(matchIntent(c));
            assert.ok(ca && areas.includes(ca), `${c} is outside ${areas.join(',')}`);
          }
        }
      }
    }
  });
  it('follow-ups drop extra chips for areas the asker cannot see', () => {
    const chips = followUps(matchIntent('Models by stage'), ['models'], ['Recent audit events', 'Which model has the highest drift?']);
    assert.ok(!chips.includes('Recent audit events'));
    assert.ok(chips.includes('Which model has the highest drift?'));
  });
  it('interface copy avoids banned words and em dashes', () => {
    const areas = [...AREA_ORDER];
    const texts = [
      helpAnswer(areas).text, fallbackAnswer(areas).text, fallbackAnswer([]).text, helpAnswer([]).text,
      ...areas.map((a) => deniedAnswer(a, ['models']).text),
      ...startersFor(areas).flatMap((g) => [g.label, ...g.questions]),
    ];
    for (const t of texts) assert.ok(!FORBIDDEN_COPY.test(t), t);
  });
});
