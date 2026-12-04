// Shared dashboard blocks for the partner pages: KPI tiles, charts, activity and guidance cards built from
// the read models in src/server/read/partner-overview.ts. Server components; copy comes from ./copy.
import type { ReactNode } from 'react';
import { formatDate, formatInteger, getDictionary, intlLocale, type Locale } from '@/i18n/shared';
import type { ClaimStatus } from '@/server/core/types';
import type {
  AgentStats, GarageStats, HospitalStats, InvestigatorStats, MonthPoint, PartnerOverview, SurveyorStats,
} from '@/server/read/partner-overview';
import {
  Amount, BarChart, ButtonLink, Card, CardBody, CardHeader, Donut, EmptyState, KeyValueList, Meter, StatTile, Timeline,
  formatChartValue, type DonutSegment, type IconName,
} from '@/ui';
import { copyFor, type PartnerCopy } from './copy';

type P = { locale: Locale };

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
const PCT_BANDS = [{ upTo: 69, label: '%', tone: 'warning' as const }, { upTo: 100, label: '%', tone: 'good' as const }];
const num = (n: number, locale: Locale) => formatInteger(n, locale);

export function monthLabel(key: string, locale: Locale): string {
  const [y, m] = key.split('-').map(Number);
  return new Intl.DateTimeFormat(intlLocale(locale), { month: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 1)));
}
const months = (points: MonthPoint[], locale: Locale) => points.map((p) => ({ label: monthLabel(p.month, locale), value: p.value }));

const BUCKETS: Array<{ key: 'bucketOpen' | 'bucketPay' | 'bucketSettled' | 'bucketDeclined'; statuses: ClaimStatus[] }> = [
  { key: 'bucketOpen', statuses: ['registered', 'documents_pending', 'under_validation', 'under_assessment', 'under_investigation', 'rejection_recommended', 'reopened', 'under_appeal'] },
  { key: 'bucketPay', statuses: ['approved', 'partly_approved', 'payment_in_progress', 'payment_failed'] },
  { key: 'bucketSettled', statuses: ['paid', 'closed', 'closed_awaiting_documents'] },
  { key: 'bucketDeclined', statuses: ['rejected', 'withdrawn'] },
];

export function claimBuckets(o: PartnerOverview) {
  return BUCKETS.map((b) => ({ key: b.key, count: o.statusCounts.filter((s) => b.statuses.includes(s.status)).reduce((t, s) => t + s.count, 0) }));
}

export function openClaimCount(o: PartnerOverview): number {
  const b = claimBuckets(o);
  return b[0].count + b[1].count;
}

/** The four headline tiles shared by the partner home. */
export function OverviewKpis({ overview, locale }: P & { overview: PartnerOverview }) {
  const c = copyFor(locale);
  const awaiting = overview.statusCounts.filter((s) => s.status === 'documents_pending' || s.status === 'payment_failed').reduce((t, s) => t + s.count, 0);
  const open = openClaimCount(overview);
  return (
    <>
      <StatTile label={c.openClaims} value={num(open, locale)} icon="clipboard" hint={c.openClaimsHint} />
      <StatTile label={c.awaitingAction} value={num(awaiting, locale)} icon="alert-circle" tone={awaiting ? 'warning' : 'neutral'} hint={c.awaitingActionHint} />
      <StatTile label={c.paidThisMonth} value={<Amount paise={overview.paidThisMonthPaise} locale={locale} />} icon="rupee" tone="good"
        hint={overview.pendingPaise ? <span>{c.pendingPayout}: <Amount paise={overview.pendingPaise} locale={locale} /></span> : undefined} />
      <StatTile label={c.avgTurnaround} value={overview.avgTurnaroundDays != null ? `${formatChartValue(overview.avgTurnaroundDays, 'number', locale)} ${c.days}` : '-'}
        icon="clock" hint={c.closedHint} />
    </>
  );
}

function ChartCard({ title, subtitle, icon, children }: { title: string; subtitle?: string; icon: IconName; children: ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} subtitle={subtitle} icon={icon} level={3} />
      <CardBody>{children}</CardBody>
    </Card>
  );
}

