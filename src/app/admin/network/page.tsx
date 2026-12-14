// A6 Partner network: empanelled hospitals, garages, surveyors, investigators and agencies, their cashless and
// empanelment state, risk score and current rate-card version, with the empanelment and cashless actions per partner.
import type { Metadata } from 'next';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { adminPartners, cashlessTone, empanelmentTone } from '@/server/read/admin';
import { Badge, Card, CardBody, CardHeader, DataTable, EmptyState, Meter, PageHeader, StatusChip, type DataTableColumn } from '@/ui';
import { PartnerActions } from './PartnerActions';

export const metadata: Metadata = { title: 'Partner network' };
export const dynamic = 'force-dynamic';

export default async function AdminNetworkPage() {
  await requirePageRole('admin', 'network_admin');
  const rows = await read((db) => adminPartners(db));

  return (
    <div className="pg">
      <PageHeader title="Partner network" subtitle="Empanelled providers and their cashless status, risk score and rate-card version." />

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
    </div>
  );
}
