// O3 · Adjudication — claims in validation and assessment, each with its latest assessment and line grid.
import type { Metadata } from 'next';
import Link from 'next/link';
import { clockOffsetMs } from '@/server/clock';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { opsAdjudication } from '@/server/read/ops';
import {
  Amount, Badge, Card, CardBody, CardHeader, ClaimStatusChip, EmptyState, LineItemTable, PageHeader, PromiseClock, StatusChip,
} from '@/ui';
import { CLAIM_TYPE_LABELS, LANE_LABELS, slaLabel, titleCase } from '../labels';
import { AdjudicateForm } from './AdjudicateForm';

export const metadata: Metadata = { title: 'Adjudication' };
export const dynamic = 'force-dynamic';

export default async function OpsAdjudicationPage() {
  const actor = await requirePageRole('ops', 'claims_processor', 'senior_processor', 'claims_manager', 'medical_officer', 'motor_assessor');
  const { claims, offsetMs } = await read(async (db, at) => ({
    claims: await opsAdjudication(db, actor, at),
    offsetMs: await clockOffsetMs(),
  }));

  return (
    <div className="pg">
      <PageHeader
        title="Adjudication"
        subtitle="Claims in validation and assessment, earliest promise first. Open the line grid to review each adjudicated item."
        meta={[<span key="n"><Badge tone="outline">{claims.length} in queue</Badge></span>]}
      />
      {claims.length ? (
        <div className="pg-stack">
          {claims.map((c) => (
            <Card key={c.claimNo}>
              <CardHeader
                title={<Link href={`/ops/claims/${c.claimNo}`} className="pg-num">{c.claimNo}</Link>}
                subtitle={`${c.holder} · ${c.line === 'health' ? 'Health' : 'Motor'} · ${CLAIM_TYPE_LABELS[c.type] ?? c.type}`}
                actions={<ClaimStatusChip status={c.status} audience="staff" size="sm" />}
                level={3}
              />
              <CardBody className="pg-stack">
                <div className="pg-cluster pg-cluster--between">
                  <div className="pg-cluster">
                    {c.lane ? <Badge tone="outline">{LANE_LABELS[c.lane] ?? c.lane}</Badge> : null}
                    {c.flaggedLines > 0 ? <StatusChip tone="warning" size="sm" icon="flag">{c.flaggedLines} line{c.flaggedLines === 1 ? '' : 's'} flagged</StatusChip> : null}
                    <span className="pg-small pg-muted">Claimed <Amount paise={c.claimedPaise} /></span>
                  </div>
                  {c.slaStartedAt && c.slaDueAt
                    ? <PromiseClock label={slaLabel(c.slaCode)} startedAt={c.slaStartedAt} dueAt={c.slaDueAt} pausedAt={c.slaPausedAt} serverNowOffsetMs={offsetMs} compact />
                    : null}
                </div>
                {c.lines.length ? (
                  <>
                    <p className="pg-small pg-muted">{c.assessmentAuthor ?? 'Assessment'} · {titleCase(c.assessmentKind)}</p>
                    <LineItemTable
                      caption={`Assessment lines for ${c.claimNo}`}
                      captionHidden
                      items={c.lines.map((l) => ({
                        id: l.id,
                        description: l.description,
                        category: l.reviewState === 'flagged' ? `${l.category} · flagged` : l.category,
                        claimedPaise: l.claimedPaise,
                        payablePaise: l.payablePaise,
                        deductedPaise: l.deductionPaise,
                        reason: l.explanation ?? (l.reasonCode ? titleCase(l.reasonCode) : undefined),
                        clause: l.clause ? { label: `Clause ${l.clause}` } : undefined,
                      }))}
                    />
                  </>
                ) : (
                  <p className="pg-muted pg-small">No assessment submitted yet — awaiting an estimate or bill.</p>
                )}
                <AdjudicateForm claimNo={c.claimNo} suggestedRupees={(((c.totalPayablePaise ?? c.claimedPaise) ?? 0) / 100).toString()} />
              </CardBody>
            </Card>
          ))}
        </div>
      ) : (
        <Card><CardBody><EmptyState title="Nothing awaiting assessment" body="Claims move here once they reach validation or assessment." icon="check-circle" compact /></CardBody></Card>
      )}
      <p className="pg-sample">Synthetic demo data · every name, number and amount is invented.</p>
    </div>
  );
}
