// O3 · Adjudication — claims in validation and assessment, each with its latest assessment and line grid.
import type { Metadata } from 'next';
import Link from 'next/link';
import { storedText } from '@/i18n';
import { clockOffsetMs } from '@/server/clock';
import { billCategoryLabel } from '@/server/domain/claims/bill-lines';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { CLAIM_STATUS_LABELS } from '@/server/core/types';
import { opsAdjudication } from '@/server/read/ops';
import { opsClaimMix } from '@/server/read/ops-overview';
import {
  Amount, BarChart, Badge, Card, CardBody, CardHeader, ClaimStatusChip, Donut, EmptyState, LineItemTable, PageHeader, PromiseClock, StatTile, StatusChip,
} from '@/ui';
import { CLAIM_TYPE_LABELS, LANE_LABELS, slaLabel, titleCase } from '../labels';
import { MixRows, tally } from '../parts';
import { AdjudicateForm } from './AdjudicateForm';
import { billView, type BillView } from '@/server/domain/claims/bill-entry';
import { BillLinesBody, BillLinesStatus } from '../claims/[claimNo]/ClaimExtras';

export const metadata: Metadata = { title: 'Adjudication' };
export const dynamic = 'force-dynamic';

export default async function OpsAdjudicationPage() {
  const actor = await requirePageRole('ops', 'claims_processor', 'senior_processor', 'claims_manager', 'medical_officer', 'motor_assessor');
  const canEditBill = actor.roles.some((r) => ['claims_processor', 'senior_processor', 'claims_manager', 'medical_officer'].includes(r));
  const { claims, offsetMs, mix, bills } = await read(async (db, at) => {
    const [claims, offsetMs, mix] = await Promise.all([opsAdjudication(db, actor, at), clockOffsetMs(), opsClaimMix(db, actor, at)]);
    const views = await Promise.all(claims.filter((c) => c.line === 'health').map((c) => billView(db, c.claimNo)));
    const bills = new Map<string, BillView>(views.filter((v): v is BillView => Boolean(v?.claimNo)).map((v) => [v.claimNo as string, v]));
    return { claims, offsetMs, mix, bills };
  });
  const missingLines = [...bills.values()].filter((b) => !b.breakup?.lines.length).length;
  const flagged = claims.reduce((n, c) => n + c.flaggedLines, 0);
  const awaitingAssessment = claims.filter((c) => !c.lines.length).length;
  const queuePaise = claims.reduce((n, c) => n + (c.claimedPaise ?? 0), 0);
  const statusData = tally(claims, (c) => c.status).map((s) => ({ label: CLAIM_STATUS_LABELS[s.key as keyof typeof CLAIM_STATUS_LABELS] ?? titleCase(s.key), value: s.count }));
  const laneSegments = tally(claims, (c) => c.lane ?? 'unassigned').map((l) => ({ label: LANE_LABELS[l.key] ?? titleCase(l.key), value: l.count }));
  const typeRows = tally(claims, (c) => c.type).map((t) => ({ label: CLAIM_TYPE_LABELS[t.key as keyof typeof CLAIM_TYPE_LABELS] ?? titleCase(t.key), figure: t.count }));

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
        <StatTile label="Claimed in queue" value={<Amount paise={queuePaise} />} icon="bank" />
        <StatTile label="Breached across scope" value={mix.breached} tone={mix.breached ? 'critical' : 'good'} icon="alert" hint={`${mix.atRisk} at risk`} />
      </div>
      <div className="ops-split">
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
                <AdjudicateForm claimNo={c.claimNo} suggestedRupees={(((c.totalPayablePaise ?? c.claimedPaise) ?? 0) / 100).toString()} />
              </CardBody>
            </Card>
          ))}
        </div>
      ) : (
        <Card><CardBody><EmptyState title="Nothing awaiting assessment" body="Claims move here once they reach validation or assessment." icon="check-circle" compact /></CardBody></Card>
      )}
        <div className="ops-side">
          <Card><CardBody>
            {statusData.length
              ? <BarChart title="Queue by status" data={statusData} categoryLabel="Status" valueLabel="Claims" />
              : <EmptyState title="Queue is clear" compact icon="check-circle" />}
          </CardBody></Card>
          <Card><CardBody>
            {laneSegments.length
              ? <Donut title="Queue by lane" segments={laneSegments} centerLabel="Claims" />
              : <EmptyState title="No lanes assigned" compact icon="chart" />}
          </CardBody></Card>
          <Card>
            <CardHeader title="Claim types in queue" icon="list" />
            <CardBody>
              {typeRows.length ? <MixRows items={typeRows} label="Claim types in queue" /> : <EmptyState title="Nothing in queue" compact icon="list" />}
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
