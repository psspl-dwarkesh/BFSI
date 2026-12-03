import { Client } from 'pg';
import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';

export function loadLocalEnvironment() {
  try { process.loadEnvFile('.env.local'); } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

export async function connectDatabase() {
  loadLocalEnvironment();
  if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL in .env.local or the deployment secrets.');
  const ca = await readFile(new URL('../supabase/prod-ca-2021.crt', import.meta.url), 'utf8');
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: ['localhost','127.0.0.1','[::1]'].includes(new URL(process.env.DATABASE_URL).hostname) ? false : { ca, rejectUnauthorized: true },
    connectionTimeoutMillis: 15000,
    query_timeout: 60000,
  });
  await client.connect();
  return client;
}

export async function migrate(client) {
  await client.query('begin');
  try {
    await client.query("select pg_advisory_xact_lock(hashtext('casefile-migrations'))");
    await client.query('create schema if not exists casefile_ops');
    await client.query('revoke all on schema casefile_ops from public, anon, authenticated');
    await client.query(`create table if not exists casefile_ops.migrations (
      filename text primary key, checksum text not null, applied_at timestamptz not null default now()
    )`);
    const names = (await readdir(new URL('../supabase/migrations/', import.meta.url))).filter((name) => name.endsWith('.sql')).sort();
    for (const filename of names) {
      const sql = await readFile(new URL(`../supabase/migrations/${filename}`, import.meta.url), 'utf8');
      const checksum = createHash('sha256').update(sql.replace(/\r\n/g, '\n')).digest('hex');
      const rawChecksum = createHash('sha256').update(sql).digest('hex');
      const existing = await client.query('select checksum from casefile_ops.migrations where filename=$1', [filename]);
      if (existing.rowCount) {
        if (existing.rows[0].checksum === rawChecksum && rawChecksum !== checksum) {
          await client.query('update casefile_ops.migrations set checksum=$1 where filename=$2', [checksum, filename]);
        } else if (existing.rows[0].checksum !== checksum) {
          throw new Error(`Applied migration changed: ${filename}`);
        }
        continue;
      }
      await client.query(sql.replace(/^\s*begin;\s*/i, '').replace(/\s*commit;\s*$/i, ''));
      await client.query('insert into casefile_ops.migrations(filename,checksum) values($1,$2)', [filename, checksum]);
      console.log(`Applied ${filename}`);
    }
    await client.query("notify pgrst, 'reload schema'");
    await client.query('commit');
  } catch (error) {
    await client.query('rollback');
    throw error;
  }
}