export function SegmentsDonut({ title, subtitle, center, segments, locale, icon = 'pie', empty }: P & {
  title: string; subtitle?: string; center: string; segments: DonutSegment[]; icon?: IconName; empty?: { title: string; body?: string };
}) {
  const live = segments.filter((s) => s.value > 0);
  return (
    <ChartCard title={title} subtitle={subtitle} icon={icon}>
      {live.length
        ? <Donut title={title} segments={live} locale={locale} centerLabel={center} headingLevel={4} />
        : <EmptyState title={empty?.title ?? copyFor(locale).noData} body={empty?.body} icon="pie" compact headingLevel={4} />}
    </ChartCard>
  );
}

export function ClaimMixCard({ overview, locale }: P & { overview: PartnerOverview }) {
  const c = copyFor(locale);
  const buckets = claimBuckets(overview);
  return (
    <SegmentsDonut title={c.mixTitle} subtitle={c.mixSub} center={c.mixCenter} locale={locale}
      segments={buckets.map((b) => ({ label: c[b.key], value: b.count }))}
      empty={{ title: c.mixEmptyTitle, body: c.mixEmptyBody }} />
  );
}

export function ClaimsTrendCard({ overview, locale }: P & { overview: PartnerOverview }) {
  const c = copyFor(locale);
  const data = months(overview.claimsByMonth, locale);
  return (
    <ChartCard title={c.trendTitle} subtitle={c.trendSub} icon="chart">
      {data.some((d) => d.value > 0)
        ? <BarChart title={c.trendTitle} data={data} locale={locale} categoryLabel={c.trendCat} valueLabel={c.trendValue} highlight={data[data.length - 1].label} headingLevel={4} />
        : <EmptyState title={c.noData} icon="chart" compact headingLevel={4} />}
    </ChartCard>
  );
}

export function PaidTrendCard({ overview, locale }: P & { overview: PartnerOverview }) {
  const c = copyFor(locale);
  const data = months(overview.paidByMonth, locale);
  return (
    <ChartCard title={c.paidTitle} subtitle={c.paidSub} icon="rupee">
      {data.some((d) => d.value > 0)
        ? <BarChart title={c.paidTitle} data={data} format="inr" locale={locale} categoryLabel={c.trendCat} valueLabel={c.paidValue} highlight={data[data.length - 1].label} headingLevel={4} />
        : <EmptyState title={c.noData} icon="rupee" compact headingLevel={4} />}
    </ChartCard>
  );
}

export function RecentActivityCard({ overview, locale, audience = 'customer' }: P & { overview: PartnerOverview; audience?: 'customer' | 'staff' }) {
  const c = copyFor(locale);
  const dict = getDictionary(locale);
  const labels = audience === 'staff' ? dict.claimStatusStaff : dict.claimStatus;
  return (
    <Card>
      <CardHeader title={c.recentTitle} subtitle={c.recentSub} icon="history" level={3} />
      <CardBody>
        {overview.recent.length ? (
          <Timeline locale={locale} label={c.recentLabel}
            items={overview.recent.map((r, i) => ({
              id: `${r.claimNo}-${r.at}-${i}`, at: r.at, state: i === 0 ? 'current' : 'done',
              title: `${r.claimNo}: ${labels[r.status] ?? r.status}`,
            }))} />
        ) : <EmptyState title={c.recentEmptyTitle} body={c.recentEmptyBody} icon="history" compact headingLevel={4} />}
      </CardBody>
    </Card>
  );
}

export function AnnouncementsCard({ overview, locale }: P & { overview: PartnerOverview }) {
  const c = copyFor(locale);
  return (
    <Card>
      <CardHeader title={c.annTitle} icon="bell" level={3} />
      <CardBody>
        {overview.announcements.length ? (
          <ul className="pg-list pg-list--divided" role="list">
            {overview.announcements.map((a) => (
              <li className="pg-stack pg-stack--tight" key={a.id}>
                <strong>{a.title}</strong>
                <p className="pg-small pg-muted">{a.body}</p>
                <span className="pg-small pg-muted">{formatDate(a.publishedAt, locale)}</span>
              </li>
            ))}
          </ul>
        ) : <EmptyState title={c.annEmpty} icon="bell" compact headingLevel={4} />}
      </CardBody>
    </Card>
  );
}

