// P2 Pre-authorisation desk (hospital_desk, tpa): cashless pre-auth requests with the 1-hour decision clock,
// diagnosis / procedure / estimate and approved amount. Tabs for enhancement and discharge requests. Read-only.
import type { Metadata } from 'next';
import { formatDateTime, getLocale } from '@/i18n';
import { clockOffsetMs } from '@/server/clock';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { hospitalPreauth, type PreauthRequest } from '@/server/read/partner';
import { hospitalStats } from '@/server/read/partner-overview';
import {
  Amount, Card, CardBody, CardHeader, DataTable, EmptyState, PageHeader, PromiseClock, StatTile, StatusChip, Tabs,
  type DataTableColumn, type StatusTone,
} from '@/ui';
import { HelpCard, HospitalInsights, HospitalKpis } from '../_components/blocks';
import { AnswerQueryForm, EnhancementForm } from './PreauthForms';

export const metadata: Metadata = { title: 'Pre-authorisation' };
export const dynamic = 'force-dynamic';

const TONE: Record<string, StatusTone> = {
  approved: 'good', requested: 'info', referred: 'warning', queried: 'warning', denial_recommended: 'critical', withdrawn: 'neutral',
};
const STATUS_LABEL: Record<string, string> = {
  approved: 'Approved', requested: 'Awaiting decision', referred: 'Referred', queried: 'Query raised',
  denial_recommended: 'Denial recommended', withdrawn: 'Withdrawn',
};
const TABS = [
  { id: 'initial', label: 'Initial requests' },
  { id: 'enhancement', label: 'Enhancement' },
  { id: 'discharge', label: 'Discharge' },
] as const;

export default async function PreauthPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const [{ tab }, actor, locale] = await Promise.all([searchParams, requirePageRole('partner', 'hospital_desk', 'tpa'), getLocale()]);
  const { data, offsetMs, stats } = await read(async (db) => {
    const [data, offsetMs, stats] = await Promise.all([hospitalPreauth(db, actor), clockOffsetMs(), hospitalStats(db, actor)]);
    return { data, offsetMs, stats };
  });
  const current = TABS.some((t) => t.id === tab) ? (tab as 'initial' | 'enhancement' | 'discharge') : 'initial';
  const rows = data[current];
  const awaiting = data.initial.filter((r) => r.status === 'requested').length;
  const approved = data.initial.filter((r) => r.status === 'approved').length;
  const openQueries = [...data.initial, ...data.enhancement, ...data.discharge]
    .filter((r) => r.status === 'queried')
    .map((r) => ({ requestNo: r.requestNo, patient: r.patient, claimNo: r.claimNo }));
  const approvedAdmissions = data.initial
    .filter((r) => r.status === 'approved' && r.claimNo)
    .map((r) => ({ claimNo: r.claimNo as string, patient: r.patient }));

  const columns: DataTableColumn<PreauthRequest>[] = [
    { key: 'requestNo', header: 'Request', rowHeader: true, render: (r) => <span className="pg-num">{r.requestNo}</span> },
    { key: 'patient', header: 'Patient', render: (r) => r.patient ?? '—' },
    {
      key: 'clinical', header: 'Diagnosis / procedure',
      render: (r) => (
        <span className="pg-stack pg-stack--tight">
          <span>{r.diagnosis}</span>
          <span className="pg-small pg-muted">{[r.procedureName, r.roomCategory ? `${r.roomCategory} room` : null, r.expectedDays ? `${r.expectedDays} days` : null].filter(Boolean).join(' · ') || '—'}</span>
        </span>
      ),
    },
    { key: 'estimate', header: 'Estimate', align: 'end', render: (r) => <Amount paise={r.estimatePaise} locale={locale} /> },
    { key: 'approved', header: 'Approved', align: 'end', render: (r) => (r.approvedPaise != null ? <Amount paise={r.approvedPaise} locale={locale} variant="payable" /> : <span className="pg-muted">—</span>) },
    { key: 'status', header: 'Status', render: (r) => <StatusChip tone={TONE[r.status] ?? 'neutral'} size="sm">{STATUS_LABEL[r.status] ?? r.status}</StatusChip> },
    {
      key: 'clock', header: 'Decision clock',
      render: (r) => (r.status === 'requested'
        ? <PromiseClock startedAt={r.requestedAt} dueAt={r.dueAt} label="1-hour pre-auth decision" compact serverNowOffsetMs={offsetMs} locale={locale} />
        : <span className="pg-small pg-muted">{r.decidedAt ? formatDateTime(r.decidedAt, locale) : '—'}</span>),
    },
  ];

  return (
    <div className="pg">
      <PageHeader title="Pre-authorisation desk" subtitle={actor.partnerName ?? undefined} />

      <div className="pp-kpis">
        <StatTile label="Awaiting decision" value={String(awaiting)} tone={awaiting ? 'warning' : 'neutral'} icon="clock" hint="Initial requests inside the 1-hour promise" />
        <StatTile label="Approved today" value={String(approved)} tone="good" icon="check-circle" />
        <StatTile label="Total initial requests" value={String(data.initial.length)} icon="heart-pulse" />
        <HospitalKpis stats={stats} locale={locale} />
      </div>

      <div className="pp-layout pg-flow">
        <div className="pp-main">

      <Tabs label="Pre-authorisation sections" current={current}
        items={TABS.map((t) => ({ id: t.id, href: `/p/preauth?tab=${t.id}`, label: t.label, count: data[t.id].length }))} />

      <Card><CardBody>
        <DataTable caption={`Pre-authorisation: ${TABS.find((t) => t.id === current)!.label}`} captionHidden
          rowKey={(r) => r.requestNo} rows={rows} columns={columns}
          empty={current === 'initial'
            ? <EmptyState title="No pre-authorisation requests" body="Cashless requests from your desk will appear here with their 1-hour clock." icon="heart-pulse" compact />
            : <EmptyState title={`No ${current} requests`} body="Requests from your desk will appear here." icon="inbox" compact />} />
      </CardBody></Card>

      <div className="pp-insights">
        {openQueries.length ? (
          <Card>
            <CardHeader title="Answer a query" subtitle="A medical officer asked for more on these requests. Reply to restart the clock." icon="message" level={3} />
            <CardBody><AnswerQueryForm queries={openQueries} /></CardBody>
          </Card>
        ) : null}
        {approvedAdmissions.length ? (
          <Card>
            <CardHeader title="Request an enhancement" subtitle="If treatment changed on an approved admission, ask for extra authorisation." icon="plus" level={3} />
            <CardBody><EnhancementForm admissions={approvedAdmissions} /></CardBody>
          </Card>
        ) : null}
      </div>
        </div>
        <aside className="pp-side">
          <HospitalInsights stats={stats} locale={locale} />
          <HelpCard role="hospital" locale={locale} />
        </aside>
      </div>
    </div>
  );
}
