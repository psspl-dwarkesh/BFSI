import Link from 'next/link';
import { getLocale } from '@/i18n';
import { readDb } from '@/server/db';
import { requirePortal } from '@/server/portal';
import { ButtonLink, Card, CardBody, CardHeader, EmptyState, Icon, PageHeader, StatTile, StatusChip } from '@/ui';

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
  const byCity = new Map<string, NetworkPartner[]>();
  for (const p of partners) byCity.set(p.city, [...(byCity.get(p.city) ?? []), p]);
  const hospitals = partners.filter((p) => p.type === 'hospital').length;
  const garages = partners.length - hospitals;
  const cashless = partners.filter((p) => p.cashless === 'live').length;
  return (
    <div className="pg">
      <PageHeader title={hi ? 'अस्पताल या गैराज खोजें' : 'Find a hospital or garage'} subtitle={hi ? 'हमारे नेटवर्क के सक्रिय अस्पताल और गैराज, शहर के अनुसार।' : 'Active hospitals and garages in our network, by city.'} />
      <section className="cp-kpis" aria-label={hi ? 'नेटवर्क सारांश' : 'Network summary'}>
        <StatTile icon="network" label={hi ? 'नेटवर्क पार्टनर' : 'Network partners'} value={partners.length} />
        <StatTile icon="hospital" label={hi ? 'अस्पताल' : 'Hospitals'} value={hospitals} />
        <StatTile icon="wrench" label={hi ? 'गैराज' : 'Garages'} value={garages} />
        <StatTile icon="check-circle" tone="good" label={hi ? 'कैशलेस उपलब्ध' : 'Cashless available'} value={cashless} hint={hi ? `${byCity.size} शहरों में` : `Across ${byCity.size} ${byCity.size === 1 ? 'city' : 'cities'}`} />
      </section>

      <div className="cp-cols">
        <div className="pg-stack pg-stack--loose">
          <nav aria-label={hi ? 'नेटवर्क फ़िल्टर' : 'Network filters'} className="pg-actions">
            {filters.map(({ key, label }) => <Link key={label} href={key ? `/c/network?type=${key}` : '/c/network'}
              className="ui-btn ui-btn--secondary ui-btn--sm" aria-current={key === filter ? 'page' : undefined}>{label}</Link>)}
          </nav>
          {partners.length ? [...byCity.entries()].map(([city, list]) => (
            <section key={city} className="pg-stack" aria-labelledby={`city-${city.replace(/[ ]+/g, "-")}`}>
              <h2 id={`city-${city.replace(/[ ]+/g, "-")}`} className="pg-section-title"><Icon name="map-pin" size={18} /> {city} <span className="pg-small pg-muted">({list.length})</span></h2>
              <ul className="cp-grid" role="list">
                {list.map((partner) => (
                  <li key={partner.number}>
                    <Card><CardBody className="cp-partner">
                      <div className="cp-partner__row">
                        <span className="cp-partner__icon"><Icon name={partner.type === 'hospital' ? 'hospital' : 'wrench'} size={18} /></span>
                        <span className="pg-stack pg-stack--tight" style={{ flex: 1 }}>
                          <h3 className="pg-linkcard__title">{partner.name}</h3>
                          <span className="pg-small pg-muted">{partner.type === 'hospital' ? filters[1].label : filters[2].label} · {partner.city}</span>
                        </span>
                      </div>
                      {partner.cashless !== 'not_applicable' ? <div><StatusChip tone={partner.cashless === 'live' ? 'good' : 'warning'} size="sm">
                        {partner.cashless === 'live' ? (hi ? 'कैशलेस उपलब्ध' : 'Cashless available') : (hi ? 'कैशलेस निलंबित' : 'Cashless suspended')}
                      </StatusChip></div> : null}
                    </CardBody></Card>
                  </li>
                ))}
              </ul>
            </section>
          )) : <EmptyState title={hi ? 'कोई नेटवर्क पार्टनर नहीं मिला' : 'No network partners found'} icon="map-pin" />}
        </div>

        <aside className="cp-side">
          <Card tone="muted">
            <CardHeader title={hi ? 'कैशलेस कैसे काम करता है' : 'How cashless works'} icon="info" level={3} />
            <CardBody>
              <ul className="cp-points" role="list">
                {(hi
                  ? [['hospital', 'नेटवर्क अस्पताल चुनें', 'बीमा डेस्क पर अपना ई-कार्ड दिखाएँ।'], ['clock', 'हम जल्दी जवाब देते हैं', 'पूर्व-अनुमोदन पर 1 घंटे में जवाब।'], ['rupee', 'आप कम चुकाते हैं', 'पॉलिसी की कटौतियाँ छोड़कर बिल हम सीधे चुकाते हैं।']]
                  : [['hospital', 'Pick a network hospital', 'Show your e-card at the insurance desk.'], ['clock', 'We reply fast', 'Pre-authorisation gets an answer within 1 hour.'], ['rupee', 'You pay less up front', 'We settle the bill directly, apart from policy deductions.']]
                ).map(([icon, title, body]) => (
                  <li key={title}><Icon name={icon as 'clock'} size={18} className="cp-points__icon" /><span className="cp-points__body"><span className="cp-points__title">{title}</span><span className="pg-small pg-muted">{body}</span></span></li>
                ))}
              </ul>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={hi ? 'इलाज या मरम्मत की ज़रूरत?' : 'Need treatment or repairs?'} icon="plus" level={3} />
            <CardBody className="pg-stack">
              <p className="pg-muted">{hi ? 'क्लेम पहले से शुरू करने से आगे का काम तेज़ होता है।' : 'Starting the claim early keeps everything after it quick.'}</p>
              <div className="pg-actions">
                <ButtonLink href="/c/claims/new" size="sm" icon="plus">{hi ? 'क्लेम शुरू करें' : 'Start a claim'}</ButtonLink>
                <ButtonLink href="/c/help" size="sm" variant="ghost">{hi ? 'गाइड पढ़ें' : 'Read the guides'}</ButtonLink>
              </div>
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
