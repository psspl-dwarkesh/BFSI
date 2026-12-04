// Claims analytics for claims managers: turnaround, rejection, straight-through, leakage and stage bottlenecks over
// a chosen period (30, 90 or 365 days) and line. Every figure is aggregated in SQL (src/server/read/claims-analytics.ts).
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { CLAIM_STATUS_LABELS } from '@/server/core/types';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import {
  claimsAnalytics, type DecisionRateRow, type DeductionReasonRow, type LeakageLineRow, type RejectionReasonRow, type StageRow,
  type TurnaroundRow, type TurnaroundStat,
} from '@/server/read/claims-analytics';
import {
  LINE_FILTERS, LINE_FILTER_LABELS, PERIODS, PERIOD_LABELS, analyticsHref, csvHours, csvPercent, formatHours, parseLine, parsePeriod,
  percentText, rate, rupees, slowest,
} from '@/server/read/analytics-math';
import {
  Amount, Badge, BarChart, Card, CardBody, CardHeader, CsvExportButton, DataTable, EmptyState, PageHeader, StatTile, type DataTableColumn,
} from '@/ui';
import { CLAIM_TYPE_LABELS, titleCase } from '../labels';
import { LINE_LABELS, MixRows } from '../parts';
import { FilterGroup } from './FilterBar';
import './analytics.css';

export const metadata: Metadata = { title: 'Claims analytics' };
export const dynamic = 'force-dynamic';

const PATH = '/ops/analytics';
const lineName = (line: string | null) => (line ? LINE_LABELS[line] ?? titleCase(line) : 'All lines');

