// O7 · Medical officer — the cashless pre-authorisation queue with its 1h/3h countdown, diagnosis and estimate.
import type { Metadata } from 'next';
import Link from 'next/link';
import { clockOffsetMs } from '@/server/clock';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { opsPreauthQueue } from '@/server/read/ops';
import { Amount, Badge, Card, CardBody, CardHeader, EmptyState, KeyValueList, PageHeader, PromiseClock, StatusChip } from '@/ui';
import { PREAUTH_STATUS_LABELS, titleCase } from '../labels';
import { MoDecideForm } from './MoDecideForm';

export const metadata: Metadata = { title: 'Medical officer' };
export const dynamic = 'force-dynamic';

const STATUS_TONE: Record<string, 'good' | 'warning' | 'critical' | 'info' | 'neutral'> = {
  requested: 'warning', queried: 'warning', approved: 'good', referred: 'info', denial_recommended: 'critical', withdrawn: 'neutral',
};

export default async function OpsMedicalPage() {
  const actor = await requirePageRole('ops', 'medical_officer');
  const { rows, offsetMs } = await read(async (db) => ({
    rows: await opsPreauthQueue(db),
    offsetMs: await clockOffsetMs(),
  }));
  const pending = rows.filter((r) => r.status === 'requested' || r.status === 'queried');

  return (
    <div className="pg">
      <PageHeader
        title="Medical officer"
        subtitle="Cashless pre-authorisation requests. The countdown is the regulatory promise to the hospital."
        meta={[<span key="n"><Badge tone="outline">{pending.length} awaiting decision</Badge></span>]}
      />
      {rows.length ? (
        <div className="pg-stack">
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
                  {(r.status === 'requested' || r.status === 'queried')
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
      <p className="pg-sample">Synthetic demo data · diagnoses and amounts are invented for the demo.</p>
    </div>
  );
}
