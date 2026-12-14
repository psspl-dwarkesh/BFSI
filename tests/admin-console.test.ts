// Control console changes for the one-administrator setup: editing threshold values and template text as form fields,
// the author withdrawing their own configuration draft, nobody revoking their own roles, model endorsement by someone
// other than the owner, and one access review at a time. The domain functions run against a small fake database that
// answers the queries they make and records the writes.
// Run: node --test tests/admin-console.test.ts

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { applyTemplateEdits, applyThresholdEdits, fieldLabel, thresholdFields } from '../src/server/domain/admin-config-form.ts';
import { endorseModel, revokeRole, startAccessReview, withdrawConfig } from '../src/server/domain/admin.ts';
import type { Ctx, Db } from '../src/server/db.ts';
import type { MessageTemplate } from '../src/server/config.ts';
import type { Role, UserActor } from '../src/server/core/types.ts';

const ADMIN = 'a0000000-0000-4000-8000-000000000001';
const MANAGER = 'a0000000-0000-4000-8000-000000000002';

function actor(id: string, roles: Role[]): UserActor {
  return {
    kind: 'user', id, name: id === ADMIN ? 'Administrator' : 'Arjun Reddy', email: 'x@abhaya.example', userKind: id === ADMIN ? 'admin' : 'staff', roles,
    lines: [], regions: [], authorityLimitPaise: 0, partyId: null, partnerId: null, partnerType: null, partnerName: null, persona: null,
    language: 'en', conflicts: [], breakGlassUntil: null,
  };
}

/** A fake database: `answer` returns the rows for a query; every statement is kept in `log`. */
function fakeCtx(who: UserActor, answer: (sql: string, params: unknown[]) => unknown[]): Ctx & { log: Array<{ sql: string; params: unknown[] }> } {
  const log: Array<{ sql: string; params: unknown[] }> = [];
  const run = async (sql: string, params: unknown[] = []) => { log.push({ sql, params }); return answer(sql, params); };
  const db: Db = {
    query: async <T>(sql: string, params?: unknown[]) => (await run(sql, params)) as T[],
    one: async <T>(sql: string, params?: unknown[]) => {
      const rows = await run(sql, params);
      if (!rows.length) throw new Error(`no row for ${sql}`);
      return rows[0] as T;
    },
    maybe: async <T>(sql: string, params?: unknown[]) => ((await run(sql, params))[0] ?? null) as T | null,
  };
  return { db, actor: who, now: new Date('2026-12-15T10:00:00+05:30'), events: [], audits: [], after: [], log } as unknown as Ctx & { log: typeof log };
}

const CLAIM_THRESHOLDS = {
  stpCapPaise: { cashless: 5_000_000, reimbursement: 2_500_000 },
  fastLaneMaxPaise: 10_000_000,
  samplingRatePercent: 5,
  confidenceThreshold: 0.85,
  queryDeadlineDays: 15,
  queryReminderDays: [1, 3, 7],
  outerBounds: { stpCapMaxPaise: 10_000_000, samplingMinPercent: 2, confidenceMin: 0.7 },
};

