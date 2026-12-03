import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import sodium from 'libsodium-wrappers';
import { loadLocalEnvironment } from './database.mjs';

loadLocalEnvironment();
await sodium.ready;
const repository = 'psspl-dwarkesh/BFSI';
const credential = spawnSync('git', ['credential','fill'], {
  input: 'protocol=https\nhost=github.com\nusername=psspl-dwarkesh\n\n', encoding: 'utf8', windowsHide: true, timeout: 15000,
  env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'Never' },
});
if (credential.status !== 0) throw new Error('Sign in to GitHub through Git Credential Manager first.');
const githubToken = credential.stdout.split('\n').find((line) => line.startsWith('password='))?.slice(9);
const headers = { Authorization: `Bearer ${githubToken}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
const base = `https://api.github.com/repos/${repository}`;
const keyResponse = await fetch(`${base}/actions/secrets/public-key`, { headers });
if (!keyResponse.ok) throw new Error('GitHub repository secret access unavailable.');
const key = await keyResponse.json();

async function saveSecret(name, value) {
  if (!value) throw new Error(`Missing ${name}`);
  const encrypted = sodium.to_base64(sodium.crypto_box_seal(sodium.from_string(value), sodium.from_base64(key.key, sodium.base64_variants.ORIGINAL)), sodium.base64_variants.ORIGINAL);
  const response = await fetch(`${base}/actions/secrets/${name}`, { method: 'PUT', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ encrypted_value: encrypted, key_id: key.key_id }) });
  if (!response.ok) throw new Error(`Could not configure ${name}`);
  console.log(`Configured secret ${name}`);
}

async function saveVariable(name, value) {
  let response = await fetch(`${base}/actions/variables/${name}`, { method: 'PATCH', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ name, value }) });
  if (response.status === 404) response = await fetch(`${base}/actions/variables`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ name, value }) });
  if (!response.ok) throw new Error(`Could not configure ${name}`);
  console.log(`Configured variable ${name}`);
}

const project = JSON.parse(await readFile('.vercel/project.json','utf8'));
await saveSecret('DATABASE_URL', process.env.DATABASE_URL);
for (const [name, value] of Object.entries({ VERCEL_ORG_ID: project.orgId, VERCEL_PROJECT_ID: project.projectId, SUPABASE_URL: process.env.SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY })) {
  await saveVariable(name, value);
}

console.log('Repository settings configured. Vercel Git integration handles application deployment.');
