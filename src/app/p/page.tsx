import type { Metadata } from 'next';
import { formatDate, getLocale } from '@/i18n';
import { clockOffsetMs } from '@/server/clock';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { partnerOverview } from '@/server/read/partner-overview';
import { partnerHome } from '@/server/read/portal-home';
import { ButtonLink, Card, CardBody, CardHeader, EmptyState, PageHeader, RenewalStatusChip, type IconName } from '@/ui';
import { HomeClaimQueue } from '../_shell/HomeClaimQueue';
import {
  ClaimMixCard, ClaimsTrendCard, HelpCard, OverviewKpis, PaidTrendCard, RecentActivityCard, AnnouncementsCard, guideRole,
} from './_components/blocks';
import { copyFor } from './_components/copy';

export const metadata: Metadata = { title: 'Partner dashboard' };

const QUICK: Array<{ href: string; icon: IconName; en: string; hi: string; roles: string[] }> = [
  { href: '/p/preauth', icon: 'heart-pulse', en: 'Pre-authorisation', hi: 'पूर्व-स्वीकृति', roles: ['hospital_desk', 'tpa'] },
  { href: '/p/discharge', icon: 'receipt', en: 'Discharge & billing', hi: 'डिस्चार्ज और बिलिंग', roles: ['hospital_desk', 'tpa'] },
  { href: '/p/estimates', icon: 'wrench', en: 'Estimate desk', hi: 'अनुमान डेस्क', roles: ['garage'] },
  { href: '/p/repairs', icon: 'car', en: 'Repairs & delivery', hi: 'मरम्मत और डिलीवरी', roles: ['garage'] },
  { href: '/p/surveys', icon: 'clipboard', en: 'Survey assignments', hi: 'सर्वे असाइनमेंट', roles: ['surveyor'] },
  { href: '/p/cases', icon: 'search', en: 'Investigation casefiles', hi: 'जाँच केसफ़ाइल', roles: ['investigator'] },
  { href: '/p/book', icon: 'users', en: 'Customer book', hi: 'ग्राहक बही', roles: ['agent'] },
  { href: '/p/worklist', icon: 'list', en: 'Renewal worklist', hi: 'नवीनीकरण सूची', roles: ['agent'] },
  { href: '/p/assist', icon: 'user-check', en: 'Assist a customer', hi: 'ग्राहक की सहायता', roles: ['agent'] },
  { href: '/p/payments', icon: 'rupee', en: 'Payment advice', hi: 'भुगतान सलाह', roles: [] },
  { href: '/p/profile', icon: 'briefcase', en: 'Partner profile', hi: 'पार्टनर प्रोफ़ाइल', roles: [] },
];

export default async function PartnerHome() {
  const [actor, locale] = await Promise.all([requirePortal('partner'), getLocale()]);
  const c = copyFor(locale);
  const { offsetMs, claims, renewals, overview } = await read(async (db, at) => {
    const [offsetMs, home, overview] = await Promise.all([clockOffsetMs(), partnerHome(db, actor, at), partnerOverview(db, actor, at)]);
    return { offsetMs, ...home, overview };
  });
  const links = QUICK.filter((q) => !q.roles.length || q.roles.some((r) => actor.roles.includes(r as never)));
  const staff = actor.roles.includes('investigator');

  return (
    <div className="pg">
      <PageHeader title="Partner dashboard" subtitle={actor.partnerName ?? actor.name} />

      <div className="pp-kpis"><OverviewKpis overview={overview} locale={locale} /></div>

      <div className="pp-layout">
        <div className="pp-main">
          <HomeClaimQueue claims={claims} offsetMs={offsetMs} audience="partner" />
          <RecentActivityCard overview={overview} locale={locale} audience={staff ? 'staff' : 'customer'} />
          {renewals ? (
            <Card aria-labelledby="partner-renewals-title">
              <CardHeader id="partner-renewals-title" title={locale === 'hi' ? 'आपकी बही में आने वाले नवीनीकरण' : 'Upcoming renewals in your book'} icon="refresh" />
              <CardBody>
                {renewals.length ? (
                  <ul className="pg-list pg-list--divided" role="list">
                    {renewals.map((renewal) => (
                      <li className="pg-cluster pg-cluster--between" key={renewal.number}>
                        <span><strong className="pg-num">{renewal.number}</strong> · {locale === 'hi' ? 'देय' : 'Due'} {formatDate(renewal.dueDate, locale)}</span>
                        <RenewalStatusChip status={renewal.status} size="sm" locale={locale} />
                      </li>
                    ))}
                  </ul>
                ) : <EmptyState title={locale === 'hi' ? 'कोई आगामी नवीनीकरण नहीं' : 'No upcoming renewals'} compact />}
              </CardBody>
            </Card>
          ) : null}
        </div>
        <aside className="pp-side" aria-label={c.helpTitle}>
          <ClaimMixCard overview={overview} locale={locale} />
          <Card>
            <CardHeader title={c.quickTitle} subtitle={c.quickSub} icon="zap" level={3} />
            <CardBody>
              <div className="pg-actions">
                {links.map((q) => <ButtonLink key={q.href} href={q.href} variant="secondary" size="sm" icon={q.icon}>{locale === 'hi' ? q.hi : q.en}</ButtonLink>)}
              </div>
            </CardBody>
          </Card>
          <AnnouncementsCard overview={overview} locale={locale} />
        </aside>
      </div>

      <div className="pp-insights">
        <ClaimsTrendCard overview={overview} locale={locale} />
        <PaidTrendCard overview={overview} locale={locale} />
        <HelpCard role={guideRole(actor.roles)} locale={locale} />
      </div>
    </div>
  );
}
