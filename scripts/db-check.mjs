import { connectDatabase } from './database.mjs';

let client;
try {
  client = await connectDatabase();
  const migrations = await client.query('select filename from casefile_ops.migrations order by filename');
  const counts = await client.query(`select
    (select count(*) from casefile.workspaces)::int as workspaces,
    (select count(*) from casefile.cases)::int as cases`);
  console.log({ migrations: migrations.rows.map((row) => row.filename), ...counts.rows[0] });
} catch (error) {
  console.error('Database check failed.', error.code ?? error.name);
  process.exitCode = 1;
} finally {
  await client?.end();
}