export type GuideRole = 'hospital' | 'garage' | 'surveyor' | 'investigator' | 'agent';

export function guideRole(roles: readonly string[]): GuideRole | null {
  if (roles.includes('hospital_desk') || roles.includes('tpa')) return 'hospital';
  if (roles.includes('garage')) return 'garage';
  if (roles.includes('surveyor')) return 'surveyor';
  if (roles.includes('investigator')) return 'investigator';
  if (roles.includes('agent')) return 'agent';
  return null;
}

/** Static guidance for the desk, with links to payments and profile. No figures. */
export function HelpCard({ role, locale }: P & { role: GuideRole | null }) {
  const c = copyFor(locale);
  const tips = [...(role ? c[`g_${role}` as keyof PartnerCopy] as string[] : []), ...c.g_any];
  return (
    <Card tone="muted">
      <CardHeader title={c.helpTitle} subtitle={c.helpSub} icon="help" level={3} />
      <CardBody className="pg-stack">
        <ul className="pg-list pp-tips" role="list">{tips.map((t) => <li key={t}>{t}</li>)}</ul>
        <p className="pg-small pg-muted">{c.helpFoot}</p>
        <div className="pg-actions">
          <ButtonLink href="/p/payments" variant="secondary" size="sm" icon="rupee">{c.helpPayments}</ButtonLink>
          <ButtonLink href="/p/profile" variant="secondary" size="sm" icon="briefcase">{c.helpProfile}</ButtonLink>
        </div>
      </CardBody>
    </Card>
  );
}

export function ScorecardCard({ overview, locale }: P & { overview: PartnerOverview }) {
  const c = copyFor(locale);
  const s = overview.scorecard;
  const items = [
    ...(s.tatHours != null ? [{ label: c.tat, value: `${formatChartValue(s.tatHours, 'number', locale)} ${c.hours}` }] : []),
    ...(s.disputeRate != null ? [{ label: c.dispute, value: formatChartValue(Math.round(s.disputeRate * 100), 'percent', locale) }] : []),
    ...(s.riskScore != null ? [{ label: c.risk, value: `${num(s.riskScore, locale)} / 100` }] : []),
  ];
  return (
    <Card>
      <CardHeader title={c.perfTitle} subtitle={c.perfSub} icon="activity" level={3} />
      <CardBody>{items.length ? <KeyValueList items={items} /> : <EmptyState title={c.noData} icon="activity" compact headingLevel={4} />}</CardBody>
    </Card>
  );
}

// ---------------------------------------------------------------- hospital

export function HospitalKpis({ stats, locale }: P & { stats: HospitalStats }) {
  const c = copyFor(locale);
  return (
    <>
      <StatTile label={c.hWithin} value={stats.decided ? formatChartValue(pct(stats.withinPromise, stats.decided), 'percent', locale) : '-'}
        icon="check-circle" tone={stats.decided && stats.withinPromise < stats.decided ? 'warning' : 'good'} />
      <StatTile label={c.hAvg} value={stats.avgDecisionMinutes != null ? formatChartValue(stats.avgDecisionMinutes, 'minutes', locale) : '-'} icon="clock" hint={c.hAvgHint} />
    </>
  );
}

const PREAUTH_LABEL: Record<string, string> = {
  approved: 'Approved', requested: 'Awaiting decision', referred: 'Referred', queried: 'Query raised', denial_recommended: 'Denial recommended', withdrawn: 'Withdrawn',
};
const PREAUTH_LABEL_HI: Record<string, string> = {
  approved: 'मंज़ूर', requested: 'निर्णय बाकी', referred: 'रेफ़र किया', queried: 'प्रश्न उठाया', denial_recommended: 'अस्वीकृति की सिफ़ारिश', withdrawn: 'वापस',
};

