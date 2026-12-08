// Core policy system adapter (§6.4 CLM-04, §11). Run: node --test tests/core-policy.test.ts
// A local HTTP server stands in for the core system so the real fetch path, headers and timeouts are exercised.

import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { after, before, describe, it } from 'node:test';

import { applyCorePolicy, corePolicyConfig, fetchCorePolicy, type CorePolicy } from '../src/server/adapters/core-policy.ts';
import type { CoverageInput } from '../src/server/engines/types.ts';

const CORE: CorePolicy = {
  policyNo: 'ABHP-5001', status: 'active', periodStart: '2026-04-01', periodEnd: '2027-03-31', firstInception: '2021-04-01',
  premiumMode: 'annual', premiumPaidUpTo: '2027-03-31', sumInsuredPaise: 75_000_000, cumulativeBonusPaise: 5_000_000, addOns: ['consumables'],
  deductiblePaise: 0, copayPercent: 0, wordingVersion: 'HF-2026.1',
  members: [{ memberNo: 'M1', name: 'Priya Sharma', dob: '1988-03-14', coveredSince: '2021-04-01', preExisting: [], active: true },
    { memberNo: 'M2', name: 'Kabir Sharma', dob: '2016-07-02', coveredSince: '2023-04-01', preExisting: ['asthma'], active: false }],
  vehicle: null, financier: null, endorsements: [],
};

let server: Server;
let base = '';
let seenAuth = '';

before(async () => {
  server = createServer((req, res) => {
    seenAuth = req.headers.authorization ?? '';
    const no = decodeURIComponent((req.url ?? '').split('/').pop() ?? '');
    if (no === 'SLOW-1') { setTimeout(() => res.end('{}'), 1500); return; }
    if (no === 'BROKEN-1') { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"policyNo":"BROKEN-1","status":"maybe"}'); return; }
    if (no === 'DOWN-1') { res.writeHead(503); res.end(); return; }
    if (no !== CORE.policyNo) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(CORE));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  base = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;
});
after(() => new Promise<void>((resolve) => server.close(() => resolve())));

const config = () => ({ baseUrl: base, apiKey: 'test-key', timeoutMs: 500 });

describe('configuration', () => {
  it('is off unless both the address and the key are set, and only over TLS outside localhost', () => {
    assert.equal(corePolicyConfig({}), null);
    assert.equal(corePolicyConfig({ CORE_POLICY_API_URL: 'https://core.example.in' }), null);
    assert.equal(corePolicyConfig({ CORE_POLICY_API_URL: 'http://core.example.in', CORE_POLICY_API_KEY: 'k' }), null);
    assert.deepEqual(corePolicyConfig({ CORE_POLICY_API_URL: 'https://core.example.in/v1/', CORE_POLICY_API_KEY: 'k' }), { baseUrl: 'https://core.example.in/v1', apiKey: 'k', timeoutMs: 4000 });
  });
});

describe('lookup', () => {
  it('uses portal records when no core system is configured', async () => {
    assert.deepEqual(await fetchCorePolicy('ABHP-5001', { config: null }), { source: 'portal' });
  });
  it('returns the live policy with the bearer key', async () => {
    const r = await fetchCorePolicy('ABHP-5001', { config: config() });
    assert.equal(r.source, 'core');
    assert.equal(seenAuth, 'Bearer test-key');
    if (r.source === 'core') assert.equal(r.policy.sumInsuredPaise, 75_000_000);
  });
  it('reports a missing policy, a server error, a timeout and a bad answer as unavailable', async () => {
    const reasons = await Promise.all(['NOPE-1', 'DOWN-1', 'SLOW-1', 'BROKEN-1'].map(async (no) => {
      const r = await fetchCorePolicy(no, { config: config() });
      return r.source === 'core_unavailable' ? r.reason : r.source;
    }));
    assert.deepEqual(reasons, ['not_found', 'server_error', 'timeout', 'invalid_response']);
  });
});

function input(): CoverageInput {
  return {
    line: 'health', claimType: 'reimbursement', asOf: '2026-12-08T10:00:00Z',
    policy: {
      policyNo: 'ABHP-5001', status: 'active', periodStart: '2026-04-01', periodEnd: '2027-03-31', firstInception: '2021-04-01', premiumMode: 'annual',
      premiumReceived: true, sumInsuredPaise: 50_000_000, cumulativeBonusPaise: 5_000_000, addOns: ['consumables'], deductiblePaise: 0, copayPercent: 0,
      wordingVersion: 'HF-2026.1', rules: {} as CoverageInput['policy']['rules'], financier: null,
    },
    member: { name: 'Kabir Sharma', relation: 'son', dob: '2016-07-02', coveredSince: '2023-04-01', preExisting: [], disclosedConditions: [] },
    claim: { incidentAt: '2026-11-20T09:00:00Z', reportedAt: '2026-11-21T09:00:00Z', cause: 'illness', claimedPaise: 4_000_000 },
    usedSumInsuredPaise: 0,
  };
}

describe('merge', () => {
  it('decides on the core values and lists what differs from the portal copy', () => {
    const { input: merged, differences } = applyCorePolicy(input(), CORE, 'M1');
    assert.equal(merged.policy.sumInsuredPaise, 75_000_000);
    assert.deepEqual(differences.map((d) => d.field), ['sum insured (paise)', 'claimant covered since']);
  });
  it('flags a claimant the core system does not cover', () => {
    const { differences } = applyCorePolicy(input(), CORE, 'M2');
    assert.ok(differences.some((d) => d.field === 'claimant on the policy' && d.core === 'not active'));
  });
  it('takes the loss day in IST from a Date as the database returns it', () => {
    const claim = { ...input().claim, incidentAt: new Date('2026-10-31T20:00:00Z') as unknown as string }; // 1 Nov in IST
    const { input: merged } = applyCorePolicy({ ...input(), claim }, { ...CORE, premiumPaidUpTo: '2026-10-31' }, 'M1');
    assert.equal(merged.policy.premiumReceived, false);
  });
  it('marks premium as not received when it is paid only up to before the loss', () => {
    const { input: merged } = applyCorePolicy(input(), { ...CORE, premiumPaidUpTo: '2026-10-31' }, 'M1');
    assert.equal(merged.policy.premiumReceived, false);
  });
});
