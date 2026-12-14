// O7 · Medical officer — the cashless pre-authorisation queue with its 1h/3h countdown, diagnosis and estimate.
import type { Metadata } from 'next';
import Link from 'next/link';
import { clockOffsetMs } from '@/server/clock';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { opsPreauthQueue } from '@/server/read/ops';
import { opsPreauthMix } from '@/server/read/ops-overview';
import { Amount, BarChart, Badge, Card, CardBody, CardHeader, Donut, EmptyState, KeyValueList, PageHeader, PromiseClock, StatTile, StatusChip } from '@/ui';
import { PREAUTH_STATUS_LABELS, titleCase } from '../labels';
import { MoDecideForm } from './MoDecideForm';

export const metadata: Metadata = { title: 'Medical officer' };
export const dynamic = 'force-dynamic';

const STATUS_TONE: Record<string, 'good' | 'warning' | 'critical' | 'info' | 'neutral'> = {
  requested: 'warning', queried: 'warning', approved: 'good', referred: 'info', denial_recommended: 'critical', withdrawn: 'neutral',
};

export default async function OpsMedicalPage() {
  await requirePageRole('ops', 'medical_officer');
  const { rows, offsetMs, mix } = await read(async (db, at) => {
    const [rows, offsetMs, mix] = await Promise.all([opsPreauthQueue(db), clockOffsetMs(), opsPreauthMix(db, at)]);
    return { rows, offsetMs, mix };
  });
  const statusSegments = mix.byStatus.map((s) => ({ label: PREAUTH_STATUS_LABELS[s.status] ?? titleCase(s.status), value: s.count }));
  const hospitalData = mix.topHospitals.map((h) => ({ label: h.name, value: h.count }));
  const total = mix.byStatus.reduce((n, s) => n + s.count, 0);
  // Waiting on a medical officer: new requests and those the rules referred. A query waits on the hospital.
  const pending = rows.filter((r) => r.status === 'requested' || r.status === 'referred');

  return (
    <div className="pg">
      <PageHeader
        title="Medical officer"
        subtitle="Cashless pre-authorisation requests. The countdown is the regulatory promise to the hospital."
        meta={[<span key="n"><Badge tone="outline">{pending.length} awaiting decision</Badge></span>]}
      />
      <div className="ops-kpis">
        <StatTile label="Awaiting decision" value={pending.length} tone={pending.length ? 'warning' : 'neutral'} icon="heart-pulse" />
        <StatTile label="Past the response promise" value={mix.overdue} tone={mix.overdue ? 'critical' : 'good'} icon="clock" />
        <StatTile label="Escalated" value={mix.escalated} tone={mix.escalated ? 'warning' : 'neutral'} icon="flag" />
        <StatTile label="Estimate awaiting decision" value={<Amount paise={mix.pendingEstimatePaise} />} icon="rupee" />
        <StatTile label="Approved so far" value={<Amount paise={mix.approvedPaise} variant="payable" />} tone="good" icon="check-circle" hint={`${total} requests in total`} />
      </div>
      <div className="ops-charts">
        <Card><CardBody>
          {statusSegments.length
            ? <Donut title="Requests by status" segments={statusSegments} centerLabel="Requests" />
            : <EmptyState title="No requests yet" compact icon="chart" />}
        </CardBody></Card>
        <Card><CardBody>
          {hospitalData.length
            ? <BarChart title="Requests by hospital" description="Hospitals sending the most requests" data={hospitalData} categoryLabel="Hospital" valueLabel="Requests" />
            : <EmptyState title="No hospitals yet" compact icon="hospital" />}
        </CardBody></Card>
      </div>
      {rows.length ? (
        <div className="ops-cases">
          {rows.map((r) => (
            <Card key={r.requestNo}>
              <CardHeader
                title={<span className="pg-num">{r.requestNo}</span>}
                subtitle={`${r.hospitalName} · ${titleCase(r.kind)}${r.claimNo ? ` · claim ${r.claimNo}` : ''}`}
                actions={<StatusChip tone={STATUS_TONE[r.status] ?? 'neutral'} size="sm">{PREAUTH_STATUS_LABELS[r.status] ?? r.status}</StatusChip>}
                level={3}
              />
              <CardBody className="pg-stack">
                <div className="pg-cluster pg-cluster--between">
                  <KeyValueList
                    columns={2}
                    dense
                    items={[
                      { label: 'Diagnosis', value: r.diagnosis },
                      { label: 'Procedure', value: r.procedureName ?? '—' },
                      { label: 'Room', value: r.roomCategory ? titleCase(r.roomCategory) : '—' },
                      { label: 'Expected stay', value: r.expectedDays != null ? `${r.expectedDays} day${r.expectedDays === 1 ? '' : 's'}` : '—' },
                      { label: 'Estimate', value: <Amount paise={r.estimatePaise} strong /> },
                      { label: 'Approved', value: r.approvedPaise != null ? <Amount paise={r.approvedPaise} variant="payable" /> : '—' },
                    ]}
                  />
                  {(r.status === 'requested' || r.status === 'referred' || r.status === 'queried')
                    ? <PromiseClock label="Pre-auth response" startedAt={r.requestedAt} dueAt={r.dueAt} serverNowOffsetMs={offsetMs} />
                    : null}
                </div>
                {r.claimNo ? <Link href={`/ops/claims/${r.claimNo}`} className="pg-small">Open claim {r.claimNo}</Link> : null}
                {r.status === 'requested' || r.status === 'referred'
                  ? <MoDecideForm requestNo={r.requestNo} suggestedRupees={((r.approvedPaise ?? r.estimatePaise) / 100).toString()} />
                  : null}
              </CardBody>
            </Card>
          ))}
        </div>
      ) : (
        <Card><CardBody><EmptyState title="No pre-authorisation requests" body="Cashless requests from hospitals appear here with their response clock." icon="heart-pulse" compact /></CardBody></Card>
      )}
    </div>
  );
}
