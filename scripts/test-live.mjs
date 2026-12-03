import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { loadLocalEnvironment } from './database.mjs';

loadLocalEnvironment();
const credentials = JSON.parse(await readFile('.env.demo.local', 'utf8'));
const clients = [];
let app;
try {
  const login = async (role) => {
    assert.ok(credentials[role], `Missing seeded credentials for ${role}`);
    const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await db.auth.signInWithPassword(credentials[role]);
    assert.equal(error?.code, undefined, `Auth sign-in failed for ${role}`);
    clients.push(db);
    return { db, token: data.session.access_token };
  };
  const intake = await login('intake');
  const analyst = await login('analyst');
  const outsider = await login('outsider');
  const anonymous = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  assert.ok((await anonymous.rpc('casefile_public_site')).data?.headline);
  assert.ok((await anonymous.rpc('casefile_list_workspaces')).error);
  assert.equal((await outsider.db.rpc('casefile_get_case', { p_slug: 'sample', p_case_ref: 'LC-1042' })).error?.code, 'PT404');

  // Run the actual production app with real Auth/PostgREST for HTTP contract checks.
  const port = process.env.TEST_APP_PORT ?? '3117';
  if (!process.env.APP_BASE_URL) {
    app = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '--port', port, '--hostname', '127.0.0.1'], {
      windowsHide: true, stdio: ['ignore','pipe','pipe'], env: process.env,
    });
    app.stdout.resume();
    app.stderr.resume();
  }
  const base = process.env.APP_BASE_URL ?? `http://127.0.0.1:${port}`;
  const target = new URL(base);
  if (target.protocol !== 'https:' && !['127.0.0.1','localhost'].includes(target.hostname)) throw new Error('Remote test targets require HTTPS.');
  const deadline = Date.now() + 30000;
  let ready = false;
  while (Date.now() < deadline && !ready) {
    ready = await fetch(`${base}/api/health`).then((response) => response.ok).catch(() => false);
    if (!ready) await new Promise((resolve) => setTimeout(resolve, 200));
  }
  assert.ok(ready, 'Production server must start');
  const page = await fetch(base);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Tamarind Office Supply/);
  const cases = `${base}/api/v1/workspaces/sample/cases`;
  assert.equal((await fetch(cases)).status, 401);
  const post = (url, actor, payload, retry = randomUUID()) => fetch(url, {
    method: 'POST', headers: { Authorization: `Bearer ${actor.token}`, 'Content-Type': 'application/json', 'Idempotency-Key': retry },
    body: JSON.stringify(payload),
  });
  const createInput = { payload: { applicantName: 'Live integration sample', amountMinor: '180000000', purpose: 'Synthetic integration verification of the lending workflow.' } };
  const retry = randomUUID();
  const created = await post(cases, intake, createInput, retry);
  assert.equal(created.status, 201);
  const first = await created.json();
  assert.deepEqual(await (await post(cases, intake, createInput, retry)).json(), first);
  const commands = `${cases}/${first.caseRef}/commands`;
  let version = first.version;
  async function command(actor, type, payload = {}) {
    const response = await post(commands, actor, { type, expectedVersion: version, payload });
    assert.equal(response.status, 200, `${type} should succeed`);
    const result = await response.json();
    version = result.version;
    return result;
  }
  await command(intake, 'submitIntake');
  await command(analyst, 'claimCase');
  await command(analyst, 'requestEvidence', { slot: 'inventory', reason: 'Please supply the current synthetic inventory statement.' });
  await command(intake, 'addEvidence', { slot: 'inventory', title: 'Current sample inventory', content: 'SAMPLE DOCUMENT. Fictional stock valuation for integration verification only.' });
  await command(intake, 'resubmitEvidence');
  await command(analyst, 'claimCase');
  const detailUrl = `${cases}/${first.caseRef}`;
  const detail = await (await fetch(detailUrl, { headers: { Authorization: `Bearer ${analyst.token}` } })).json();
  await command(analyst, 'verifyEvidence', { evidenceId: detail.evidence[0].id });
  assert.equal((await fetch(detailUrl, { headers: { Authorization: `Bearer ${outsider.token}` } })).status, 404);
  const verified = await (await fetch(detailUrl, { headers: { Authorization: `Bearer ${analyst.token}` } })).json();
  assert.ok(verified.evidence[0].verifiedAt);
  console.log(`Real Auth, Data API and production HTTP workflow passed for ${first.caseRef}. Synthetic verification record retained.`);
} catch (error) {
  console.error('Live integration check failed.', error.code ?? error.message);
  process.exitCode = 1;
} finally {
  app?.kill();
  for (const client of clients) await client.auth.signOut({ scope: 'local' });
}
