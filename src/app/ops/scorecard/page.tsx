// Value scorecard for claims managers: the measures that show whether automation and people in the loop are paying
// off, grouped by function. Each has its value for the period, a short weekly trend where one is cheap to compute,
// and a one-line definition. Where there is nothing to count the page says "No data yet", never 0%.
// Figures are aggregated in SQL (src/server/read/scorecard.ts) and reuse the analytics read models.
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { analyticsHref } from '@/server/read/analytics-math';
import { scorecard } from '@/server/read/scorecard';
import {
  MEASURE_GROUPS, NO_DATA, SCORECARD_PERIODS, SCORECARD_PERIOD_LABELS, drawable, measureText, parseScorecardPeriod, plotted,
  scorecardCsvRows, type Measure,
} from '@/server/read/scorecard-math';
import { Card, CardBody, CardHeader, CsvExportButton, DataTable, EmptyState, PageHeader, Sparkline, StatTile, type DataTableColumn } from '@/ui';
import { FilterGroup } from '../analytics/FilterBar';
import '../analytics/analytics.css';

export const metadata: Metadata = { title: 'Value scorecard' };
export const dynamic = 'force-dynamic';

const PATH = '/ops/scorecard';

/** The six figures managers already know from the analytics pages, shown first. */
const HEADLINE_IDS = ['settlement-time', 'straight-through', 'rejection-rate', 'renewal-conversion', 'complaints-resolved', 'fraud-confirmed'] as const;
const HEADLINE_ICONS = { 'settlement-time': 'clock', 'straight-through': 'zap', 'rejection-rate': 'x-circle', 'renewal-conversion': 'refresh', 'complaints-resolved': 'gavel', 'fraud-confirmed': 'shield-check' } as const;

function Value({ m }: { m: Measure }): ReactNode {
  const text = measureText(m);
  return text === NO_DATA ? <span className="pg-muted">{NO_DATA}</span> : <strong className="pg-num">{text}</strong>;
}

function Trend({ m }: { m: Measure }): ReactNode {
  const points = plotted(m.trend);
  if (!drawable(m.trend)) return <span className="pg-muted pg-small">{m.trend.length ? 'Not enough weeks yet' : 'No trend'}</span>;
  return <Sparkline data={points} label={`${m.label}, ${m.trendLabel ?? 'trend'}: from ${measureText({ format: m.format, value: points[0] })} to ${measureText({ format: m.format, value: points[points.length - 1] })}`} width={96} height={28} />;
}

export default async function ValueScorecardPage({ searchParams }: { searchParams: Promise<{ period?: string | string[] }> }) {
  await requirePageRole('ops', 'claims_manager');
  const period = parseScorecardPeriod((await searchParams).period);
  const { s, at } = await read(async (db, now) => ({ s: await scorecard(db, now, period), at: now }));

  const periodLabel = SCORECARD_PERIOD_LABELS[period];
  const byId = new Map(s.measures.map((m) => [m.id, m]));
  const columns: DataTableColumn<Measure>[] = [
    {
      key: 'measure', header: 'Measure', rowHeader: true,
      render: (m) => (
        <div className="pg-stack pg-stack--tight">
          <strong>{m.label}</strong>
          <span className="pg-small pg-muted">{m.definition}</span>
          {m.ignoresPeriod ? <span className="pg-small pg-muted">Not filtered by period.</span> : null}
        </div>
      ),
    },
    { key: 'value', header: 'Value', align: 'end', render: (m) => <Value m={m} /> },
    { key: 'basis', header: 'Based on', hideBelow: 'sm', render: (m) => (m.basis ? <span className="pg-small">{m.basis}</span> : <span className="pg-muted pg-small">Nothing to count</span>) },
    { key: 'trend', header: 'Trend', hideBelow: 'md', render: (m) => <Trend m={m} /> },
  ];

  return (
    <div className="pg">
      <PageHeader
        title="Value scorecard"
        subtitle="Whether automation and people in the loop are paying off. Every figure has its definition beside it and counts real records."
        meta={[periodLabel]}
        actions={(
          <CsvExportButton filename={`value-scorecard-${period}d`} headers={['Function', 'Measure', 'Value', 'Based on', 'Period', 'How it is computed']}
            rows={scorecardCsvRows(s.measures, periodLabel)}>Export scorecard</CsvExportButton>
        )}
      />
      <div className="an-filters">
        <FilterGroup label="Period" current={String(period)} options={SCORECARD_PERIODS.map((p) => ({ key: String(p), label: SCORECARD_PERIOD_LABELS[p], href: analyticsHref(PATH, { period: p }) }))} />
      </div>

      <div className="ops-kpis">
        {HEADLINE_IDS.map((id) => {
          const m = byId.get(id);
          if (!m) return null;
          return <StatTile key={id} label={m.label} value={measureText(m)} icon={HEADLINE_ICONS[id]} hint={m.basis ?? 'Nothing to count in this period'} />;
        })}
      </div>

      {MEASURE_GROUPS.map((g) => {
        const rows = s.measures.filter((m) => m.group === g.key);
        const titleId = `sc-${g.key}`;
        return (
          <section key={g.key} className="an-section" aria-labelledby={titleId}>
            <div className="an-section__head">
              <h2 id={titleId} className="an-section__title">{g.title}</h2>
              <CsvExportButton filename={`value-scorecard-${g.key}-${period}d`} headers={['Function', 'Measure', 'Value', 'Based on', 'Period', 'How it is computed']}
                rows={scorecardCsvRows(rows, periodLabel)} disabled={!rows.length}>Export {g.title.toLowerCase()}</CsvExportButton>
            </div>
            <Card>
              <CardHeader title={g.title} icon="chart" level={3} subtitle={g.blurb} />
              <CardBody>
                <DataTable caption={`${g.title} measures`} captionHidden rowKey={(m) => m.id} rows={rows} columns={columns}
                  empty={<EmptyState title="No measures in this group" compact icon="chart" />} />
              </CardBody>
            </Card>
          </section>
        );
      })}
      <p className="ops-note">
        Figures as of {new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(at)}. Each rate is shown as
        &ldquo;{NO_DATA}&rdquo; until there is something to count. Weekly trends cover the last 8 weeks and do not change with the period.
      </p>
    </div>
  );
}
