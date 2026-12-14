// P2 Pre-authorisation desk (hospital_desk, tpa): raise a cashless request for a patient by the number on their
// card, then follow each request with its 1-hour decision clock, diagnosis / procedure / estimate and approved
// amount. A tab for enhancement requests; discharge requests live on /p/discharge. Queries (on any request kind) and
// enhancements are answered from here. A denial the medical officer only recommended reads as under review; the
// hospital sees "Not approved" once a claims manager has confirmed it (hospitalPreauth derives 'not_approved').
import type { Metadata } from 'next';
import { formatDateTime, getLocale } from '@/i18n';
import { clockOffsetMs } from '@/server/clock';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { hospitalPreauth, type PreauthRequest } from '@/server/read/partner';
import {
  Amount, Card, CardBody, CardHeader, DataTable, EmptyState, PageHeader, PromiseClock, StatusChip, Tabs,
  type DataTableColumn, type StatusTone,
} from '@/ui';
import { AnswerQueryForm, EnhancementForm, NewPreauthCard } from './PreauthForms';
import { roomLabel } from './rooms';

export const metadata: Metadata = { title: 'Pre-authorisation' };
export const dynamic = 'force-dynamic';

const TONE: Record<string, StatusTone> = {
  approved: 'good', requested: 'info', referred: 'warning', queried: 'warning', denial_recommended: 'info', not_approved: 'warning', withdrawn: 'neutral',
};
const STATUS_LABEL: Record<string, string> = {
  approved: 'Approved', requested: 'Awaiting decision', referred: 'With a medical officer', queried: 'Query raised',
  denial_recommended: 'Under review', not_approved: 'Not approved', withdrawn: 'Withdrawn',
};
const TABS = [
  { id: 'initial', label: 'Initial requests' },
  { id: 'enhancement', label: 'Enhancement' },
] as const;

export default async function PreauthPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const [{ tab }, actor, locale] = await Promise.all([searchParams, requirePageRole('partner', 'hospital_desk', 'tpa'), getLocale()]);
  const { data, offsetMs } = await read(async (db) => {
    const [data, offsetMs] = await Promise.all([hospitalPreauth(db, actor), clockOffsetMs()]);
    return { data, offsetMs };
  });
  const current = TABS.some((t) => t.id === tab) ? (tab as 'initial' | 'enhancement') : 'initial';
  const rows = data[current];
  const pending = (status: string) => status === 'requested' || status === 'referred';
  const openQueries = [...data.initial, ...data.enhancement, ...data.discharge]
    .filter((r) => r.status === 'queried')
    .map((r) => ({ requestNo: r.requestNo, patient: r.patient, claimNo: r.claimNo, question: r.note }));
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
          <span className="pg-small pg-muted">{[r.procedureName, roomLabel(r.roomCategory), r.expectedDays ? `${r.expectedDays} day${r.expectedDays === 1 ? '' : 's'}` : null].filter(Boolean).join(' · ') || '—'}</span>
        </span>
      ),
    },
    { key: 'estimate', header: 'Estimate', align: 'end', render: (r) => <Amount paise={r.estimatePaise} locale={locale} /> },
    { key: 'approved', header: 'Approved', align: 'end', render: (r) => (r.approvedPaise != null ? <Amount paise={r.approvedPaise} locale={locale} variant="payable" /> : <span className="pg-muted">—</span>) },
    { key: 'status', header: 'Status', render: (r) => <StatusChip tone={TONE[r.status] ?? 'neutral'} size="sm">{STATUS_LABEL[r.status] ?? r.status}</StatusChip> },
    {
      key: 'clock', header: 'Decision clock',
      render: (r) => (pending(r.status)
        ? <PromiseClock startedAt={r.requestedAt} dueAt={r.dueAt} label="1-hour pre-auth decision" compact serverNowOffsetMs={offsetMs} locale={locale} />
        : r.status === 'denial_recommended' || r.status === 'queried'
          ? <span className="pg-small pg-muted">{r.status === 'queried' ? 'Waiting for your answer' : 'With the insurer'}</span>
          : <span className="pg-small pg-muted">{r.decidedAt ? formatDateTime(r.decidedAt, locale) : '—'}</span>),
    },
  ];

  return (
    <div className="pg">
      <PageHeader title="Pre-authorisation desk" subtitle={actor.partnerName ?? undefined} />

      <div className="pp-layout pp-layout--single">
        <div className="pp-main">

      <Card>
        <CardHeader title="Raise a cashless request" subtitle="Find the patient from their card, then send the diagnosis, treatment plan and estimate. Package cases inside the rules are authorised at once." icon="heart-pulse" level={2} />
        <CardBody><NewPreauthCard /></CardBody>
      </Card>

      <Tabs label="Pre-authorisation sections" current={current}
        items={TABS.map((t) => ({ id: t.id, href: `/p/preauth?tab=${t.id}`, label: t.label, count: data[t.id].length }))} />

      <Card><CardBody>
        <DataTable caption={`Pre-authorisation: ${TABS.find((t) => t.id === current)!.label}`} captionHidden
          rowKey={(r) => r.requestNo} rows={rows} columns={columns}
          empty={current === 'initial'
            ? <EmptyState title="No pre-authorisation requests" body="Cashless requests from your desk will appear here with their 1-hour clock." icon="heart-pulse" compact />
            : <EmptyState title="No enhancement requests" body="Enhancement requests from your desk will appear here." icon="inbox" compact />} />
      </CardBody></Card>

      <div className="pp-insights">
        {/* Always rendered, so the confirmation stays on screen after the last open query is answered. */}
        <Card>
          <CardHeader title="Answer a query" subtitle="When a medical officer asks for more on a request, reply here to restart the clock." icon="message" level={3} />
          <CardBody><AnswerQueryForm queries={openQueries} /></CardBody>
        </Card>
        {approvedAdmissions.length ? (
          <Card>
            <CardHeader title="Request an enhancement" subtitle="If treatment changed on an approved admission, ask for extra authorisation." icon="plus" level={3} />
            <CardBody><EnhancementForm admissions={approvedAdmissions} /></CardBody>
          </Card>
        ) : null}
      </div>
        </div>
      </div>
    </div>
  );
}
