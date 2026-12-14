import type { Metadata } from 'next';
import { getLocale } from '@/i18n';
import { clockOffsetMs } from '@/server/clock';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { partnerAwaiting, partnerOverview } from '@/server/read/partner-overview';
import { partnerHome } from '@/server/read/portal-home';
import { PageHeader } from '@/ui';
import { HomeClaimQueue } from '../_shell/HomeClaimQueue';
import {
  ClaimMixCard, ClaimsTrendCard, HelpCard, OverviewKpis, RecentActivityCard, AnnouncementsCard,
} from './_components/blocks';
import { copyFor } from './_components/copy';

export const metadata: Metadata = { title: 'Partner dashboard' };

export default async function PartnerHome() {
  const [actor, locale] = await Promise.all([requirePortal('partner'), getLocale()]);
  const c = copyFor(locale);
  const { offsetMs, claims, overview, awaiting } = await read(async (db, at) => {
    const [offsetMs, home, overview, awaiting] = await Promise.all([
      clockOffsetMs(), partnerHome(db, actor, at), partnerOverview(db, actor, at), partnerAwaiting(db, actor, at),
    ]);
    return { offsetMs, ...home, overview, awaiting };
  });
  // Surveyors and investigators work assignments, not a claims book: the claim mix and monthly trend are left out.
  const claimCharts = awaiting.desk !== 'surveyor' && awaiting.desk !== 'investigator';

  return (
    <div className="pg">
      <PageHeader title="Partner dashboard" subtitle={actor.partnerName ?? actor.name} />

      <div className="pp-kpis"><OverviewKpis overview={overview} awaiting={awaiting} locale={locale} /></div>

      <div className="pp-layout">
        <div className="pp-main">
          <HomeClaimQueue claims={claims} offsetMs={offsetMs} audience="partner" />
          <RecentActivityCard overview={overview} locale={locale} />
        </div>
        <aside className="pp-side" aria-label={c.helpTitle}>
          {claimCharts ? <ClaimMixCard overview={overview} locale={locale} /> : null}
          <AnnouncementsCard overview={overview} locale={locale} />
        </aside>
      </div>

      {/* The payments-received trend lives on /p/payments only. */}
      <div className="pp-insights">
        {claimCharts ? <ClaimsTrendCard overview={overview} locale={locale} /> : null}
        <HelpCard role={awaiting.desk} locale={locale} />
      </div>
    </div>
  );
}
