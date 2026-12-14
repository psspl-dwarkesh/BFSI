// A6 Partner network: empanelled hospitals, garages, surveyors, investigators and agencies, their cashless and
// empanelment state, services, map pin, risk score and current rate-card version, with the empanelment and cashless
// actions per partner. Map locations that partners send wait here for approval before customers see them, and new
// hospitals and garages are registered here.
import type { Metadata } from 'next';
import { formatDateTime } from '@/i18n';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { adminPartners, cashlessTone, empanelmentTone } from '@/server/read/admin';
import { SERVICE_LABELS, choiceFromServices, partnerServices, type LocationRequest } from '@/server/domain/network';
import { partnerTypeLabel, sentence } from '../labels';
import { Badge, Card, CardBody, CardHeader, CountBadge, DataTable, EmptyState, Meter, PageHeader, StatusChip, type DataTableColumn } from '@/ui';
import { PartnerActions } from './PartnerActions';
import { LocationReview } from './LocationReview';
import { RegisterPartner } from './RegisterPartner';

export const metadata: Metadata = { title: 'Partner network' };
export const dynamic = 'force-dynamic';

const MAPPED = new Set(['hospital', 'garage']);

export default async function AdminNetworkPage() {
  await requirePageRole('admin', 'network_admin');
  const { rows, regions } = await read(async (db) => {
    const [rows, regionRows] = await Promise.all([
      adminPartners(db),
      db.query<{ region: string }>(`select region from (select region from insure.partners union select unnest(regions) from insure.users where kind = 'staff') r
                                     where region is not null and region <> '' order by region`),
    ]);
    return { rows, regions: regionRows.map((r) => r.region) };
  });
  const waiting = rows.filter((r) => MAPPED.has(r.type) && r.details?.location_request);

  return (
    <div className="pg">
      <PageHeader title="Partner network" subtitle="Empanelled providers, their services and map pins, cashless status, risk score and rate-card version." />

      {waiting.length ? (
        <Card>
          <CardHeader title={<>Map locations waiting for you <CountBadge count={waiting.length} /></>} icon="map-pin" />
          <CardBody>
            <p className="pg-muted">Customers see the current pin until you approve the new one. Check it sits on the partner&apos;s address.</p>
            <ul className="pg-list pg-list--divided" role="list">
              {waiting.map((r) => {
                const q = r.details.location_request as LocationRequest;
                return (
                  <li key={r.id}>
                    <LocationReview
                      partnerId={r.id}
                      partner={{ number: r.partnerNo, name: r.name, city: r.city, type: r.type as 'hospital' | 'garage', address: r.address, cashless: r.cashlessStatus as 'live' | 'suspended' | 'not_applicable' }}
                      current={r.lat !== null && r.lng !== null ? { lat: r.lat, lng: r.lng } : null}
                      next={{ lat: q.lat, lng: q.lng }}
                      source={q.source}
                      link={q.link}
                      requestedBy={q.requestedByName}
                      requestedAt={formatDateTime(q.requestedAt, 'en')}
                    />
                  </li>
                );
              })}
            </ul>
          </CardBody>
        </Card>
      ) : null}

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
              { key: 'type', header: 'Type', render: (r) => <Badge tone="outline">{partnerTypeLabel(r.type)}</Badge> },
              { key: 'empanelment', header: 'Empanelment', render: (r) => <StatusChip tone={empanelmentTone(r.empanelmentStatus)} size="sm">{sentence(r.empanelmentStatus)}</StatusChip> },
              { key: 'cashless', header: 'Cashless', render: (r) => <StatusChip tone={cashlessTone(r.cashlessStatus)} size="sm">{sentence(r.cashlessStatus)}</StatusChip> },
              {
                key: 'services', header: 'Services', hideBelow: 'md',
                render: (r) => MAPPED.has(r.type) ? SERVICE_LABELS[choiceFromServices(partnerServices(r.details, r.cashlessStatus))].en : <span className="pg-muted">—</span>,
              },
              {
                key: 'pin', header: 'Map pin', hideBelow: 'md',
                render: (r) => !MAPPED.has(r.type) ? <span className="pg-muted">—</span>
                  : r.details?.location_request ? <StatusChip tone="info" size="sm">New pin waiting</StatusChip>
                  : r.lat !== null && r.lng !== null
                    ? <a href={`https://www.google.com/maps/search/?api=1&query=${r.lat},${r.lng}`} target="_blank" rel="noopener noreferrer">On the map<span className="visually-hidden"> for {r.name} (opens Google Maps in a new tab)</span></a>
                    : <StatusChip tone="warning" size="sm">No pin</StatusChip>,
              },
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

      <Card>
        <CardHeader title="Register a hospital or garage" icon="plus" />
        <CardBody>
          <RegisterPartner regions={regions} />
        </CardBody>
      </Card>
    </div>
  );
}
