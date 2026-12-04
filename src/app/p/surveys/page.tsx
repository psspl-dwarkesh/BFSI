// P9 Survey assignments (surveyor): allocated motor surveys with the 15-day report tracker (allocation →
// report due), inspection details and assessed amount. Read-only.
import type { Metadata } from 'next';
import { formatDate, getLocale } from '@/i18n';
import { clockOffsetMs } from '@/server/clock';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { surveyorSurveys, type SurveyAssignment } from '@/server/read/partner';
import { surveyorStats } from '@/server/read/partner-overview';
import {
  Amount, Card, CardBody, CardHeader, DataTable, EmptyState, PageHeader, PromiseClock, StatTile, StatusChip,
  type DataTableColumn, type StatusTone,
} from '@/ui';
import { HelpCard, SurveyorInsights, SurveyorKpis } from '../_components/blocks';
import { OfferedActions, OpenActions } from './SurveyActions';

export const metadata: Metadata = { title: 'Survey assignments' };
export const dynamic = 'force-dynamic';

const TONE: Record<string, StatusTone> = {
  reported: 'good', accepted: 'info', inspection_scheduled: 'info', offered: 'warning', declined: 'critical', withdrawn: 'neutral',
};
const LABEL: Record<string, string> = {
  offered: 'Offered', accepted: 'Accepted', inspection_scheduled: 'Inspection scheduled', reported: 'Reported', declined: 'Declined', withdrawn: 'Withdrawn',
};

export default async function SurveysPage() {
  const [actor, locale] = await Promise.all([requirePageRole('partner', 'surveyor'), getLocale()]);
  const { rows, offsetMs, stats } = await read(async (db, at) => {
    const [rows, offsetMs, stats] = await Promise.all([surveyorSurveys(db, actor), clockOffsetMs(), surveyorStats(db, actor, at)]);
    return { rows, offsetMs, stats };
  });
  const open = rows.filter((r) => !['reported', 'declined', 'withdrawn'].includes(r.status)).length;
  const reported = rows.filter((r) => r.status === 'reported').length;
  const actionable = rows.filter((r) => r.claimNo && ['offered', 'accepted', 'inspection_scheduled'].includes(r.status));

  const columns: DataTableColumn<SurveyAssignment>[] = [
    { key: 'claimNo', header: 'Claim', rowHeader: true, render: (r) => <span className="pg-num">{r.claimNo ?? '—'}</span> },
    { key: 'customer', header: 'Insured', render: (r) => r.customer },
    { key: 'status', header: 'Status', render: (r) => <StatusChip tone={TONE[r.status] ?? 'neutral'} size="sm">{LABEL[r.status] ?? r.status}</StatusChip> },
    { key: 'inspection', header: 'Inspection', hideBelow: 'md', render: (r) => (r.inspectionAt ? <span>{formatDate(r.inspectionAt, locale)}{r.inspectionMode ? ` · ${r.inspectionMode === 'video' ? 'Video' : 'In person'}` : ''}</span> : '—') },
    {
      key: 'tracker', header: 'Report tracker (15 days)',
      render: (r) => (r.reportedAt
        ? <StatusChip tone="good" size="sm" icon="check-circle">Reported {formatDate(r.reportedAt, locale)}</StatusChip>
        : r.reportDueAt
          ? <PromiseClock startedAt={r.allocatedAt} dueAt={r.reportDueAt} label="15-day survey report" compact serverNowOffsetMs={offsetMs} locale={locale} />
          : <span className="pg-muted">—</span>),
    },
    { key: 'assessed', header: 'Assessed', align: 'end', render: (r) => (r.assessedPaise != null ? <Amount paise={Number(r.assessedPaise)} locale={locale} variant="payable" /> : '—') },
  ];

  return (
    <div className="pg">
      <PageHeader title="Survey assignments" subtitle={actor.partnerName ?? undefined} />

      <div className="pp-kpis">
        <StatTile label="Open assignments" value={String(open)} icon="clipboard" tone={open ? 'warning' : 'neutral'} />
        <StatTile label="Reports filed" value={String(reported)} icon="check-circle" tone="good" />
        <StatTile label="Total allocations" value={String(rows.length)} icon="car" />
        <SurveyorKpis stats={stats} locale={locale} />
      </div>

      <div className="pp-layout pg-flow">
        <div className="pp-main">
      <Card><CardBody>
        <DataTable caption="Survey assignments" captionHidden rowKey={(r, i) => `${r.claimNo ?? 'survey'}-${i}`} rows={rows} columns={columns}
          empty={<EmptyState title="No survey allocations" body="Motor surveys allocated to you will appear here with their 15-day report clock." icon="clipboard" compact />} />
      </CardBody></Card>

      {actionable.map((r) => (
        <Card key={r.claimNo}>
          <CardHeader title={<span className="pg-num">{r.claimNo}</span>} subtitle={r.customer} level={3}
            actions={<StatusChip tone={TONE[r.status] ?? 'neutral'} size="sm">{LABEL[r.status] ?? r.status}</StatusChip>} />
          <CardBody>
            {r.status === 'offered'
              ? <OfferedActions claimNo={r.claimNo as string} />
              : <OpenActions claimNo={r.claimNo as string} />}
          </CardBody>
        </Card>
      ))}
        </div>
        <aside className="pp-side">
          <SurveyorInsights stats={stats} locale={locale} />
          <HelpCard role="surveyor" locale={locale} />
        </aside>
      </div>
    </div>
  );
}