export function HospitalInsights({ stats, locale }: P & { stats: HospitalStats }) {
  const c = copyFor(locale);
  const labels = locale === 'hi' ? PREAUTH_LABEL_HI : PREAUTH_LABEL;
  return (
    <>
      <Card>
        <CardHeader title={c.hPromiseTitle} subtitle={c.hPromiseSub} icon="clock" level={3} />
        <CardBody className="pg-stack">
          {stats.decided ? <Meter value={pct(stats.withinPromise, stats.decided)} label={c.hPromiseLabel} locale={locale}
            bands={PCT_BANDS} /> : <EmptyState title={c.noData} icon="clock" compact headingLevel={4} />}
          {stats.estimatePaise > 0 ? (
            <KeyValueList dense items={[
              { label: c.hEstimate, value: <Amount paise={stats.estimatePaise} locale={locale} /> },
              { label: c.hApproved, value: <Amount paise={stats.approvedPaise} locale={locale} variant="payable" /> },
              { label: c.hApprovedShare, value: formatChartValue(pct(stats.approvedPaise, stats.estimatePaise), 'percent', locale) },
            ]} />
          ) : null}
        </CardBody>
      </Card>
      <SegmentsDonut title={c.hStatusTitle} center={c.hStatusCenter} locale={locale} icon="heart-pulse"
        segments={stats.byStatus.map((s) => ({ label: labels[s.status] ?? s.status, value: s.count }))} />
    </>
  );
}

// ---------------------------------------------------------------- garage

export function GarageInsights({ stats, locale }: P & { stats: GarageStats }) {
  const c = copyFor(locale);
  const order = ['awaiting_estimate', 'estimate_submitted', 'authorised', 'in_repair', 'ready', 'delivered'];
  const segs = order.map((s) => ({ label: c[`stage_${s}` as keyof PartnerCopy] as string, value: stats.byStage.find((b) => b.stage === s)?.count ?? 0 }));
  return (
    <>
      <SegmentsDonut title={c.gStageTitle} center={c.gStageCenter} locale={locale} icon="car" segments={segs} />
      <Card>
        <CardHeader title={c.gSumTitle} subtitle={c.gSumSub} icon="receipt" level={3} />
        <CardBody>
          <KeyValueList items={[
            { label: c.gEstimated, value: <Amount paise={stats.estimatedPaise} locale={locale} /> },
            { label: c.gApproved, value: <Amount paise={stats.approvedPaise} locale={locale} variant="payable" /> },
            ...(stats.estimatedPaise > 0 ? [{ label: c.gApprovedShare, value: formatChartValue(pct(stats.approvedPaise, stats.estimatedPaise), 'percent', locale) }] : []),
            ...(stats.avgRepairDays != null ? [{ label: c.gAvgRepair, value: formatChartValue(stats.avgRepairDays, 'number', locale) }] : []),
          ]} />
        </CardBody>
      </Card>
    </>
  );
}

// ---------------------------------------------------------------- surveyor

export function SurveyorKpis({ stats, locale }: P & { stats: SurveyorStats }) {
  const c = copyFor(locale);
  return (
    <>
      <StatTile label={c.sOnTime} value={stats.reported ? formatChartValue(pct(stats.onTime, stats.reported), 'percent', locale) : '-'} icon="check-circle" tone="good" />
      <StatTile label={c.sDueSoon} value={num(stats.dueSoon, locale)} icon="clock" tone={stats.dueSoon ? 'warning' : 'neutral'} />
    </>
  );
}

