// Top-up for an already seeded demo database: adds any missing live configuration (checklists, authority matrix,
// message templates) and demo mobile numbers, without wiping data. Safe to run repeatedly.
// Run with `npm run db:seed-config`.

import { connectDatabase } from './database.mjs';
import { ensureDemoMobiles, ensureLiveConfig } from './config-catalogue.ts';

const client = await connectDatabase();
try {
  await client.query('begin');
  const { added } = await ensureLiveConfig(client);
  const mobiles = await ensureDemoMobiles(client);
  await client.query('commit');
  console.log(`Live config added: ${added.length ? added.join(', ') : 'none (all present)'}`);
  console.log(`Demo mobiles set: ${mobiles}`);
} catch (error) {
  await client.query('rollback');
  throw error;
} finally {
  await client.end();
}
