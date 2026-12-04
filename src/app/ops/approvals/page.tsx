// O5 · Approvals — recommendations above a subordinate's authority, awaiting a manager or the committee. Each
// shows a four-eyes before/after so the approver sees exactly what changes. Read-only (no decisions here).
import type { Metadata } from 'next';
import Link from 'next/link';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { opsApprovals } from '@/server/read/ops';
import { Amount, Badge, Card, CardBody, CardHeader, EmptyState, MakerCheckerDiff, PageHeader, StatusChip } from '@/ui';
import { RECO_STATUS_LABELS, RECOMMENDATION_LABELS, titleCase } from '../labels';
import { CommitteeDecideForm, DecideAboveLimitForm, ManagerReviewForm } from './ApprovalForms';

export const metadata: Metadata = { title: 'Approvals' };
export const dynamic = 'force-dynamic';

export default async function OpsApprovalsPage() {
  const actor = await requirePageRole('ops', 'claims_manager', 'review_committee', 'senior_processor');
  const { rows, committee } = await read(async (db, at) => ({
    rows: await opsApprovals(db, actor, at),
    committee: await db.query<{ id: string; name: string }>(
      `select u.id, u.display_name as name from insure.users u
         join insure.role_assignments r on r.user_id = u.id and r.role = 'review_committee' and r.status = 'active'
        where u.active and u.id <> $1 order by u.display_name`, [actor.id]),
  }));
  const canDecideAbove = actor.roles.some((r) => ['senior_processor', 'claims_manager', 'review_committee'].includes(r));
  const isManager = actor.roles.includes('claims_manager');
  const isCommittee = actor.roles.includes('review_committee');

  return (
    <div className="pg">
      <PageHeader
        title="Approvals"
        subtitle="Recommendations above a subordinate's authority limit, awaiting a manager or the committee."
        meta={[<span key="n"><Badge tone="outline">{rows.length} pending</Badge></span>]}
      />
      {rows.length ? (
        <div className="pg-stack">
          {rows.map((r) => {
            const currentPayable = r.assessmentPayablePaise ?? r.claimedPaise ?? 0;
            return (
              <Card key={r.id}>
                <CardHeader
                  title={<Link href={`/ops/claims/${r.claimNo}`} className="pg-num">{r.claimNo}</Link>}
                  subtitle={`${r.holder} · ${r.line === 'health' ? 'Health' : 'Motor'}`}
                  actions={<StatusChip tone={r.status === 'pending_committee' ? 'critical' : 'warning'} size="sm">{RECO_STATUS_LABELS[r.status] ?? r.status}</StatusChip>}
                  level={3}
                />
                <CardBody className="pg-stack">
                  <div className="pg-cluster">
                    <Badge tone="brand">{RECOMMENDATION_LABELS[r.kind] ?? titleCase(r.kind)}</Badge>
                    {r.reasonCode ? <Badge tone="outline">{titleCase(r.reasonCode)}</Badge> : null}
                    {r.clause ? <span className="pg-small pg-muted">Clause {r.clause}</span> : null}
                  </div>
                  <MakerCheckerDiff
                    title={`Recommended change · ${r.claimNo}`}
                    maker={{ name: r.recommendedBy, roleLabel: r.recommendedByRole ?? undefined, at: r.recommendedAt }}
                    checker={null}
                    requirement="A manager or the committee — not the recommender — must approve this."
                    rows={[
                      { field: 'Outcome', before: 'Under assessment', after: RECOMMENDATION_LABELS[r.kind] ?? titleCase(r.kind) },
                      { field: 'Payable', before: <Amount paise={currentPayable} />, after: <Amount paise={r.amountPaise} variant="payable" />, changed: currentPayable !== r.amountPaise },
                      { field: 'Claimed', before: <Amount paise={r.claimedPaise} />, after: <Amount paise={r.claimedPaise} />, changed: false },
                    ]}
                  />
                  {r.rationale ? <p className="pg-muted pg-small">{r.rationale}</p> : null}
                  {r.managerName ? <p className="pg-small pg-muted">Manager: {r.managerName}</p> : null}
                  {r.status === 'pending_manager' && r.kind === 'approve_above_limit' && canDecideAbove ? <DecideAboveLimitForm recommendationId={r.id} /> : null}
                  {r.status === 'pending_manager' && (r.kind === 'reject' || r.kind === 'reduce') && isManager ? <ManagerReviewForm recommendationId={r.id} /> : null}
                  {r.status === 'pending_committee' && isCommittee ? <CommitteeDecideForm recommendationId={r.id} members={committee} /> : null}
                </CardBody>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card><CardBody><EmptyState title="Nothing awaiting approval" body="Recommendations above a subordinate's limit queue here for a second pair of eyes." icon="check-circle" compact /></CardBody></Card>
      )}
      <p className="pg-sample">Synthetic demo data · every name, number and amount is invented.</p>
    </div>
  );
}
