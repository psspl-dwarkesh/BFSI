import { connectDatabase, migrate } from './database.mjs';

let client;
try {
  client = await connectDatabase();
  await migrate(client);
  console.log('Database migrations verified.');
} catch (error) {
  console.error('Migration failed.', error.code ?? error.message.replace(/postgres(?:ql)?:\/\/\S+/g, '[connection redacted]'));
  process.exitCode = 1;
} finally {
  await client?.end();
}