describe('threshold form fields', () => {
  it('offers the numbers in rupees, percent and days, and never the outer bounds', () => {
    const fields = thresholdFields(CLAIM_THRESHOLDS);
    const paths = fields.map((f) => f.path);
    assert.ok(paths.includes('stpCapPaise.cashless'));
    assert.ok(paths.includes('queryReminderDays'));
    assert.ok(!paths.some((p) => p.startsWith('outerBounds')));
    const cashless = fields.find((f) => f.path === 'stpCapPaise.cashless')!;
    assert.equal(cashless.unit, 'rupees');
    assert.equal(cashless.value, '50000');
    assert.equal(cashless.group, 'STP cap');
    assert.equal(fields.find((f) => f.path === 'samplingRatePercent')!.unit, 'percent');
    assert.equal(fields.find((f) => f.path === 'queryDeadlineDays')!.unit, 'days');
    assert.equal(fieldLabel('fastLaneMaxPaise'), 'Fast lane max');
  });

  it('turns rupees back into paise, reports what changed, and leaves the rest alone', () => {
    const edit = applyThresholdEdits(CLAIM_THRESHOLDS, { 'f:stpCapPaise.cashless': '60,000', 'f:samplingRatePercent': '5', 'f:queryReminderDays': '1, 3, 10' });
    assert.ok(edit.ok);
    if (!edit.ok) return;
    assert.deepEqual(edit.changed.sort(), ['queryReminderDays', 'stpCapPaise.cashless']);
    assert.equal((edit.body.stpCapPaise as Record<string, number>).cashless, 6_000_000);
    assert.deepEqual(edit.body.queryReminderDays, [1, 3, 10]);
    assert.deepEqual(edit.body.outerBounds, CLAIM_THRESHOLDS.outerBounds);
    assert.equal(CLAIM_THRESHOLDS.stpCapPaise.cashless, 5_000_000, 'the base is not changed');
  });

  it('refuses values it cannot read and keys it does not offer', () => {
    assert.equal(applyThresholdEdits(CLAIM_THRESHOLDS, { 'f:fastLaneMaxPaise': 'ten' }).ok, false);
    assert.equal(applyThresholdEdits(CLAIM_THRESHOLDS, { 'f:fastLaneMaxPaise': '-1' }).ok, false);
    assert.equal(applyThresholdEdits(CLAIM_THRESHOLDS, { 'f:fastLaneMaxPaise': '10.555' }).ok, false);
    assert.equal(applyThresholdEdits(CLAIM_THRESHOLDS, { 'f:queryDeadlineDays': '2.5' }).ok, false);
    assert.equal(applyThresholdEdits(CLAIM_THRESHOLDS, { 'f:samplingRatePercent': '120' }).ok, false);
    const sneaky = applyThresholdEdits(CLAIM_THRESHOLDS, { 'f:outerBounds.stpCapMaxPaise': '1', 'f:newKey': '3' });
    assert.ok(sneaky.ok && sneaky.changed.length === 0 && !('newKey' in sneaky.body));
  });
});

describe('template text form', () => {
  const base: MessageTemplate = { category: 'service', channels: ['sms'], compliance: 'approved', en: { subject: 'S', body: 'Claim {{claim_no}}' }, hi: { subject: 'S', body: 'क्लेम {{claim_no}}' } };

  it('replaces both languages and keeps category, channels and compliance', () => {
    const edit = applyTemplateEdits(base, { enSubject: 'New', enBody: 'Your claim {{claim_no}}', hiSubject: 'नया', hiBody: 'आपका क्लेम {{claim_no}}' });
    assert.ok(edit.ok && edit.changed);
    if (!edit.ok) return;
    assert.equal(edit.body.category, 'service');
    assert.deepEqual(edit.body.channels, ['sms']);
    assert.equal(edit.body.hi.body, 'आपका क्लेम {{claim_no}}');
  });

  it('needs both languages and notices when nothing changed', () => {
    assert.equal(applyTemplateEdits(base, { enSubject: '', enBody: 'x', hiSubject: '', hiBody: ' ' }).ok, false);
    const same = applyTemplateEdits(base, { enSubject: 'S', enBody: 'Claim {{claim_no}}', hiSubject: 'S', hiBody: 'क्लेम {{claim_no}}' });
    assert.ok(same.ok && !same.changed);
  });
});