/** "NON_PAYABLE_ITEMS" to "Non payable items". */
function reasonLabel(code: string): string {
  if (code === 'UNSTATED') return 'No reason code recorded';
  const s = code.replace(/[_-]+/g, ' ').toLowerCase().trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function DualCell({ s }: { s: TurnaroundStat }) {
  if (!s.n) return <span className="pg-muted">None</span>;
  return (
    <span className="an-dual">
      <span>{formatHours(s.medianH)}</span>
      <span className="an-dual__sub">90th: {formatHours(s.p90H)}</span>
    </span>
  );
}

function Section({ title, id, actions, children }: { title: string; id: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="an-section" aria-labelledby={id}>
      <div className="an-section__head">
        <h2 id={id} className="an-section__title">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

export default async function ClaimsAnalyticsPage({ searchParams }: { searchParams: Promise<{ period?: string | string[]; line?: string | string[] }> }) {
  await requirePageRole('ops', 'claims_manager');
  const sp = await searchParams;
  const period = parsePeriod(sp.period);
  const line = parseLine(sp.line);
  const { a, at } = await read(async (db, at) => ({ a: await claimsAnalytics(db, at, { period, line }), at }));

  const tag = `${period}d-${line}`;
  const periodText = PERIOD_LABELS[period].toLowerCase();
  const weekFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });

  // ---------------------------------------------------------------- headline figures
  const allTurn = a.turnaround.find((r) => r.level === 'all');
  const allRates = a.rates.find((r) => r.line === null);
  const allMoney = a.leakage.byLine.find((r) => r.line === null);
  const rejectionRate = rate(allRates?.rejected ?? 0, allRates?.decisions ?? 0);
  const stpRate = rate(allRates?.straightThrough ?? 0, allRates?.approvals ?? 0);
  const { extras } = a.leakage;

  // ---------------------------------------------------------------- turnaround
  const turnRows = a.turnaround.filter((r) => line === 'all' || r.level !== 'all');
  const hasTurnaround = turnRows.some((r) => r.regToDecision.n || r.decisionToPaid.n || r.regToPaid.n);
  const segmentName = (r: TurnaroundRow) => (r.level === 'all' ? 'All lines' : r.level === 'line' ? lineName(r.line) : `${lineName(r.line)} · ${r.claimType ? CLAIM_TYPE_LABELS[r.claimType] ?? titleCase(r.claimType) : 'Other'}`);
  const turnCols: DataTableColumn<TurnaroundRow>[] = [
    { key: 'segment', header: 'Segment', rowHeader: true, render: (r) => (r.level === 'type' ? <span className="pg-muted">{segmentName(r)}</span> : <strong>{segmentName(r)}</strong>) },
    { key: 'rd', header: 'Registered to decision', align: 'end', render: (r) => <DualCell s={r.regToDecision} /> },
    { key: 'dp', header: 'Decision to paid', align: 'end', render: (r) => <DualCell s={r.decisionToPaid} /> },
    { key: 'rp', header: 'Registered to paid', align: 'end', render: (r) => <DualCell s={r.regToPaid} /> },
    { key: 'nd', header: 'Decided', align: 'end', hideBelow: 'md', render: (r) => <span className="pg-num">{r.regToDecision.n}</span> },
    { key: 'np', header: 'Paid', align: 'end', hideBelow: 'md', render: (r) => <span className="pg-num">{r.regToPaid.n}</span> },
  ];
  const turnCsv = turnRows.map((r) => [
    segmentName(r),
    r.regToDecision.n, csvHours(r.regToDecision.medianH), csvHours(r.regToDecision.p90H),
    r.decisionToPaid.n, csvHours(r.decisionToPaid.medianH), csvHours(r.decisionToPaid.p90H),
    r.regToPaid.n, csvHours(r.regToPaid.medianH), csvHours(r.regToPaid.p90H),
  ]);

  type WeekRow = { label: string; decided: number; decH: number | null; paid: number; paidH: number | null };
  const weeks: WeekRow[] = a.trend.weekEnds.map((end, i) => ({
    label: `Week to ${weekFmt.format(new Date(end))}`,
    decided: a.trend.decided[i], decH: a.trend.regToDecisionH[i], paid: a.trend.paid[i], paidH: a.trend.regToPaidH[i],
  }));
  const hasTrend = weeks.some((w) => w.decided || w.paid);
  const weekCols: DataTableColumn<WeekRow>[] = [
    { key: 'label', header: 'Week', rowHeader: true, render: (w) => w.label },
    { key: 'decided', header: 'Decided', align: 'end', hideBelow: 'sm', render: (w) => <span className="pg-num">{w.decided}</span> },
    { key: 'decH', header: 'Median to decision', align: 'end', render: (w) => <span className="pg-num">{formatHours(w.decH)}</span> },
    { key: 'paid', header: 'Paid', align: 'end', hideBelow: 'sm', render: (w) => <span className="pg-num">{w.paid}</span> },
    { key: 'paidH', header: 'Median to paid', align: 'end', render: (w) => <span className="pg-num">{formatHours(w.paidH)}</span> },
  ];

  // ---------------------------------------------------------------- decisions
  const rateRows = a.rates.filter((r) => line === 'all' || r.line !== null);
  const hasDecisions = (allRates?.decisions ?? 0) > 0;
  const rejCols: DataTableColumn<DecisionRateRow>[] = [
    { key: 'line', header: 'Line', rowHeader: true, render: (r) => (r.line ? lineName(r.line) : <strong>All lines</strong>) },
    { key: 'decisions', header: 'Decisions', align: 'end', render: (r) => <span className="pg-num">{r.decisions}</span> },
    { key: 'rejected', header: 'Rejected', align: 'end', render: (r) => <span className="pg-num">{r.rejected}</span> },
    { key: 'rate', header: 'Rejection rate', align: 'end', render: (r) => <span className="pg-num">{percentText(rate(r.rejected, r.decisions))}</span> },
  ];
  const reasonCols: DataTableColumn<RejectionReasonRow>[] = [
    { key: 'code', header: 'Reason', rowHeader: true, render: (r) => <span>{reasonLabel(r.reasonCode)}{r.reasonCode !== 'UNSTATED' ? <><br /><span className="pg-small pg-muted pg-num">{r.reasonCode}</span></> : null}</span> },
    { key: 'clause', header: 'Clause', render: (r) => (r.clause ? <span className="pg-num">{r.clause}</span> : <span className="pg-muted">Not cited</span>) },
    { key: 'count', header: 'Rejections', align: 'end', render: (r) => <span className="pg-num">{r.count}</span> },
    { key: 'claimed', header: 'Claimed', align: 'end', hideBelow: 'sm', render: (r) => <Amount paise={r.claimedPaise} /> },
  ];
  const stpCols: DataTableColumn<DecisionRateRow>[] = [
    { key: 'line', header: 'Line', rowHeader: true, render: (r) => (r.line ? lineName(r.line) : <strong>All lines</strong>) },
    { key: 'approvals', header: 'Approvals', align: 'end', render: (r) => <span className="pg-num">{r.approvals}</span> },
    { key: 'stp', header: 'By rule', align: 'end', render: (r) => <span className="pg-num">{r.straightThrough}</span> },
    { key: 'rate', header: 'Straight-through rate', align: 'end', render: (r) => <span className="pg-num">{percentText(rate(r.straightThrough, r.approvals))}</span> },
    { key: 'sampled', header: 'Audit sampled', align: 'end', hideBelow: 'sm', render: (r) => <span className="pg-num">{r.auditSampled}</span> },
  ];

  // ---------------------------------------------------------------- leakage
  const moneyRows = a.leakage.byLine.filter((r) => line === 'all' || r.line !== null);
  const moneyCols: DataTableColumn<LeakageLineRow>[] = [
    { key: 'line', header: 'Line', rowHeader: true, render: (r) => (r.line ? lineName(r.line) : <strong>All lines</strong>) },
    { key: 'claims', header: 'Claims decided', align: 'end', hideBelow: 'sm', render: (r) => <span className="pg-num">{r.claims}</span> },
    { key: 'claimed', header: 'Claimed', align: 'end', render: (r) => <Amount paise={r.claimedPaise} /> },
    { key: 'approved', header: 'Approved', align: 'end', render: (r) => <Amount paise={r.approvedPaise} /> },
    { key: 'paid', header: 'Paid', align: 'end', render: (r) => <Amount paise={r.paidPaise} variant="payable" /> },
    { key: 'deducted', header: 'Deductions', align: 'end', hideBelow: 'md', render: (r) => <Amount paise={r.deductionPaise} variant="deduction" /> },
  ];
  const dedCols: DataTableColumn<DeductionReasonRow>[] = [
    { key: 'code', header: 'Reason', rowHeader: true, render: (r) => <span>{reasonLabel(r.reasonCode)}{r.reasonCode !== 'UNSTATED' ? <><br /><span className="pg-small pg-muted pg-num">{r.reasonCode}</span></> : null}</span> },
    { key: 'clauses', header: 'Clauses', hideBelow: 'sm', render: (r) => (r.clauses ? <span className="pg-num">{r.clauses}</span> : <span className="pg-muted">Not cited</span>) },
    { key: 'lines', header: 'Bill lines', align: 'end', hideBelow: 'md', render: (r) => <span className="pg-num">{r.lines}</span> },
    { key: 'claims', header: 'Claims', align: 'end', render: (r) => <span className="pg-num">{r.claims}</span> },
    { key: 'paise', header: 'Deducted', align: 'end', render: (r) => <Amount paise={r.deductionPaise} variant="deduction" /> },
  ];

  // ---------------------------------------------------------------- bottlenecks
  const slow = slowest(a.stages, (s) => s.medianH ?? s.avgH);
  const stageName = (s: StageRow) => CLAIM_STATUS_LABELS[s.status] ?? titleCase(s.status);
  const stageBars = a.stages.filter((s) => s.stays > 0).map((s) => ({ label: stageName(s), value: (s.medianH ?? 0) * 60, display: formatHours(s.medianH) }));
  const stageCols: DataTableColumn<StageRow>[] = [
    { key: 'status', header: 'Status', rowHeader: true, render: (s) => (s === slow ? <span className="pg-cluster"><span className="an-slow">{stageName(s)}</span><Badge tone="accent" icon="clock">Slowest</Badge></span> : stageName(s)) },
    { key: 'stays', header: 'Stays ended', align: 'end', hideBelow: 'sm', render: (s) => <span className="pg-num">{s.stays}</span> },
    { key: 'avg', header: 'Average', align: 'end', render: (s) => <span className="pg-num">{formatHours(s.avgH)}</span> },
    { key: 'median', header: 'Median', align: 'end', render: (s) => <span className="pg-num">{formatHours(s.medianH)}</span> },
    { key: 'open', header: 'In status now', align: 'end', hideBelow: 'md', render: (s) => <span className="pg-num">{s.openNow}</span> },
    { key: 'openMedian', header: 'Median wait now', align: 'end', hideBelow: 'md', render: (s) => <span className="pg-num">{formatHours(s.openMedianH)}</span> },
  ];

  const filterHref = (p: typeof period, l: typeof line) => analyticsHref(PATH, { period: p, line: l });

  return (
    <div className="pg">
      <PageHeader
        title="Claims analytics"
        subtitle="How fast claims move, how often they are rejected or paid by rule, where money is deducted and which stage holds claims longest."
        meta={[PERIOD_LABELS[period], LINE_FILTER_LABELS[line]]}
      />
      <div className="an-filters">
        <FilterGroup label="Period" current={String(period)} options={PERIODS.map((p) => ({ key: String(p), label: PERIOD_LABELS[p], href: filterHref(p, line) }))} />
        <FilterGroup label="Line" current={line} options={LINE_FILTERS.map((l) => ({ key: l, label: LINE_FILTER_LABELS[l], href: filterHref(period, l) }))} />
      </div>

      <div className="ops-kpis">
        <StatTile label="Median registered to paid" value={formatHours(allTurn?.regToPaid.medianH)} icon="clock"
          hint={allTurn?.regToPaid.n ? `90th percentile ${formatHours(allTurn.regToPaid.p90H)} · ${allTurn.regToPaid.n} paid` : 'No claims paid in this period'} />
        <StatTile label="Median registered to decision" value={formatHours(allTurn?.regToDecision.medianH)} icon="gavel"
          hint={allTurn?.regToDecision.n ? `90th percentile ${formatHours(allTurn.regToDecision.p90H)} · ${allTurn.regToDecision.n} decided` : 'No decisions in this period'} />
        <StatTile label="Rejection rate" value={percentText(rejectionRate)} icon="x-circle" tone={rejectionRate !== null && rejectionRate > 0.2 ? 'warning' : 'neutral'}
          hint={hasDecisions ? `${allRates?.rejected ?? 0} of ${allRates?.decisions ?? 0} decisions` : 'No decisions in this period'} />
        <StatTile label="Straight-through rate" value={percentText(stpRate)} icon="zap"
          hint={allRates?.approvals ? `${allRates.straightThrough} of ${allRates.approvals} approvals · ${allRates.auditSampled} audit sampled` : 'No approvals in this period'} />
        <StatTile label="Deducted from claims" value={<Amount paise={allMoney?.deductionPaise ?? 0} />} icon="receipt"
          hint={allMoney?.claims ? <>Claimed <Amount paise={allMoney.claimedPaise} />, paid <Amount paise={allMoney.paidPaise} /></> : 'No claims decided in this period'} />
        <StatTile label="Delay interest paid" value={<Amount paise={extras.interestPaise} />} icon="percent" tone={extras.interestPaise > 0 ? 'warning' : 'neutral'}
          hint={`${extras.interestPayments} ${extras.interestPayments === 1 ? 'payment' : 'payments'} carried interest`} />
      </div>

      <Section title="Turnaround time" id="an-turnaround" actions={
        <CsvExportButton filename={`claims-turnaround-${tag}`} disabled={!hasTurnaround}
          headers={['Segment', 'Decided', 'Registered to decision median (h)', 'Registered to decision 90th percentile (h)', 'Paid after decision', 'Decision to paid median (h)', 'Decision to paid 90th percentile (h)', 'Paid', 'Registered to paid median (h)', 'Registered to paid 90th percentile (h)']}
          rows={turnCsv}>Export turnaround</CsvExportButton>
      }>
        <Card>
          <CardHeader title="By line and claim type" icon="clock" level={3} subtitle={`Median, with the 90th percentile below it, for claims decided or paid in the ${periodText}.`} />
          <CardBody>
            <DataTable caption="Turnaround by line and claim type" captionHidden rowKey={(r) => `${r.level}-${r.line ?? 'all'}-${r.claimType ?? 'all'}`} rows={hasTurnaround ? turnRows : []}
              empty={<EmptyState title="No claims decided or paid in this period" body="Pick a longer period to see turnaround times." compact icon="clock" />} columns={turnCols} />
          </CardBody>
        </Card>
        <div className="an-pair">
          <Card><CardBody>
            {hasTrend ? (
              <BarChart title="Registered to decision, week by week" description="Median for claims decided each week, last 8 weeks, oldest first"
                data={weeks.map((w) => ({ label: w.label, value: (w.decH ?? 0) * 60, display: w.decided ? formatHours(w.decH) : 'No decisions' }))}
                format="minutes" categoryLabel="Week" valueLabel="Median" headingLevel={3} />
            ) : <EmptyState title="No decisions in the last 8 weeks" compact icon="chart" />}
          </CardBody></Card>
          <Card>
            <CardHeader title="8-week trend" icon="trend-up" level={3} subtitle="Weekly medians. The line filter applies, the period does not."
              actions={<CsvExportButton filename={`claims-turnaround-trend-${line}`} disabled={!hasTrend}
                headers={['Week ending', 'Decided', 'Median registered to decision (h)', 'Paid', 'Median registered to paid (h)']}
                rows={weeks.map((w, i) => [a.trend.weekEnds[i].slice(0, 10), w.decided, csvHours(w.decH), w.paid, csvHours(w.paidH)])} />} />
            <CardBody>
              <DataTable caption="Weekly turnaround, last 8 weeks" captionHidden dense rowKey={(w) => w.label} rows={hasTrend ? weeks : []}
                empty={<EmptyState title="Nothing decided or paid in the last 8 weeks" compact icon="calendar" />} columns={weekCols} />
            </CardBody>
          </Card>
        </div>
      </Section>

      <Section title="Rejections and straight-through approvals" id="an-decisions">
        <div className="an-pair">
          <Card>
            <CardHeader title="Rejection rate" icon="x-circle" level={3} subtitle="Rejected decisions over all final claim decisions."
              actions={<CsvExportButton filename={`claims-rejection-rate-${tag}`} disabled={!hasDecisions}
                headers={['Line', 'Decisions', 'Rejected', 'Rejection rate (%)']}
                rows={rateRows.map((r) => [lineName(r.line), r.decisions, r.rejected, csvPercent(rate(r.rejected, r.decisions))])} />} />
            <CardBody>
              <DataTable caption="Rejection rate by line" captionHidden rowKey={(r) => r.line ?? 'all'} rows={hasDecisions ? rateRows : []}
                empty={<EmptyState title="No decisions in this period" compact icon="gavel" />} columns={rejCols} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Straight-through rate" icon="zap" level={3} subtitle="Approvals decided by rule over all approvals."
              actions={<CsvExportButton filename={`claims-straight-through-${tag}`} disabled={!(allRates?.approvals)}
                headers={['Line', 'Approvals', 'Approved by rule', 'Straight-through rate (%)', 'Audit sampled']}
                rows={rateRows.map((r) => [lineName(r.line), r.approvals, r.straightThrough, csvPercent(rate(r.straightThrough, r.approvals)), r.auditSampled])} />} />
            <CardBody>
              <DataTable caption="Straight-through rate by line" captionHidden rowKey={(r) => r.line ?? 'all'} rows={allRates?.approvals ? rateRows : []}
                empty={<EmptyState title="No approvals in this period" compact icon="check-circle" />} columns={stpCols} />
            </CardBody>
          </Card>
        </div>
        <Card>
          <CardHeader title="Top rejection reasons" icon="gavel" level={3} subtitle="Reason codes and policy clauses on rejections in this period."
            actions={<CsvExportButton filename={`claims-rejection-reasons-${tag}`} disabled={a.reasons.length === 0}
              headers={['Reason code', 'Reason', 'Clause', 'Rejections', 'Claimed (INR)']}
              rows={a.reasons.map((r) => [r.reasonCode, reasonLabel(r.reasonCode), r.clause ?? '', r.count, rupees(r.claimedPaise)])} />} />
          <CardBody>
            <DataTable caption="Top rejection reasons" captionHidden rowKey={(r) => `${r.reasonCode}-${r.clause ?? ''}`} rows={a.reasons}
              empty={<EmptyState title="No rejections in this period" compact icon="check-circle" />} columns={reasonCols} />
          </CardBody>
        </Card>
      </Section>

      <Section title="Leakage" id="an-leakage">
        <Card>
          <CardHeader title="Claimed, approved and paid" icon="rupee" level={3} subtitle="Claims with a final decision in this period, using each claim's latest decision."
            actions={<CsvExportButton filename={`claims-leakage-${tag}`} disabled={!(allMoney?.claims)}
              headers={['Line', 'Claims decided', 'Claimed (INR)', 'Approved (INR)', 'Paid (INR)', 'Deductions (INR)']}
              rows={moneyRows.map((r) => [lineName(r.line), r.claims, rupees(r.claimedPaise), rupees(r.approvedPaise), rupees(r.paidPaise), rupees(r.deductionPaise)])} />} />
          <CardBody>
            <DataTable caption="Claimed, approved and paid by line" captionHidden rowKey={(r) => r.line ?? 'all'} rows={allMoney?.claims ? moneyRows : []}
              empty={<EmptyState title="No claims decided in this period" compact icon="rupee" />} columns={moneyCols} />
          </CardBody>
        </Card>
        <div className="an-pair">
          <Card>
            <CardHeader title="Deductions by reason" icon="receipt" level={3} subtitle="Bill and estimate lines paid below the claimed amount."
              actions={<CsvExportButton filename={`claims-deductions-${tag}`} disabled={a.leakage.deductions.length === 0}
                headers={['Reason code', 'Reason', 'Clauses', 'Bill lines', 'Claims', 'Deducted (INR)']}
                rows={a.leakage.deductions.map((r) => [r.reasonCode, reasonLabel(r.reasonCode), r.clauses ?? '', r.lines, r.claims, rupees(r.deductionPaise)])} />} />
            <CardBody>
              <DataTable caption="Deductions by reason" captionHidden rowKey={(r) => r.reasonCode} rows={a.leakage.deductions}
                empty={<EmptyState title="No deductions in this period" compact icon="check-circle" />} columns={dedCols} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Other money out" icon="alert" level={3} subtitle="Interest for late payment, unreconciled payments and confirmed fraud."
              actions={<CsvExportButton filename={`claims-money-out-${tag}`}
                headers={['Measure', 'Count', 'Amount (INR)']}
                rows={[
                  ['Delay interest paid', extras.interestPayments, rupees(extras.interestPaise)],
                  ['Open reconciliation breaks', extras.openBreaks, rupees(extras.openBreakPaise)],
                  ['Fraud alerts confirmed', extras.fraudConfirmed, ''],
                  ['Claimed on confirmed fraud claims', extras.fraudClaims, rupees(extras.fraudClaimedPaise)],
                ]} />} />
            <CardBody>
              <MixRows label="Other money out" items={[
                { label: <span>Delay interest paid<span className="ops-rows__meta pg-small pg-muted">{extras.interestPayments} {extras.interestPayments === 1 ? 'payment' : 'payments'} in this period</span></span>, figure: <Amount paise={extras.interestPaise} /> },
                { label: <span>Open reconciliation breaks<span className="ops-rows__meta pg-small pg-muted">{extras.openBreaks} open now</span></span>, figure: <Amount paise={extras.openBreakPaise} /> },
                { label: <span>Fraud confirmed<span className="ops-rows__meta pg-small pg-muted">{extras.fraudConfirmed} {extras.fraudConfirmed === 1 ? 'alert' : 'alerts'} on {extras.fraudClaims} {extras.fraudClaims === 1 ? 'claim' : 'claims'}, amount claimed</span></span>, figure: <Amount paise={extras.fraudClaimedPaise} /> },
              ]} />
            </CardBody>
          </Card>
        </div>
      </Section>

      <Section title="Bottlenecks" id="an-bottlenecks" actions={
        <CsvExportButton filename={`claims-stage-times-${tag}`} disabled={a.stages.length === 0}
          headers={['Status', 'Stays ended', 'Average (h)', 'Median (h)', 'In status now', 'Median wait now (h)', 'Slowest']}
          rows={a.stages.map((s) => [stageName(s), s.stays, csvHours(s.avgH), csvHours(s.medianH), s.openNow, csvHours(s.openMedianH), s === slow ? 'Yes' : ''])}>Export stage times</CsvExportButton>
      }>
        <div className="an-pair">
          <Card><CardBody>
            {stageBars.length ? (
              <BarChart title="Median time in each status" description={slow ? `Slowest: ${stageName(slow)}, median ${formatHours(slow.medianH ?? slow.avgH)}` : `Stays that ended in the ${periodText}`}
                data={stageBars} format="minutes" highlight={slow ? stageName(slow) : undefined} categoryLabel="Status" valueLabel="Median" headingLevel={3} />
            ) : <EmptyState title="No status changes in this period" compact icon="chart" />}
          </CardBody></Card>
          <Card>
            <CardHeader title="Time in each status" icon="activity" level={3} subtitle="Completed stays that ended in this period, and claims waiting in each status now." />
            <CardBody>
              <DataTable caption="Time in each status" captionHidden dense rowKey={(s) => s.status} rows={a.stages}
                empty={<EmptyState title="No claims in the pipeline" compact icon="check-circle" />} columns={stageCols} />
            </CardBody>
          </Card>
        </div>
      </Section>
      <p className="ops-note">Figures as of {new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(at)}. Hours count calendar time, including time paused for documents.</p>
    </div>
  );
}
