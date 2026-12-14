// P11 Partner profile (any partner): empanelment and cashless status, category, scorecard (turnaround and dispute
// rate; the internal risk score stays with the insurer) and the masked settlement bank account. Hospitals and
// garages also set their pin on the customer network map (approved by the network team) and the services they offer.
import type { Metadata } from 'next';
import { formatDate, getLocale } from '@/i18n';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { partnerProfile } from '@/server/read/partner';
import {
  Card, CardBody, CardHeader, EmptyState, KeyValueList, PageHeader, StatusChip,
  type KeyValueItem, type StatusTone,
} from '@/ui';
import { choiceFromServices, partnerServices, type LocationRequest } from '@/server/domain/network';
import { LocationCard } from './LocationCard';

export const metadata: Metadata = { title: 'Partner profile' };
export const dynamic = 'force-dynamic';

const labelize = (v: string) => v.replace(/_/g, ' ');
const EMPANEL_TONE: Record<string, StatusTone> = { active: 'good', pipeline: 'info', suspended: 'warning', delisted: 'critical' };
const CASHLESS_TONE: Record<string, StatusTone> = { live: 'good', suspended: 'warning', not_applicable: 'neutral' };

function scorecardItems(scorecard: Record<string, unknown>): KeyValueItem[] {
  const items: KeyValueItem[] = [];
  if (typeof scorecard.tat_hours === 'number') items.push({ label: 'Average turnaround', value: `${scorecard.tat_hours} hrs` });
  if (typeof scorecard.dispute_rate === 'number') items.push({ label: 'Dispute rate', value: `${Math.round(scorecard.dispute_rate * 100)}%` });
  return items;
}

export default async function ProfilePage() {
  const [actor, locale] = await Promise.all([requirePortal('partner'), getLocale()]);
  // Headline figures and recent activity live on the partner home (/p), not here.
  const { partner, accounts } = await read((db) => partnerProfile(db, actor));

  const details: KeyValueItem[] = partner ? [
    { label: 'Name', value: partner.name },
    { label: 'Partner no.', value: partner.partnerNo },
    { label: 'Type', value: labelize(partner.type) },
    { label: 'Category', value: partner.category ?? '—' },
    { label: 'City', value: `${partner.city} · ${labelize(partner.region)}` },
    { label: 'Contact', value: partner.phoneMasked ?? '—' },
    { label: 'GSTIN', value: partner.gstin ?? '—' },
    { label: 'Agreement accepted', value: partner.agreementAcceptedAt ? formatDate(partner.agreementAcceptedAt, locale) : '—' },
  ] : [];

  const mapped = partner && (partner.type === 'hospital' || partner.type === 'garage') && actor.roles.some((r) => r === 'hospital_desk' || r === 'garage');
  const request = partner?.details?.location_request as LocationRequest | undefined;

  return (
    <div className="pg">
      <PageHeader title="Partner profile" subtitle={actor.partnerName ?? undefined}
        status={partner ? <span className="pg-cluster">
          <StatusChip tone={EMPANEL_TONE[partner.empanelmentStatus] ?? 'neutral'} size="sm">Empanelment: {labelize(partner.empanelmentStatus)}</StatusChip>
          <StatusChip tone={CASHLESS_TONE[partner.cashlessStatus] ?? 'neutral'} size="sm">Cashless: {labelize(partner.cashlessStatus)}</StatusChip>
        </span> : undefined} />

      <div className="pp-layout">
        <div className="pp-main">
        <Card>
          <CardHeader title="Partner details" icon="building" />
          <CardBody>{partner ? <KeyValueList items={details} columns={2} /> : <EmptyState title="Partner details unavailable" compact />}</CardBody>
        </Card>

        {mapped && partner ? (
          <LocationCard
            partner={{
              number: partner.partnerNo, name: partner.name, city: partner.city, type: partner.type as 'hospital' | 'garage',
              cashless: partner.cashlessStatus as 'live' | 'suspended' | 'not_applicable', address: partner.address,
              pin: partner.lat !== null && partner.lng !== null ? { lat: partner.lat, lng: partner.lng } : null,
            }}
            pending={request ? { lat: request.lat, lng: request.lng, source: request.source, requestedAt: request.requestedAt, requestedLabel: `on ${formatDate(request.requestedAt, locale)}` } : null}
            services={choiceFromServices(partnerServices(partner.details, partner.cashlessStatus))}
          />
        ) : null}

        </div>
        <aside className="pp-side">
        <Card>
          <CardHeader title="Scorecard" icon="chart" />
          <CardBody>
            {partner && scorecardItems(partner.scorecard).length
              ? <KeyValueList items={scorecardItems(partner.scorecard)} />
              : <EmptyState title="No scorecard yet" compact icon="chart" />}
          </CardBody>
        </Card>
      <Card>
        <CardHeader title="Settlement account" icon="bank" />
        <CardBody>
          {accounts.length ? (
            <ul className="pg-list pg-list--divided" role="list">
              {accounts.map((a, i) => (
                <li key={i} className="pg-cluster pg-cluster--between">
                  <span className="pg-stack pg-stack--tight">
                    <strong>{a.holderName}</strong>
                    <span className="pg-small pg-muted pg-num">{a.bankName} · A/c ••••{a.accountLast4} · {a.ifsc}</span>
                  </span>
                  <StatusChip tone={a.status === 'active' ? 'good' : 'warning'} size="sm">{a.status === 'active' ? 'Verified' : labelize(a.status)}</StatusChip>
                </li>
              ))}
            </ul>
          ) : <EmptyState title="No settlement account on file" compact icon="bank" />}
        </CardBody>
      </Card>
        </aside>
      </div>
    </div>
  );
}
