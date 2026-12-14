import type { Metadata } from 'next';
import { formatDate, getLocale } from '@/i18n';
import { clockOffsetMs } from '@/server/clock';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { partnerOverview } from '@/server/read/partner-overview';
import { partnerHome } from '@/server/read/portal-home';
import { Card, CardBody, CardHeader, EmptyState, PageHeader, RenewalStatusChip } from '@/ui';
import { HomeClaimQueue } from '../_shell/HomeClaimQueue';
import {
  ClaimMixCard, ClaimsTrendCard, HelpCard, OverviewKpis, PaidTrendCard, RecentActivityCard, AnnouncementsCard, guideRole,
} from './_components/blocks';
import { copyFor } from './_components/copy';

export const metadata: Metadata = { title: 'Partner dashboard' };

export default async function PartnerHome() {
  const [actor, locale] = await Promise.all([requirePortal('partner'), getLocale()]);
  const c = copyFor(locale);
  const { offsetMs, claims, renewals, overview } = await read(async (db, at) => {
    const [offsetMs, home, overview] = await Promise.all([clockOffsetMs(), partnerHome(db, actor, at), partnerOverview(db, actor, at)]);
    return { offsetMs, ...home, overview };
  });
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