export function SurveyorInsights({ stats, locale }: P & { stats: SurveyorStats }) {
  const c = copyFor(locale);
  const order = ['offered', 'accepted', 'inspection_scheduled', 'reported', 'declined', 'withdrawn'];
  const segs = order.map((s) => ({ label: c[`survey_${s}` as keyof PartnerCopy] as string, value: stats.byStatus.find((b) => b.status === s)?.count ?? 0 }));
  return (
    <>
      <Card>
        <CardHeader title={c.sTimelyTitle} subtitle={c.sTimelySub} icon="clock" level={3} />
        <CardBody className="pg-stack">
          {stats.reported ? <Meter value={pct(stats.onTime, stats.reported)} label={c.sTimelyLabel} locale={locale}
            bands={PCT_BANDS} /> : <EmptyState title={c.noData} icon="clock" compact headingLevel={4} />}
          <KeyValueList dense items={[
            ...(stats.avgReportDays != null ? [{ label: c.sAvgDays, value: formatChartValue(stats.avgReportDays, 'number', locale) }] : []),
            { label: c.sAssessed, value: <Amount paise={stats.assessedPaise} locale={locale} /> },
          ]} />
        </CardBody>
      </Card>
      <SegmentsDonut title={c.sStatusTitle} center={c.sStatusCenter} locale={locale} icon="clipboard" segments={segs} />
    </>
  );
}

// ---------------------------------------------------------------- investigator

export function InvestigatorInsights({ stats, locale }: P & { stats: InvestigatorStats }) {
  const c = copyFor(locale);
  const order = ['genuine', 'suspected', 'proven'];
  const segs = order.map((s) => ({ label: c[`outcome_${s}` as keyof PartnerCopy] as string, value: stats.outcomes.find((b) => b.outcome === s)?.count ?? 0 }));
  return (
    <>
      <Card>
        <CardHeader title={c.iTasks} subtitle={c.iTasksSub} icon="check-circle" level={3} />
        <CardBody>
          {stats.tasksTotal ? <Meter value={pct(stats.tasksDone, stats.tasksTotal)} label={`${c.iTasksLabel}: ${num(stats.tasksDone, locale)} / ${num(stats.tasksTotal, locale)}`} locale={locale} bands={[{ upTo: 100, label: '%', tone: 'info' }]} />
            : <EmptyState title={c.noData} icon="check-circle" compact headingLevel={4} />}
        </CardBody>
      </Card>
      <SegmentsDonut title={c.iOutcomeTitle} subtitle={c.iOutcomeSub} center={c.iOutcomeCenter} locale={locale} icon="search" segments={segs}
        empty={{ title: c.iOutcomeEmpty }} />
    </>
  );
}

// ---------------------------------------------------------------- agent

export function AgentInsights({ stats, locale }: P & { stats: AgentStats }) {
  const c = copyFor(locale);
  const bands = ['likely', 'uncertain', 'at_risk', 'very_high_risk'];
  const bandSegs = bands.map((b) => ({ label: c[`band_${b}` as keyof PartnerCopy] as string, value: stats.bandMix.find((x) => x.band === b)?.count ?? 0 }));
  const lineSegs = ['health', 'motor'].map((l) => ({ label: c[l as 'health' | 'motor'], value: stats.lineMix.find((x) => x.line === l)?.count ?? 0 }));
  return (
    <>
      <SegmentsDonut title={c.aBandTitle} subtitle={c.aBandSub} center={c.aBandCenter} locale={locale} icon="refresh" segments={bandSegs} />
      <SegmentsDonut title={c.aLineTitle} center={c.aLineCenter} locale={locale} icon="layers" segments={lineSegs} />
    </>
  );
}

export function CommissionCard({ accruedPaise, paidPaise, locale }: P & { accruedPaise: number; paidPaise: number }) {
  const c = copyFor(locale);
  const total = accruedPaise + paidPaise;
  return (
    <Card>
      <CardHeader title={c.aCommTitle} subtitle={c.aCommSub} icon="percent" level={3} />
      <CardBody className="pg-stack">
        {total > 0 ? <Meter value={pct(paidPaise, total)} label={c.aPaidShare} locale={locale} bands={[{ upTo: 100, label: '%', tone: 'good' }]} /> : <EmptyState title={c.noData} icon="percent" compact headingLevel={4} />}
        <KeyValueList dense items={[
          { label: c.aAccrued, value: <Amount paise={accruedPaise} locale={locale} /> },
          { label: c.aPaid, value: <Amount paise={paidPaise} locale={locale} variant="payable" /> },
        ]} />
      </CardBody>
    </Card>
  );
}
