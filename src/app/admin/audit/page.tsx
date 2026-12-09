// A7 Audit explorer: the most recent recorded actions, newest first, with the hash-chain evidence (each event
// carries the previous event's hash and its own). Append-only and tamper-evident. Read-only this pass.
import type { Metadata } from 'next';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { adminAuditEvents } from '@/server/read/admin';
import { auditChainIntact } from '@/server/read/audit-chain';
import { adminAuditInsights } from '@/server/read/admin-overview';
import { Alert, BarChart, Card, CardBody, CardHeader, EmptyState, PageHeader, StatTile } from '@/ui';
import { DayBars, RankList } from '../AdminWidgets';
import { AuditBrowser } from './AuditBrowser';

export const metadata: Metadata = { title: 'Audit explorer' };
export const dynamic = 'force-dynamic';

const LIMIT = 100;

export default async function AdminAuditPage() {
  await requirePageRole('admin', 'compliance_auditor', 'security_admin');
  const [rows, insights] = await Promise.all([
    read((db) => adminAuditEvents(db, LIMIT)),
    read((db, at) => adminAuditInsights(db, at.toISOString())),
  ]);

  // Chain check across the page we fetched: hashes recompute, every event links to one on record, and
  // positioned events link to their immediate predecessor.
  const chainOk = auditChainIntact(rows);
  const actions = new Set(rows.map((r) => r.action)).size;
  const actors = new Set(rows.map((r) => r.actor)).size;
  const last7 = insights.perDay.slice(-7).reduce((n, d) => n + d.count, 0);
  const today = insights.perDay[insights.perDay.length - 1]?.count ?? 0;

  return (
    <div className="pg">
      <PageHeader title="Audit explorer" subtitle="Every recorded action, newest first. The log is append-only and hash-chained." />

      <section aria-label="Audit summary" className="pg-grid pg-grid--tiles">
        <StatTile label="Events on record" value={insights.total} icon="history" hint={`${rows.length} shown below`} />
        <StatTile
          label="Events this week"
          value={last7}
          icon="activity"
          hint={`${today} today`}
          trend={insights.perDay.slice(-12).map((d) => d.count)}
          trendLabel="Audit events per day, last 12 days"
        />
        <StatTile label="Distinct actions" value={actions} icon="list" hint={`in the newest ${LIMIT}`} />
        <StatTile label="Distinct actors" value={actors} icon="users" hint={`in the newest ${LIMIT}`} />
        <StatTile label="Chain integrity" value={chainOk ? 'Intact' : 'Broken'} tone={chainOk ? 'good' : 'critical'} icon="shield-check" />
      </section>

      <div className="pg-split ad-split">
        <div className="pg-stack">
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

        <aside className="ad-side" aria-label="Audit summaries">
          <Card>
            <CardHeader title="Volume by day" subtitle="Last 14 days." icon="activity" />
            <CardBody>
              <DayBars data={insights.perDay} label="Audit events" unit="events" />
            </CardBody>
          </Card>
          <Card>
            <CardBody>
              {insights.topActions.length ? (
                <BarChart
                  title="Top actions"
                  description="Most frequent actions in the last 14 days."
                  data={insights.topActions.map((a) => ({ label: a.label.replace(/_/g, ' '), value: a.count }))}
                  categoryLabel="Action"
                  valueLabel="Events"
                />
              ) : <EmptyState title="No recent actions" compact />}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Records touched" subtitle="Events by record type, last 14 days." icon="layers" />
            <CardBody>
              {insights.recordTypes.length ? <RankList label="Events by record type" rows={insights.recordTypes} /> : <EmptyState title="No recent events" compact />}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Most active actors" subtitle="Last 14 days." icon="users" />
            <CardBody>
              {insights.topActors.length ? <RankList label="Events by actor" rows={insights.topActors} /> : <EmptyState title="No recent events" compact />}
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
