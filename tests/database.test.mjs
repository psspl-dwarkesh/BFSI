import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

const people = {
  intake: '10000000-0000-4000-8000-000000000001',
  analyst: '10000000-0000-4000-8000-000000000002',
  otherAnalyst: '10000000-0000-4000-8000-000000000003',
  outsider: '10000000-0000-4000-8000-000000000004',
  admin: '10000000-0000-4000-8000-000000000005',
  otherIntake: '10000000-0000-4000-8000-000000000006',
};

test('case intake SQL and access boundaries', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  `);
  for (const filename of (await readdir(new URL('../supabase/migrations/', import.meta.url))).filter((name) => name.endsWith('.sql')).sort()) {
    const migration = await readFile(new URL(`../supabase/migrations/${filename}`, import.meta.url), 'utf8');
    await db.exec(migration);
  }
  await db.exec("insert into casefile.workspaces(slug, name) values ('sample', 'Sample A'), ('other', 'Sample B')");

  for (const [label, id] of Object.entries(people)) {
    const slug = label === 'outsider' ? 'other' : 'sample';
    const role = ({ otherAnalyst: 'analyst', otherIntake: 'intake', outsider: 'intake' })[label] ?? label;
    await db.query('insert into auth.users values ($1)', [id]);
    await db.query('insert into casefile.memberships(workspace_id, user_id) select id, $1 from casefile.workspaces where slug = $2', [id, slug]);
    await db.query('insert into casefile.membership_roles select id, $1, $3 from casefile.workspaces where slug = $2', [id, slug, role]);
  }

  async function run(role, id, sql, values = []) {
    await db.exec(`set role ${role}`);
    try {
      await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id ?? '']);
      return (await db.query(sql, values)).rows[0]?.result;
    } finally {
      await db.exec('reset role');
    }
  }

  function write(actor, action, retryKey, reference = null, version = null, fields = {}, slug = 'sample') {
    return run('authenticated', actor, 'select public.casefile_write_case($1,$2,$3,$4,$5,$6::jsonb) as result',
      [slug, action, reference, version, retryKey, JSON.stringify(fields)]);
  }

  const queue = (actor, slug, limit = 25, stage = null, afterTime = null, afterRef = null) => run('authenticated', actor,
    'select public.casefile_list_cases($1,$2,$3,$4,$5) as result', [slug, limit, stage, afterTime, afterRef]);

  const fields = { applicantName: 'Tamarind Office Supply', amountMinor: '180000000', purpose: 'Inventory financing for the next quarter.' };
  let reference;

  await t.test('publishes only the explicit public projection to anonymous visitors', async () => {
    const content = await run('anon', null, 'select public.casefile_public_site() as result');
    assert.equal(content.brand, 'Casefile');
    assert.equal(content.sample.name, 'Tamarind Office Supply');
    await assert.rejects(run('anon', null, 'select * from casefile.public_site'), { code: '42501' });
  });

  await t.test('lists only active memberships, with no workspace RPC for anonymous clients', async () => {
    const workspaces = 'select public.casefile_list_workspaces() as result';
    assert.deepEqual(await run('authenticated', people.intake, workspaces), [{ name: 'Sample A', slug: 'sample', roles: ['intake'] }]);
    assert.deepEqual(await run('authenticated', people.outsider, workspaces), [{ name: 'Sample B', slug: 'other', roles: ['intake'] }]);
    assert.deepEqual(await run('authenticated', null, workspaces), []);
    await assert.rejects(run('anon', null, workspaces), { code: '42501' });
  });

  await t.test('creates one draft and replays an identical request', async () => {
    const first = await write(people.intake, 'createCase', 'create-first-draft');
    reference = first.caseRef;
    assert.equal(reference, 'LC-1042');
    assert.equal(first.stage, 'draft');
    assert.deepEqual(await write(people.intake, 'createCase', 'create-first-draft'), first);
    await assert.rejects(write(people.intake, 'createCase', 'create-first-draft', null, null, fields), { code: 'PT409' });
  });

  await t.test('rejects incomplete submissions and persists a corrected draft', async () => {
    await assert.rejects(write(people.intake, 'submitIntake', 'submit-first-draft', reference, 1), { code: 'PT422' });
    await assert.rejects(write(people.otherIntake, 'saveDraft', 'someone-else-save', reference, 1, fields), { code: 'PT403' });
    await assert.rejects(write(people.intake, 'saveDraft', 'invalid-amount-key', reference, 1, { ...fields, amountMinor: '1000000001' }), { code: 'PT422' });
    assert.equal((await write(people.intake, 'saveDraft', 'save-corrected-draft', reference, 1, fields)).version, 2);
    const detail = await run('authenticated', people.analyst, 'select public.casefile_get_case($1,$2) as result', ['sample', reference]);
    assert.equal(detail.amountMinor, fields.amountMinor);
    assert.equal(detail.purpose, fields.purpose);
    assert.deepEqual(detail.actions, []);
    assert.deepEqual(detail.activity.map(({ action, performedByViewer }) => [action, performedByViewer]), [['saveDraft', false], ['createCase', false]]);
    const intakeDetail = await run('authenticated', people.intake, 'select public.casefile_get_case($1,$2) as result', ['sample', reference]);
    assert.deepEqual(intakeDetail.actions, ['saveDraft', 'submitIntake', 'addEvidence']);
    assert.equal(intakeDetail.activity[0].performedByViewer, true);
    assert.equal((await write(people.intake, 'submitIntake', 'submit-first-draft', reference, 2)).stage, 'review_ready');
  });

  await t.test('only an eligible analyst can claim the current version', async () => {
    const ready = await queue(people.analyst, 'sample', 25, 'review_ready');
    assert.equal(ready.length, 1);
    assert.ok(ready[0].dueAt);
    const available = await run('authenticated', people.analyst, 'select public.casefile_get_case($1,$2) as result', ['sample', reference]);
    assert.deepEqual(available.actions, ['claimCase']);
    await assert.rejects(write(people.intake, 'claimCase', 'intake-claim-attempt', reference, 3), { code: 'PT404' });
    const claimed = await write(people.analyst, 'claimCase', 'analyst-first-claim', reference, 3);
    assert.equal(claimed.version, 4);
    assert.equal(claimed.stage, 'in_review');
    assert.deepEqual(await write(people.analyst, 'claimCase', 'analyst-first-claim', reference, 3), claimed);
    await assert.rejects(write(people.otherAnalyst, 'claimCase', 'analyst-stale-claim', reference, 3), { code: 'PT409' });
    const events = await db.query('select command from casefile.case_events where case_ref = $1 order by version', [reference]);
    assert.deepEqual(events.rows.map(({ command }) => command), ['createCase', 'saveDraft', 'submitIntake', 'claimCase']);
  });

  await t.test('scopes the queue and cursor to the requesting tenant', async () => {
    await write(people.intake, 'createCase', 'create-second-case');
    const first = await queue(people.analyst, 'sample', 1);
    const second = await queue(people.analyst, 'sample', 1, null, first[0].updatedAt, first[0].caseRef);
    assert.equal(first.length, 1);
    assert.equal(second.length, 1);
    assert.notEqual(first[0].caseRef, second[0].caseRef);
    assert.deepEqual(await queue(people.outsider, 'other'), []);
    await assert.rejects(queue(people.outsider, 'sample'), { code: 'PT404' });
    await assert.rejects(queue(people.admin, 'sample'), { code: 'PT404' });
    await assert.rejects(run('authenticated', people.outsider, 'select public.casefile_get_case($1,$2) as result', ['sample', reference]), { code: 'PT404' });
  });

  await t.test('requests a replacement, preserves versions and verifies only the latest evidence', async () => {
    const detail = (actor) => run('authenticated', actor, 'select public.casefile_get_case($1,$2) as result', ['sample', reference]);
    const request = { slot: 'inventory', reason: 'Please supply the November inventory statement for review.' };
    const requested = await write(people.analyst, 'requestEvidence', 'request-inventory-01', reference, 4, request);
    assert.equal(requested.stage, 'needs_evidence');
    assert.deepEqual(await write(people.analyst, 'requestEvidence', 'request-inventory-01', reference, 4, request), requested);
    assert.equal((await queue(people.intake, 'sample', 25, 'needs_evidence')).length, 1);
    await assert.rejects(write(people.intake, 'resubmitEvidence', 'resubmit-too-soon', reference, 5), { code: 'PT422' });
    const document = { slot: 'inventory', title: 'October inventory', content: 'SAMPLE — October stock valuation INR 2200000. Fictional record.' };
    await assert.rejects(write(people.otherIntake, 'addEvidence', 'wrong-intake-user', reference, 5, document), { code: 'PT403' });
    await assert.rejects(write(people.outsider, 'addEvidence', 'wrong-tenant-user', reference, 5, document), { code: 'PT404' });
    await assert.rejects(write(people.intake, 'addEvidence', 'wrong-evidence-slot', reference, 5, { ...document, slot: 'registration' }), { code: 'PT422' });
    await write(people.intake, 'addEvidence', 'add-inventory-v1', reference, 5, document);
    await write(people.intake, 'resubmitEvidence', 'resubmit-inventory', reference, 6);
    await write(people.analyst, 'claimCase', 'reclaim-inventory', reference, 7);
    const v1 = (await detail(people.analyst)).evidence[0];
    await write(people.analyst, 'verifyEvidence', 'verify-inventory-1', reference, 8, { evidenceId: v1.id });
    assert.ok((await detail(people.analyst)).evidence[0].verifiedAt);
    await write(people.analyst, 'requestEvidence', 'request-inventory-02', reference, 9, request);
    await assert.rejects(write(people.intake, 'resubmitEvidence', 'old-version-attempt', reference, 10), { code: 'PT422' });
    await write(people.intake, 'addEvidence', 'add-inventory-v2', reference, 10, { ...document, title: 'November inventory' });
    await write(people.intake, 'resubmitEvidence', 'resubmit-inventory-2', reference, 11);
    await write(people.analyst, 'claimCase', 'reclaim-inventory-2', reference, 12);
    const next = await detail(people.analyst);
    assert.equal(next.evidence.length, 2);
    assert.equal(next.evidence[0].revision, 2);
    assert.equal(next.evidence[0].verifiedAt, null);
    assert.ok(next.evidence[1].verifiedAt);
    assert.equal(next.evidenceRequest, null);
    await assert.rejects(write(people.analyst, 'verifyEvidence', 'verify-old-version', reference, 13, { evidenceId: v1.id }), { code: 'PT409' });
    await assert.rejects(write(people.otherAnalyst, 'verifyEvidence', 'verify-other-owner', reference, 13, { evidenceId: next.evidence[0].id }), { code: 'PT403' });
    await write(people.analyst, 'verifyEvidence', 'verify-inventory-2', reference, 13, { evidenceId: next.evidence[0].id });
    await assert.rejects(run('authenticated', people.intake, 'select * from casefile.evidence_versions'), { code: '42501' });
    await assert.rejects(run('authenticated', people.intake, 'select public.casefile_get_intake($1,$2) as result', ['sample', reference]), { code: '42501' });
  });

  await t.test('denies anonymous RPC, direct case reads and replay after removal', async () => {
    await assert.rejects(run('anon', null, 'select public.casefile_get_case($1,$2) as result', ['sample', reference]), { code: '42501' });
    await assert.rejects(run('authenticated', people.intake, 'select * from casefile.cases'), { code: '42501' });
    await db.query('update casefile.memberships set active = false where user_id = $1', [people.intake]);
    assert.deepEqual(await run('authenticated', people.intake, 'select public.casefile_list_workspaces() as result'), []);
    await assert.rejects(write(people.intake, 'createCase', 'create-first-draft'), { code: 'PT404' });
  });
});
