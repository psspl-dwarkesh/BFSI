import { readFile, writeFile } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { stdin, stdout } from 'node:process';
import { connectDatabase, migrate } from './database.mjs';

let password = process.env.DATABASE_PASSWORD;
if (!password) {
  stdout.write('Database password (hidden): ');
  const muted = new Writable({ write(_chunk, _encoding, callback) { callback(); } });
  const input = createInterface({ input: stdin, output: muted, terminal: true });
  password = await input.question('');
  input.close();
  stdout.write('\n');
}
if (!password) throw new Error('A database password is required.');
const reference = process.env.SUPABASE_PROJECT_REF ?? 'vuamnjuiuhzinhtamhox';
const host = process.env.SUPABASE_DB_HOST ?? 'aws-0-ap-northeast-1.pooler.supabase.com';
if (!/^[a-z0-9]+$/.test(reference) || !/^[a-z0-9.-]+$/.test(host)) throw new Error('Invalid project reference or host.');
let local = '';
try { local = await readFile('.env.local', 'utf8'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
const values = {
  DATABASE_URL: `postgresql://postgres.${reference}:${encodeURIComponent(password)}@${host}:6543/postgres`,
  SUPABASE_URL: `https://${reference}.supabase.co`,
};
for (const [name, value] of Object.entries(values)) {
  const expression = new RegExp(`^${name}=.*$`, 'm');
  local = expression.test(local) ? local.replace(expression, () => `${name}=${value}`) : `${local.trimEnd()}\n${name}=${value}\n`;
}
if (!/^SUPABASE_PUBLISHABLE_KEY=/m.test(local)) {
  local += `SUPABASE_PUBLISHABLE_KEY=${process.env.SUPABASE_PUBLISHABLE_KEY ?? (reference === 'vuamnjuiuhzinhtamhox' ? 'sb_publishable_RwFl116bgC_QTCT6sLUISw_Ubc8KiVw' : '')}\n`;
}
await writeFile('.env.local', local.trimStart(), { mode: 0o600 });
process.env.DATABASE_URL = values.DATABASE_URL;
const client = await connectDatabase();
try { await migrate(client); } finally { await client.end(); }
console.log('Local connection saved and database initialized.');
