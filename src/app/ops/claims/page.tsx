// O2 · Claims list — every claim in the signed-in staff member's line and region, open work first.
// Search, status filter and CSV export are handled client-side in ClaimsBrowser. The side column shows open claims by
// type. Open claims by status and by line are on the manager dashboards, recent activity is on My queue (/ops), so
// none of them repeats here.
import type { Metadata } from 'next';
import { clockOffsetMs } from '@/server/clock';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { opsClaimsList } from '@/server/read/ops';
import { opsClaimMix } from '@/server/read/ops-overview';
import { BarChart, Card, CardBody, EmptyState, PageHeader, StatTile } from '@/ui';
import { CLAIM_TYPE_LABELS } from '../labels';
import { ClaimsBrowser } from './ClaimsBrowser';

export const metadata: Metadata = { title: 'Claims' };
export const dynamic = 'force-dynamic';

export default async function OpsClaimsPage({ searchParams }: { searchParams: Promise<{ policy?: string | string[] }> }) {
  const actor = await requirePortal('ops');
  // A link from another desk (service requests) can open the list already searched for one policy number.
  const policyParam = (await searchParams).policy;
  const initialQuery = typeof policyParam === 'string' ? policyParam.trim().slice(0, 40) : '';
  const { rows, offsetMs, mix } = await read(async (db, at) => {
    const [rows, offsetMs, mix] = await Promise.all([
      opsClaimsList(db, actor, at),
      clockOffsetMs(),
      opsClaimMix(db, actor, at),
    ]);
    return { rows, offsetMs, mix };
  });
  const typeData = mix.byType.map((t) => ({ label: CLAIM_TYPE_LABELS[t.type] ?? t.type, value: t.count }));

  return (
    <div className="pg">
      <PageHeader
        title="Claims"
        subtitle="Every claim in your line and region. Open work is listed first, then closed claims."
        meta={[<span key="t">{rows.length} in scope</span>]}
      />

      <div className="ops-kpis">
        <StatTile label="Open claims" value={mix.open} icon="file-text" trend={mix.intakeWeekly} trendLabel="Claims registered per week, last 8 weeks" />
        <StatTile label="On track" value={mix.onTrack} tone="good" icon="check-circle" />
        <StatTile label="At risk, under 12h" value={mix.atRisk} tone={mix.atRisk ? 'warning' : 'neutral'} icon="clock" />
        <StatTile label="Breached" value={mix.breached} tone={mix.breached ? 'critical' : 'good'} icon="alert" />
        <StatTile label="Closed or paid" value={mix.closedRecently} icon="check-circle" />
      </div>

      <div className="ops-split">
        <Card><CardBody>
          <ClaimsBrowser key={initialQuery} rows={rows} offsetMs={offsetMs} initialQuery={initialQuery} />
        </CardBody></Card>

        <div className="ops-side">
          <Card><CardBody>
            {typeData.length
              ? <BarChart title="Open claims by type" data={typeData} categoryLabel="Type" valueLabel="Claims" />
              : <EmptyState title="No open claims" compact icon="chart" />}
          </CardBody></Card>
        </div>
      </div>
      <p className="pg-sample">Open a claim to see the full case on one screen.</p>
    </div>
  );
}
