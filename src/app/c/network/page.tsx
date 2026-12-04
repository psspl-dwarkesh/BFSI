import Link from 'next/link';
import { getLocale } from '@/i18n';
import { readDb } from '@/server/db';
import { requirePortal } from '@/server/portal';
import { Card, CardBody, EmptyState, PageHeader, StatusChip } from '@/ui';

type NetworkPartner = { number: string; name: string; city: string; type: 'hospital' | 'garage'; cashless: 'live' | 'suspended' | 'not_applicable' };

export default async function NetworkPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  await requirePortal('customer');
  const [{ type }, locale] = await Promise.all([searchParams, getLocale()]);
  const filter = typeof type === 'string' && (type === 'hospital' || type === 'garage') ? type : null;
  const partners = await readDb().query<NetworkPartner>(
    `select partner_no as number, name, city, type, cashless_status as cashless
       from insure.partners
      where type in ('hospital', 'garage') and empanelment_status = 'active'
        and ($1::text is null or type = $1)
      order by city, name`, [filter],
  );
  const hi = locale === 'hi';
  const filters = [
    { key: null, label: hi ? 'सभी' : 'All' },
    { key: 'hospital', label: hi ? 'अस्पताल' : 'Hospitals' },
    { key: 'garage', label: hi ? 'गैराज' : 'Garages' },
  ];
  return (
    <div className="pg">
      <PageHeader title={hi ? 'अस्पताल या गैराज खोजें' : 'Find a hospital or garage'} />
      <nav aria-label={hi ? 'नेटवर्क फ़िल्टर' : 'Network filters'} className="pg-actions">
        {filters.map(({ key, label }) => <Link key={label} href={key ? `/c/network?type=${key}` : '/c/network'}
          className="ui-btn ui-btn--secondary ui-btn--sm" aria-current={key === filter ? 'page' : undefined}>{label}</Link>)}
      </nav>
      {partners.length ? (
        <ul className="pg-grid" role="list">
          {partners.map((partner) => (
            <li key={partner.number}>
              <Card><CardBody className="pg-stack pg-stack--tight">
                <h2 className="pg-section-title">{partner.name}</h2>
                <p className="pg-muted">{partner.city} · {partner.type === 'hospital' ? filters[1].label : filters[2].label}</p>
                {partner.cashless !== 'not_applicable' ? <StatusChip tone={partner.cashless === 'live' ? 'good' : 'warning'} size="sm">
                  {partner.cashless === 'live' ? (hi ? 'कैशलेस उपलब्ध' : 'Cashless available') : (hi ? 'कैशलेस निलंबित' : 'Cashless suspended')}
                </StatusChip> : null}
              </CardBody></Card>
            </li>
          ))}
        </ul>
      ) : <EmptyState title={hi ? 'कोई नेटवर्क पार्टनर नहीं मिला' : 'No network partners found'} icon="map-pin" />}
    </div>
  );
}
