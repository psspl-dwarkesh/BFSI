import Link from 'next/link';
import { getLocale } from '@/i18n';
import { readDb } from '@/server/db';
import { requirePortal } from '@/server/portal';
import { customerPolicies } from '@/server/read/customer';
import { ButtonLink, Card, CardBody, CardHeader, Icon, PageHeader, StatTile } from '@/ui';
import { localTitle } from '@/app/c/_components/page-title';
import { NetworkFinder } from './NetworkFinder';
import type { MapPartner } from './NetworkMap';
import { partnerServices, type PartnerService } from '@/server/domain/network';

export const generateMetadata = () => localTitle('Find a hospital or garage', 'अस्पताल या गैराज खोजें');

export default async function NetworkPage({ searchParams }: { searchParams: Promise<{ type?: string; service?: string }> }) {
  const actor = await requirePortal('customer');
  const [{ type, service }, locale, policies] = await Promise.all([searchParams, getLocale(), customerPolicies(readDb(), actor)]);
  const claimLines = [...new Set(policies.map((p) => p.line))];
  const filter = typeof type === 'string' && (type === 'hospital' || type === 'garage') ? type : null;
  const serviceFilter: PartnerService | null = service === 'cashless' || service === 'reimbursement' ? service : null;
  const rows = await readDb().query<MapPartner & { details: unknown }>(
    // C9: the approved rate card in force (room rent, packages) is shown with each hospital.
    `select p.partner_no as number, p.name, p.city, p.type, p.cashless_status as cashless, p.address, p.lat::float8 as lat, p.lng::float8 as lng,
            rc.rates, p.details
       from insure.partners p
       left join lateral (select rates from insure.partner_rate_cards rc
          where rc.partner_id = p.id and rc.state = 'live' and rc.effective_from <= current_date
          order by rc.effective_from desc, rc.version desc limit 1) rc on p.type = 'hospital'
      where p.type in ('hospital', 'garage') and p.empanelment_status = 'active'
        and ($1::text is null or p.type = $1)
      order by p.city, p.name`, [filter],
  );
  // What each partner offers. One that does not offer cashless shows no cashless status, whatever its contract says.
  const partners: MapPartner[] = rows
    .map(({ details, ...p }) => {
      const services = partnerServices(details, p.cashless);
      return { ...p, services, cashless: services.includes('cashless') ? p.cashless : 'not_applicable' as const };
    })
    .filter((p) => !serviceFilter || p.services.includes(serviceFilter));
  const hi = locale === 'hi';
  const filters = [
    { key: null, label: hi ? 'सभी' : 'All' },
    { key: 'hospital', label: hi ? 'अस्पताल' : 'Hospitals' },
    { key: 'garage', label: hi ? 'गैराज' : 'Garages' },
  ];
  const serviceFilters = [
    { key: null, label: hi ? 'सभी सेवाएँ' : 'Any service' },
    { key: 'cashless', label: hi ? 'कैशलेस' : 'Cashless' },
    { key: 'reimbursement', label: hi ? 'रीइम्बर्समेंट' : 'Reimbursement' },
  ];
  const href = (t: string | null, s: string | null) => {
    const q = new URLSearchParams();
    if (t) q.set('type', t);
    if (s) q.set('service', s);
    return q.size ? `/c/network?${q}` : '/c/network';
  };
  const cities = new Set(partners.map((p) => p.city)).size;
  const hospitals = partners.filter((p) => p.type === 'hospital').length;
  const garages = partners.length - hospitals;
  const cashless = partners.filter((p) => p.cashless === 'live').length;
  return (
    <div className="pg">
      <PageHeader title={hi ? 'अस्पताल या गैराज खोजें' : 'Find a hospital or garage'} subtitle={hi ? 'नक्शे पर या सूची में हमारे नेटवर्क के सक्रिय अस्पताल और गैराज देखें।' : 'Active hospitals and garages in our network, on the map and by city.'} />
      <section className="cp-kpis" aria-label={hi ? 'नेटवर्क सारांश' : 'Network summary'}>
        <StatTile icon="network" label={hi ? 'नेटवर्क पार्टनर' : 'Network partners'} value={partners.length} />
        <StatTile icon="hospital" label={hi ? 'अस्पताल' : 'Hospitals'} value={hospitals} />
        <StatTile icon="wrench" label={hi ? 'गैराज' : 'Garages'} value={garages} />
        <StatTile icon="check-circle" tone="good" label={hi ? 'कैशलेस उपलब्ध' : 'Cashless available'} value={cashless} hint={hi ? `${cities} शहरों में` : `Across ${cities} ${cities === 1 ? 'city' : 'cities'}`} />
      </section>

      <div className="cp-cols">
        <div className="pg-stack pg-stack--loose">
          <nav aria-label={hi ? 'नेटवर्क फ़िल्टर' : 'Network filters'} className="pg-stack pg-stack--tight">
            <div className="pg-actions" role="group" aria-label={hi ? 'प्रकार' : 'Type'}>
              {filters.map(({ key, label }) => <Link key={label} href={href(key, serviceFilter)}
                className="ui-btn ui-btn--secondary ui-btn--sm cp-filter" aria-current={key === filter ? 'true' : undefined}>{label}</Link>)}
            </div>
            <div className="pg-actions" role="group" aria-label={hi ? 'सेवा' : 'Service'}>
              {serviceFilters.map(({ key, label }) => <Link key={label} href={href(filter, key)}
                className="ui-btn ui-btn--secondary ui-btn--sm cp-filter" aria-current={key === serviceFilter ? 'true' : undefined}>{label}</Link>)}
            </div>
          </nav>
          <NetworkFinder partners={partners} claimLines={claimLines} locale={hi ? 'hi' : 'en'} />
        </div>

        <aside className="cp-side">
          <Card tone="muted">
            <CardHeader title={hi ? 'कैशलेस कैसे काम करता है' : 'How cashless works'} icon="info" level={3} />
            <CardBody>
              <ul className="cp-points" role="list">
                {(hi
                  ? [['hospital', 'नेटवर्क अस्पताल या गैराज चुनें', 'अस्पताल की बीमा डेस्क पर अपना ई-कार्ड दिखाएँ, या गैराज को अपना पॉलिसी नंबर बताएँ।'],
                    ['clock', 'हम जल्दी जवाब देते हैं', 'अस्पताल के पूर्व-अनुमोदन पर 1 घंटे में जवाब। गैराज की मरम्मत सर्वे के बाद मंज़ूर होती है।'],
                    ['rupee', 'आप कम चुकाते हैं', 'पॉलिसी की कटौतियाँ छोड़कर बिल हम सीधे अस्पताल या गैराज को चुकाते हैं।'],
                    ['alert-circle', 'कैशलेस स्थिति देखें', 'जहाँ कैशलेस निलंबित है, वहाँ इलाज या मरम्मत हो सकती है, पर भुगतान आप करेंगे और बाद में क्लेम करेंगे।']]
                  : [['hospital', 'Pick a network hospital or garage', 'Show your e-card at the hospital insurance desk, or give the garage your policy number.'],
                    ['clock', 'We reply fast', 'Hospital pre-authorisation gets an answer within 1 hour. Garage repairs are approved after the survey.'],
                    ['rupee', 'You pay less up front', 'We settle the bill directly with the hospital or garage, apart from policy deductions.'],
                    ['alert-circle', 'Check the cashless status', 'Where cashless is suspended you can still get treatment or repairs, but you pay first and claim it back.']]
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
