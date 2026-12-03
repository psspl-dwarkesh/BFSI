import { randomBytes, randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { connectDatabase } from './database.mjs';

// This seed provisions fictional demo accounts only. It never updates existing account passwords.
export async function seedDemo(client) {
  let saved = {};
  try { saved = JSON.parse(await readFile('.env.demo.local', 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const credentials = {};
  await client.query('begin');
  try {
    await client.query("select pg_advisory_xact_lock(hashtext('casefile-demo-seed'))");
    await client.query("insert into casefile.workspaces(slug,name) values ('sample','Sample workspace'),('isolation-check','Isolation check') on conflict(slug) do nothing");
    for (const role of ['intake', 'analyst', 'approver', 'auditor', 'admin', 'outsider']) {
      const email = `${role}@casefile.example.test`;
      const existing = await client.query('select id,raw_user_meta_data from auth.users where email=$1', [email]);
      const password = saved[role]?.password ?? randomBytes(24).toString('base64url');
      const id = existing.rows[0]?.id ?? randomUUID();
      if (existing.rowCount && existing.rows[0].raw_user_meta_data?.casefile_demo !== true) {
        throw new Error('A seed email belongs to an unrelated account. Seed stopped.');
      }
      if (!existing.rowCount) {
        await client.query(`insert into auth.users(
          id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,
          confirmation_token,recovery_token,email_change,email_change_token_new,
          raw_app_meta_data,raw_user_meta_data,created_at,updated_at
        ) values($1,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',$2,
          extensions.crypt($3,extensions.gen_salt('bf')),now(),'','','','',
          '{"provider":"email","providers":["email"]}','{"casefile_demo":true}',now(),now())`, [id,email,password]);
        await client.query(`insert into auth.identities(provider_id,user_id,identity_data,provider,created_at,updated_at)
          values($1::text,$1::uuid,jsonb_build_object('sub',$1::text,'email',$2::text,'email_verified',true),'email',now(),now())`, [id,email]);
      }
      const slug = role === 'outsider' ? 'isolation-check' : 'sample';
      await client.query('insert into casefile.memberships(workspace_id,user_id) select id,$1 from casefile.workspaces where slug=$2 on conflict do nothing',[id,slug]);
      await client.query('insert into casefile.membership_roles select id,$1,$3 from casefile.workspaces where slug=$2 on conflict do nothing',[id,slug,role === 'outsider' ? 'intake' : role]);
      if (!existing.rowCount || saved[role]) credentials[role] = { email, password };
    }
    // Write before commit so a filesystem failure cannot leave accounts with unknown generated passwords.
    await writeFile('.env.demo.local', JSON.stringify(credentials,null,2)+'\n', { mode: 0o600 });
    await client.query('commit');
    console.log('Synthetic workspaces and role accounts ready. Login details are in ignored .env.demo.local.');
    return credentials;
  } catch (error) {
    await client.query('rollback');
    throw error;
  }
}

if (process.argv[1]?.endsWith('db-seed.mjs')) {
  let client;
  try { client = await connectDatabase(); await seedDemo(client); }
  catch(error) { console.error('Demo seed failed.',error.code ?? error.name); process.exitCode=1; }
  finally { await client?.end(); }
}
