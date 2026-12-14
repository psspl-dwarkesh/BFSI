// O3 · Adjudication — claims in validation and assessment, each with its latest assessment and line grid.
import type { Metadata } from 'next';
import Link from 'next/link';
import { storedText } from '@/i18n';
import { clockOffsetMs } from '@/server/clock';
import { billCategoryLabel } from '@/server/domain/claims/bill-lines';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { opsAdjudication } from '@/server/read/ops';
import {
  Amount, Badge, Card, CardBody, CardHeader, ClaimStatusChip, EmptyState, LineItemTable, PageHeader, PromiseClock, StatTile, StatusChip,
} from '@/ui';
import { CLAIM_TYPE_LABELS, LANE_LABELS, slaLabel, titleCase } from '../labels';
import { AdjudicateForm } from './AdjudicateForm';
import { billView, type BillView } from '@/server/domain/claims/bill-entry';
import { BillLinesBody, BillLinesStatus } from '../claims/[claimNo]/ClaimExtras';

export const metadata: Metadata = { title: 'Adjudication' };
export const dynamic = 'force-dynamic';

export default async function OpsAdjudicationPage() {
  const actor = await requirePageRole('ops', 'claims_processor', 'senior_processor', 'claims_manager', 'medical_officer', 'motor_assessor');
  const canEditBill = actor.roles.some((r) => ['claims_processor', 'senior_processor', 'claims_manager', 'medical_officer'].includes(r));
  const { claims, offsetMs, bills } = await read(async (db, at) => {
    const [claims, offsetMs] = await Promise.all([opsAdjudication(db, actor, at), clockOffsetMs()]);
    const views = await Promise.all(claims.filter((c) => c.line === 'health').map((c) => billView(db, c.claimNo)));
    const bills = new Map<string, BillView>(views.filter((v): v is BillView => Boolean(v?.claimNo)).map((v) => [v.claimNo as string, v]));
    return { claims, offsetMs, bills };
  });
  const missingLines = [...bills.values()].filter((b) => !b.breakup?.lines.length).length;
  const flagged = claims.reduce((n, c) => n + c.flaggedLines, 0);
  const awaitingAssessment = claims.filter((c) => !c.lines.length).length;

  return (
    <div className="pg">
      <PageHeader
        title="Adjudication"
        subtitle="Claims in validation and assessment, earliest promise first. Open the line grid to review each adjudicated item."
        meta={[<span key="n"><Badge tone="outline">{claims.length} in queue</Badge></span>]}
      />
      <div className="ops-kpis">
        <StatTile label="In queue" value={claims.length} icon="scale" />
        <StatTile label="Awaiting an assessment" value={awaitingAssessment} tone={awaitingAssessment ? 'info' : 'neutral'} icon="clipboard" />
        <StatTile label="Lines flagged" value={flagged} tone={flagged ? 'warning' : 'neutral'} icon="flag" />
        <StatTile label="Health bills without lines" value={missingLines} tone={missingLines ? 'warning' : 'neutral'} icon="receipt" />
      </div>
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
                {bills.get(c.claimNo) ? (
                  <details className="pg-stack pg-stack--tight" open={!bills.get(c.claimNo)!.breakup?.lines.length}>
                    <summary><span className="pg-small">Bill lines</span> <BillLinesStatus view={bills.get(c.claimNo)!} /></summary>
                    <BillLinesBody claimNo={c.claimNo} view={bills.get(c.claimNo)!} canEdit={canEditBill} />
                  </details>
                ) : null}
                {c.lines.length ? (
                  <>
                    <p className="pg-small pg-muted">{c.assessmentAuthor ?? 'Assessment'} · {titleCase(c.assessmentKind)}</p>
                    <LineItemTable
                      caption={`Assessment lines for ${c.claimNo}`}
                      captionHidden
                      items={c.lines.map((l) => ({
                        id: l.id,
                        description: l.description,
                        category: l.reviewState === 'flagged' ? `${billCategoryLabel(l.category)} · flagged` : billCategoryLabel(l.category),
                        claimedPaise: l.claimedPaise,
                        payablePaise: l.payablePaise,
                        deductedPaise: l.deductionPaise,
                        reason: storedText(l.explanation) ?? (l.reasonCode ? titleCase(l.reasonCode) : undefined),
                        clause: l.clause ? { label: `Clause ${l.clause}` } : undefined,
                      }))}
                    />
                  </>
                ) : (
                  <p className="pg-muted pg-small">No assessment submitted yet. Awaiting an estimate or bill.</p>
                )}
                {c.status === 'documents_pending' ? (
                  <p className="pg-small pg-muted">Waiting for documents. Decide once they arrive and the claim is back in validation or assessment.</p>
                ) : (
                  <AdjudicateForm claimNo={c.claimNo} suggestedRupees={(((c.totalPayablePaise ?? c.claimedPaise) ?? 0) / 100).toString()} allowAdverse={c.status === 'under_assessment'} />
                )}
              </CardBody>
            </Card>
          ))}
        </div>
      ) : (
        <Card><CardBody><EmptyState title="Nothing awaiting assessment" body="Claims move here once they reach validation or assessment." icon="check-circle" compact /></CardBody></Card>
      )}
    </div>
  );
}