describe('withdrawing a configuration draft', () => {
  const row = (author: string, state: string) => ({ id: 'c1', kind: 'threshold', key: 'claims', version: 4, state, body: {}, author, approver: null, emergency: false, third_eye: null, effective_from: null, test_report: null });

  it('lets the author withdraw a draft or tested change, and audits it', async () => {
    for (const state of ['draft', 'tested']) {
      const ctx = fakeCtx(actor(ADMIN, ['threshold_owner']), (sql) => (sql.includes('from insure.config_items') ? [row(ADMIN, state)] : []));
      await withdrawConfig(ctx, 'c1', '');
      assert.ok(ctx.log.some((q) => q.sql.includes("set state = 'rejected'")));
      assert.equal(ctx.audits[0]?.action, 'config.withdrawn');
      assert.equal(ctx.audits[0]?.reason, 'Withdrawn by the author');
    }
  });

  it('refuses someone who did not write it, and a change already approved', async () => {
    const other = fakeCtx(actor(MANAGER, ['claims_manager']), () => [row(ADMIN, 'draft')]);
    await assert.rejects(withdrawConfig(other, 'c1', ''), /Only the person who wrote this change/);
    const approved = fakeCtx(actor(ADMIN, ['threshold_owner']), () => [row(ADMIN, 'approved')]);
    await assert.rejects(withdrawConfig(approved, 'c1', ''), /Only a draft or tested change/);
    assert.ok(!approved.log.some((q) => q.sql.startsWith('update')));
  });
});

describe('revoking roles', () => {
  it('refuses to let a person revoke their own role', async () => {
    const ctx = fakeCtx(actor(ADMIN, ['user_admin', 'security_admin']), () => []);
    await assert.rejects(revokeRole(ctx, ADMIN, 'model_owner', 'No longer needed'), /cannot revoke your own roles/);
    assert.equal(ctx.log.length, 0);
  });

  it('revokes someone else’s role with a reason', async () => {
    const ctx = fakeCtx(actor(ADMIN, ['user_admin']), () => []);
    await revokeRole(ctx, MANAGER, 'fraud_investigator', 'Moved to another team');
    assert.equal(ctx.audits[0]?.action, 'role.revoked');
  });
});

describe('model endorsement', () => {
  const model = { model_key: 'fraud', version: '2.1', owner_id: ADMIN };

  it('does not count the owner endorsing their own model', async () => {
    const ctx = fakeCtx(actor(ADMIN, ['model_owner']), () => [model]);
    await assert.rejects(endorseModel(ctx, 'm1', 'Checked the validation pack'), /You own this model/);
  });

  it('records the compliance auditor’s endorsement', async () => {
    const ctx = fakeCtx(actor(MANAGER, ['compliance_auditor']), () => [model]);
    await endorseModel(ctx, 'm1', 'Validation pack reviewed');
    assert.equal(ctx.audits[0]?.action, 'model.promotion_endorsed');
    assert.equal(ctx.audits[0]?.record_ref, 'fraud@2.1');
  });
});

describe('access reviews', () => {
  it('starts one review at a time', async () => {
    const ctx = fakeCtx(actor(ADMIN, ['security_admin']), (sql) => (sql.includes('decision is null') ? [{ n: 3 }] : []));
    await assert.rejects(startAccessReview(ctx, 'Access review, December 2026'), /still open/);
  });

  it('gives each line a reviewer who is not the person under review', async () => {
    const ctx = fakeCtx(actor(ADMIN, ['security_admin']), (sql) => {
      if (sql.includes('decision is null')) return [{ n: 0 }];
      if (sql.includes("r.status = 'active' and u.kind in")) return [{ user_id: ADMIN, role: 'security_admin' }, { user_id: MANAGER, role: 'claims_manager' }];
      if (sql.includes("r.role in ('security_admin','claims_manager')")) return [{ id: ADMIN }, { id: MANAGER }];
      return [];
    });
    assert.equal(await startAccessReview(ctx, 'Access review, December 2026'), 2);
    const inserts = ctx.log.filter((q) => q.sql.startsWith('insert into insure.access_reviews'));
    for (const q of inserts) assert.notEqual(q.params[1], q.params[3]);
  });
});
