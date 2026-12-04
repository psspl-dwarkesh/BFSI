// A7 Audit explorer: the most recent recorded actions, newest first, with the hash-chain evidence (each event
// carries the previous event's hash and its own). Append-only and tamper-evident. Read-only this pass.
import type { Metadata } from 'next';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { adminAuditEvents } from '@/server/read/admin';
import { Alert, Card, CardBody, CardHeader, PageHeader, StatTile } from '@/ui';
import { AuditBrowser } from './AuditBrowser';

export const metadata: Metadata = { title: 'Audit explorer' };
export const dynamic = 'force-dynamic';

const LIMIT = 100;

export default async function AdminAuditPage() {
  await requirePageRole('admin', 'compliance_auditor', 'security_admin');
  const rows = await read((db) => adminAuditEvents(db, LIMIT));

  // Local chain check across the page we fetched: every row's prev_hash must equal the next-older row's hash.
  let chainOk = true;
  for (let i = 0; i < rows.length - 1; i++) {
    if (rows[i].prevHash !== rows[i + 1].hash) { chainOk = false; break; }
  }
  const actions = new Set(rows.map((r) => r.action)).size;
  const actors = new Set(rows.map((r) => r.actor)).size;

  return (
    <div className="pg">
      <PageHeader title="Audit explorer" subtitle="Every recorded action, newest first. The log is append-only and hash-chained." />

      <section aria-label="Audit summary" className="pg-grid pg-grid--wide">
        <StatTile label="Events shown" value={rows.length} hint={`newest ${LIMIT}`} icon="history" />
        <StatTile label="Distinct actions" value={actions} icon="list" />
        <StatTile label="Distinct actors" value={actors} icon="users" />
        <StatTile label="Chain integrity" value={chainOk ? 'Intact' : 'Broken'} tone={chainOk ? 'good' : 'critical'} icon="shield-check" />
      </section>

      <Alert tone={chainOk ? 'success' : 'critical'} icon="shield-check" title={chainOk ? 'Hash chain verified across the shown events' : 'Hash-chain mismatch detected'}>
        Each event stores the previous event&rsquo;s hash (<code>prev</code>) and its own (<code>hash</code>); altering any
        past event would break the chain from that point on.
      </Alert>

      <Card>
        <CardHeader title="Recent events" icon="history" subtitle={`The newest ${LIMIT} events across all record types. Filter by record, actor or action, or export the shown events.`} />
        <CardBody>
          <AuditBrowser rows={rows} />
        </CardBody>
      </Card>
    </div>
  );
}
