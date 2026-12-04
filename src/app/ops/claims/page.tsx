// O2 · Claims list — every claim in the signed-in staff member's line and region, open work first.
// Search, status filter and CSV export are handled client-side in ClaimsBrowser. The side column summarises the
// same scope: where open claims sit, how the promise clocks stand and what moved last.
import type { Metadata } from 'next';
import Link from 'next/link';
import { CLAIM_STATUS_LABELS } from '@/server/core/types';
import { clockOffsetMs } from '@/server/clock';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { opsClaimsList } from '@/server/read/ops';
import { opsClaimMix, opsRecentActivity } from '@/server/read/ops-overview';
import { Amount, BarChart, Badge, Card, CardBody, CardHeader, Donut, EmptyState, PageHeader, StatTile, Timeline } from '@/ui';
import { CLAIM_TYPE_LABELS } from '../labels';
import { LINE_LABELS, isOpenStatus } from '../parts';
import { ClaimsBrowser } from './ClaimsBrowser';

export const metadata: Metadata = { title: 'Claims' };
export const dynamic = 'force-dynamic';

export default async function OpsClaimsPage() {
  const actor = await requirePortal('ops');
  const { rows, offsetMs, mix, activity } = await read(async (db, at) => {
    const [rows, offsetMs, mix, activity] = await Promise.all([
      opsClaimsList(db, actor, at),
      clockOffsetMs(),
      opsClaimMix(db, actor, at),
      opsRecentActivity(db, actor, at),
    ]);
    return { rows, offsetMs, mix, activity };
  });
  const open = rows.filter((r) => !['paid', 'closed', 'rejected', 'withdrawn', 'closed_awaiting_documents'].includes(r.status));
  const statusData = mix.byStatus.filter((s) => isOpenStatus(s.status)).map((s) => ({ label: CLAIM_STATUS_LABELS[s.status], value: s.count }));
  const typeData = mix.byType.map((t) => ({ label: CLAIM_TYPE_LABELS[t.type] ?? t.type, value: t.count }));
  const lineSegments = mix.byLine.map((l) => ({ label: LINE_LABELS[l.line] ?? l.line, value: l.count }));

  return (
    <div className="pg">
      <PageHeader
        title="Claims"
        subtitle="Every claim in your line and region. Open work is listed first, then closed claims."
        meta={[<span key="n"><Badge tone="outline">{open.length} open</Badge></span>, <span key="t">{rows.length} in scope</span>]}
      />

      <div className="ops-kpis">
        <StatTile label="Open claims" value={mix.open} icon="file-text" trend={mix.intakeWeekly} trendLabel="Claims registered per week, last 8 weeks" />
        <StatTile label="On track" value={mix.onTrack} tone="good" icon="check-circle" />
        <StatTile label="At risk, under 12h" value={mix.atRisk} tone={mix.atRisk ? 'warning' : 'neutral'} icon="clock" />
        <StatTile label="Breached" value={mix.breached} tone={mix.breached ? 'critical' : 'good'} icon="alert" />
        <StatTile label="Claimed, open claims" value={<Amount paise={mix.openClaimedPaise} />} icon="bank" />
        <StatTile label="Closed or paid" value={mix.closedRecently} icon="check-circle" />
      </div>

      <div className="ops-split">
        <Card><CardBody>
          <ClaimsBrowser rows={rows} offsetMs={offsetMs} />
        </CardBody></Card>

        <div className="ops-side">
          <Card><CardBody>
            {statusData.length
              ? <BarChart title="Open claims by status" data={statusData} categoryLabel="Status" valueLabel="Claims" />
              : <EmptyState title="No open claims" compact icon="file-text" />}
          </CardBody></Card>
          <Card><CardBody>
            {lineSegments.length
              ? <Donut title="Open claims by line" segments={lineSegments} centerLabel="Open claims" />
              : <EmptyState title="No open claims" compact icon="chart" />}
          </CardBody></Card>
          <Card><CardBody>
            {typeData.length
              ? <BarChart title="Open claims by type" data={typeData} categoryLabel="Type" valueLabel="Claims" />
              : <EmptyState title="No open claims" compact icon="chart" />}
          </CardBody></Card>
          <Card>
            <CardHeader title="Recent activity" icon="activity" />
            <CardBody>
              {activity.length ? (
                <Timeline
                  label="Recent claim activity"
                  items={activity.slice(0, 5).map((a) => ({
                    id: a.id, at: a.at, state: 'done' as const, actorLabel: `by ${a.actor}`,
                    title: <><Link href={`/ops/claims/${a.claimNo}`} className="pg-num">{a.claimNo}</Link> moved to {CLAIM_STATUS_LABELS[a.to]?.toLowerCase() ?? a.to}</>,
                  }))}
                />
              ) : <EmptyState title="No recent activity" compact icon="activity" />}
            </CardBody>
          </Card>
        </div>
      </div>
      <p className="pg-sample">Open a claim to see the full case on one screen.</p>
    </div>
  );
}
