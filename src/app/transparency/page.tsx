import type { Metadata } from 'next';
import { getLocale } from '@/i18n';
import { readDb } from '@/server/db';
import { now } from '@/server/clock';
import { publicSettlementFigures } from '@/server/read/claims-analytics';
import { formatDaysShort, percentText, rate } from '@/server/read/analytics-math';
import { LanguageSwitch, StatTile, Card, CardBody, CardHeader, DataTable, Meter, type DataTableColumn } from '@/ui';
import { EntryBrand } from '../_shell/EntryBrand';
import '../_shell/entry.css';
import '../_shell/page.css';

export const metadata: Metadata = { title: 'Service record' };
export const dynamic = 'force-dynamic';

type ByStatus = { label: string; n: number };

export default async function TransparencyPage() {
  const locale = await getLocale();
  const hi = locale === 'hi';
  const db = readDb();
  const at = await now();

  const [totals, byStatus, network, grievances, settlement] = await Promise.all([
    db.one<{ claims: number; settled: number; cashless: number }>(
      `select
         (select count(*) from insure.claims where status <> 'draft')::int as claims,
         (select count(*) from insure.claims where status in ('approved','partly_approved','paid'))::int as settled,
         (select count(*) from insure.preauth_requests where status = 'approved')::int as cashless`),
    db.query<ByStatus>(
      `select case line when 'health' then $1 else $2 end as label, count(*)::int as n
         from insure.claims where status <> 'draft' group by line order by n desc`, [hi ? 'स्वास्थ्य' : 'Health', hi ? 'मोटर' : 'Motor']),
    db.one<{ hospitals: number; garages: number }>(
      `select
         (select count(*) from insure.partners where type = 'hospital' and empanelment_status = 'active')::int as hospitals,
         (select count(*) from insure.partners where type = 'garage' and empanelment_status = 'active')::int as garages`),
    db.one<{ total: number; resolved: number }>(
      `select count(*)::int as total, count(*) filter (where status in ('resolved','closed'))::int as resolved from insure.grievances`),
    publicSettlementFigures(db, at),
  ]);
  const settlementRatio = rate(settlement.settledClaims, settlement.decidedClaims);

  const resolvedPct = grievances.total ? Math.round((grievances.resolved / grievances.total) * 100) : 0;

  return (
    <div className="landing">
      <a className="ui-skip-link" href="#main-content">{hi ? 'सामग्री पर जाएँ' : 'Skip to content'}</a>
      <header className="entry-bar">
        <div className="entry-wrap entry-bar__inner">
          <EntryBrand />
          <LanguageSwitch current={locale} />
        </div>
      </header>
      <main id="main-content" className="entry-wrap" style={{ maxWidth: '60rem', margin: '0 auto', padding: '2rem 1rem 4rem' }}>
        <div className="pg">
          <header className="pg-stack pg-stack--tight">
            <h1 className="pg-section-title" style={{ fontSize: 'var(--text-2xl)' }}>{hi ? 'सेवा रिकॉर्ड' : 'Service record'}</h1>
            <p className="pg-muted">{hi ? 'हमारी सेवा के सार्वजनिक आँकड़े।' : 'Public figures on how we serve.'}</p>
          </header>

          <div className="pg-grid pg-grid--wide">
            <StatTile label={hi ? 'कुल क्लेम' : 'Claims handled'} value={totals.claims} icon="file-text" />
            <StatTile label={hi ? 'स्वीकृत/निपटाए' : 'Approved or settled'} value={totals.settled} icon="check-circle" tone="good" />
            <StatTile label={hi ? 'कैशलेस पूर्व-अनुमोदन' : 'Cashless approvals'} value={totals.cashless} icon="heart-pulse" />
            <StatTile label={hi ? 'क्लेम भुगतान में लगा समय (माध्यिका)' : 'Median time to settle a claim'} value={formatDaysShort(settlement.medianSettlementH, hi)} icon="clock"
              hint={settlement.paidCount
                ? (hi ? `पंजीकरण से भुगतान तक, पिछले 12 महीनों में ${settlement.paidCount} क्लेम` : `Registration to payment, ${settlement.paidCount} ${settlement.paidCount === 1 ? 'claim' : 'claims'} paid in the last 12 months`)
                : (hi ? 'पिछले 12 महीनों में किसी क्लेम का भुगतान नहीं हुआ' : 'No claims paid in the last 12 months')} />
            <StatTile label={hi ? 'क्लेम निपटान अनुपात' : 'Claim settlement ratio'} value={percentText(settlementRatio)} icon="percent" tone={settlementRatio !== null && settlementRatio >= 0.9 ? 'good' : undefined}
              hint={settlement.decidedClaims
                ? (hi ? `पिछले 12 महीनों में तय हुए ${settlement.decidedClaims} में से ${settlement.settledClaims} क्लेम पूरे या आंशिक रूप से स्वीकृत` : `${settlement.settledClaims} of ${settlement.decidedClaims} claims decided in the last 12 months were approved in full or in part`)
                : (hi ? 'पिछले 12 महीनों में कोई क्लेम तय नहीं हुआ' : 'No claims decided in the last 12 months')} />
            <StatTile label={hi ? 'नेटवर्क पार्टनर' : 'Network partners'} value={network.hospitals + network.garages} hint={`${network.hospitals} ${hi ? 'अस्पताल' : 'hospitals'} · ${network.garages} ${hi ? 'गैराज' : 'garages'}`} icon="map-pin" />
          </div>

          <Card>
            <CardHeader title={hi ? 'लाइन के अनुसार क्लेम' : 'Claims by line'} icon="chart" level={2} />
            <CardBody>
              <DataTable caption={hi ? 'लाइन के अनुसार क्लेम' : 'Claims by line'} rowKey={(r) => r.label} rows={byStatus}
                columns={[
                  { key: 'label', header: hi ? 'लाइन' : 'Line', rowHeader: true, render: (r) => r.label },
                  { key: 'n', header: hi ? 'क्लेम' : 'Claims', align: 'end', render: (r) => r.n },
                ] satisfies DataTableColumn<ByStatus>[]} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={hi ? 'शिकायत समाधान' : 'Complaint resolution'} icon="gavel" level={2} />
            <CardBody className="pg-stack">
              <Meter value={resolvedPct} label={hi ? 'हल की गई शिकायतें' : 'Complaints resolved'} tone={resolvedPct >= 80 ? 'good' : 'warning'} />
              <p className="pg-muted">{hi ? `कुल ${grievances.total} में से ${grievances.resolved} शिकायतें हल/बंद।` : `${grievances.resolved} of ${grievances.total} complaints resolved or closed.`}</p>
            </CardBody>
          </Card>
        </div>
      </main>
    </div>
  );
}
