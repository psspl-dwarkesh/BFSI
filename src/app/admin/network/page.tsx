// A6 Partner network: empanelled hospitals, garages, surveyors, investigators and agencies, their cashless and
// empanelment state, risk score and current rate-card version. Read-only this pass.
import type { Metadata } from 'next';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { adminPartners, cashlessTone, empanelmentTone } from '@/server/read/admin';
import { Badge, BarChart, Card, CardBody, CardHeader, DataTable, Donut, EmptyState, Meter, PageHeader, StatTile, StatusChip, type DataTableColumn } from '@/ui';
import { RankList } from '../AdminWidgets';
import { PartnerActions } from './PartnerActions';

export const metadata: Metadata = { title: 'Partner network' };
export const dynamic = 'force-dynamic';

export default async function AdminNetworkPage() {
  await requirePageRole('admin', 'network_admin');
  const rows = await read((db) => adminPartners(db));

  const active = rows.filter((r) => r.empanelmentStatus === 'active').length;
  const cashlessLive = rows.filter((r) => r.cashlessStatus === 'live').length;
  const elevated = rows.filter((r) => r.riskScore >= 50).length;
  const count = (key: (r: (typeof rows)[number]) => string) => {
    const m = new Map<string, number>();
    for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + 1);
    return [...m.entries()].map(([label, n]) => ({ label, value: n })).sort((a, b) => b.value - a.value);
  };
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1).replace(/_/g, ' ');
  const byStatus = count((r) => r.empanelmentStatus).map((x) => ({ label: cap(x.label), value: x.value }));
  const byType = count((r) => r.type).map((x) => ({ label: cap(x.label), value: x.value }));
  const byRegion = count((r) => r.region).slice(0, 8).map((x) => ({ label: x.label, count: x.value }));
  const avgRisk = rows.length ? Math.round(rows.reduce((n, r) => n + r.riskScore, 0) / rows.length) : 0;
  const highest = [...rows].sort((a, b) => b.riskScore - a.riskScore).slice(0, 5);
  const rateCards = count((r) => (r.rateCardState ?? 'none')).map((x) => ({ label: cap(x.label === 'none' ? 'No rate card' : x.label), count: x.value }));

  return (
    <div className="pg">
      <PageHeader title="Partner network" subtitle="Empanelled providers and their cashless status, risk score and rate-card version." />

      <section aria-label="Network summary" className="pg-grid pg-grid--tiles">
        <StatTile label="Partners" value={rows.length} icon="network" />
        <StatTile label="Active empanelment" value={active} tone="good" icon="check-circle" />
        <StatTile label="Cashless live" value={cashlessLive} icon="hospital" />
        <StatTile label="Elevated risk (50+)" value={elevated} tone={elevated ? 'warning' : 'neutral'} icon="alert-circle" />
        <StatTile label="Average risk score" value={avgRisk} icon="activity" hint="Across all partners" />
      </section>

      <div className="pg-split ad-split pg-flow">
      <Card>
        <CardHeader title="Partners" icon="network" />
        <CardBody>
          <DataTable
            caption="Partner network"
            captionHidden
            rowKey={(r) => r.id}
            rows={rows}
            empty={<EmptyState title="No partners" icon="network" compact />}
            columns={[
              {
                key: 'name', header: 'Partner', rowHeader: true,
                render: (r) => (
                  <div className="pg-stack pg-stack--tight">
                    <strong>{r.name}</strong>
                    <span className="pg-small pg-muted pg-num">{r.partnerNo} · {r.city}, {r.region}</span>
                  </div>
                ),
              },
              { key: 'type', header: 'Type', render: (r) => <Badge tone="outline">{r.type}</Badge> },
              { key: 'empanelment', header: 'Empanelment', render: (r) => <StatusChip tone={empanelmentTone(r.empanelmentStatus)} size="sm">{r.empanelmentStatus}</StatusChip> },
              { key: 'cashless', header: 'Cashless', render: (r) => <StatusChip tone={cashlessTone(r.cashlessStatus)} size="sm">{r.cashlessStatus.replace(/_/g, ' ')}</StatusChip> },
              {
                key: 'risk', header: 'Risk score', width: '12rem',
                render: (r) => <Meter value={r.riskScore} label={<span className="visually-hidden">{`Risk score for ${r.name}`}</span>} />,
              },
              {
                key: 'rate', header: 'Rate card', align: 'end',
                render: (r) => r.rateCardVersion
                  ? <span className="pg-num">v{r.rateCardVersion}{r.rateCardState && r.rateCardState !== 'live' ? <span className="pg-muted"> ({r.rateCardState})</span> : ''}</span>
                  : <span className="pg-muted">—</span>,
              },
              { key: 'actions', header: 'Actions', render: (r) => <PartnerActions id={r.id} empanelment={r.empanelmentStatus} cashless={r.cashlessStatus} /> },
            ] satisfies DataTableColumn<(typeof rows)[number]>[]}
          />
        </CardBody>
      </Card>

      <aside className="ad-side" aria-label="Network summaries">
        <Card>
          <CardBody>
            <Donut
              title="Empanelment status"
              description="Every partner by empanelment state."
              segments={byStatus}
              centerLabel="Partners"
              labels={{ part: 'Status', value: 'Partners', share: 'Share' }}
            />
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            {byType.length ? (
              <BarChart title="Partners by type" data={byType} categoryLabel="Type" valueLabel="Partners" />
            ) : <EmptyState title="No partners" compact />}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Highest risk scores" subtitle="Partners to watch first." icon="alert-circle" />
          <CardBody className="ad-meters">
            {highest.length ? highest.map((r) => (
              <Meter key={r.id} value={r.riskScore} label={r.name} />
            )) : <EmptyState title="No partners" compact />}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Partners by region" icon="network" />
          <CardBody>
            {byRegion.length ? <RankList label="Partners by region" rows={byRegion} /> : <EmptyState title="No regions" compact />}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Rate cards" subtitle="Latest rate card state per partner." icon="clipboard" />
          <CardBody>
            {rateCards.length ? <RankList label="Rate cards by state" rows={rateCards} /> : <EmptyState title="No rate cards" compact />}
          </CardBody>
        </Card>
      </aside>
      </div>
    </div>
  );
}
