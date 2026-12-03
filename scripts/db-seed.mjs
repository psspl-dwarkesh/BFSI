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

export async function seedCases(client) {
  const users = await client.query("select id,email from auth.users where email like '%@casefile.example.test' and raw_user_meta_data->>'casefile_demo'='true'");
  const actors = Object.fromEntries(users.rows.map((user) => [user.email.split('@')[0], user.id]));
  if (!actors.intake || !actors.analyst || !actors.approver) throw new Error('Seed role accounts before cases.');
  const examples = [
    { key: 'draft', name: 'Marigold Packaging', amount: '85000000', target: 'draft' },
    { key: 'review', name: 'Tamarind Office Supply', amount: '180000000', target: 'review_ready' },
    { key: 'decision', name: 'Northshore Textiles', amount: '320000000', target: 'decision_ready' },
    { key: 'approved', name: 'Cobalt Logistics', amount: '120000000', target: 'approved' },
  ];
  await client.query('begin');
  try {
    await client.query("select pg_advisory_xact_lock(hashtext('casefile-demo-cases'))");
    for (const example of examples) {
      let reference = null;
      let version = null;
      let step = 0;
      async function command(role, type, fields = {}) {
        await client.query("select set_config('request.jwt.claim.sub',$1,true)",[actors[role]]);
        const response = await client.query('select public.casefile_write_case($1,$2,$3,$4,$5,$6::jsonb) as result',[
          'sample',type,reference,version,`seed-portal-v1-${example.key}-${++step}`,JSON.stringify(fields),
        ]);
        reference = response.rows[0].result.caseRef;
        version = response.rows[0].result.version;
      }
      await command('intake','createCase',{applicantName:example.name,amountMinor:example.amount,purpose:'Seasonal working capital for a fictional business. Demonstration only.'});
      if (example.target === 'draft') continue;
      for (const slot of ['registration','inventory']) await command('intake','addEvidence',{
        slot,title:slot==='registration'?'Sample business registration':'November inventory statement',
        content:`SAMPLE DOCUMENT — ${example.name}. Fictional ${slot} record for the Casefile demonstration. No actual identity or financial information.`,
      });
      await command('intake','submitIntake');
      if (example.target === 'review_ready') continue;
      await command('analyst','claimCase');
      const evidence = await client.query('select id from casefile.evidence_versions where case_ref=$1 and workspace_id=(select id from casefile.workspaces where slug=$2) order by slot',[''+reference,'sample']);
      for (const document of evidence.rows) await command('analyst','verifyEvidence',{evidenceId:document.id});
      await command('analyst','saveAssessmentDraft',{outcome:'approve',reason:'evidence_reviewed',rationale:'Both current sample documents have been reviewed. The fictional request is recommended for simulated approval.'});
      await command('analyst','submitAssessment');
      if (example.target === 'decision_ready') continue;
      await command('approver','claimDecision');
      await command('approver','recordDecision',{outcome:'approved',reason:'evidence_reviewed',rationale:'Independent review confirms the fictional assessment. This demonstration approval has no financial effect.'});
    }
    await client.query('commit');
    console.log('Portal sample cases are ready across draft, review, decision and completed stages.');
  } catch (error) {
    await client.query('rollback');
    throw error;
  }
}

if (process.argv[1]?.endsWith('db-seed.mjs')) {
  let client;
  try { client = await connectDatabase(); await seedDemo(client); await seedCases(client); }
  catch(error) { console.error('Demo seed failed.',error.code ?? error.name); process.exitCode=1; }
  finally { await client?.end(); }
}
