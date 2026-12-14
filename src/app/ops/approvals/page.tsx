// O5 · Approvals: work that needs a second person. Claim recommendations above a subordinate's authority wait for a
// manager or the committee, each with a before/after so the approver sees exactly what changes. Admin changes
// (configuration and role grants) wait for the operations manager, who is the admin's checker.
import type { Metadata } from 'next';
import Link from 'next/link';
import { read } from '@/server/command';
import { ROLE_LABELS } from '@/server/core/types';
import type { ConfigKind } from '@/server/config';
import { requirePageRole } from '@/server/portal';
import { opsApprovals } from '@/server/read/ops';
import { adminApprovalsFor } from '@/server/read/admin-approvals';
import { formatDateTime } from '@/i18n';
import { Amount, Badge, Card, CardBody, CardHeader, EmptyState, MakerCheckerDiff, PageHeader, StatusChip } from '@/ui';
import { RECO_STATUS_LABELS, RECOMMENDATION_LABELS, titleCase } from '../labels';
import { AdminDecisionForm, CommitteeDecideForm, DecideAboveLimitForm, ManagerReviewForm } from './ApprovalForms';

export const metadata: Metadata = { title: 'Approvals' };
export const dynamic = 'force-dynamic';

const CONFIG_KIND_LABELS: Record<ConfigKind, string> = {
  rule_set: 'Rule set', threshold: 'Threshold', template: 'Message template', checklist: 'Document checklist', offer: 'Retention offer',
  sla: 'Service clock', reason_codes: 'Reason codes', authority_matrix: 'Approval limits', feature_flag: 'Feature switch', branding: 'Branding',
  cadence: 'Reminder schedule',
};

export default async function OpsApprovalsPage() {
  const actor = await requirePageRole('ops', 'claims_manager', 'review_committee', 'senior_processor');
  const { rows, committee, admin } = await read(async (db, at) => {
    const [rows, committee, admin] = await Promise.all([
      opsApprovals(db, actor, at),
      db.query<{ id: string; name: string }>(
        `select u.id, u.display_name as name from insure.users u
           join insure.role_assignments r on r.user_id = u.id and r.role = 'review_committee' and r.status = 'active'
          where u.active and u.id <> $1 order by u.display_name`, [actor.id]),
      adminApprovalsFor(db, actor),
    ]);
    return { rows, committee, admin };
  });
  const canDecideAbove = actor.roles.some((r) => ['senior_processor', 'claims_manager', 'review_committee'].includes(r));
  const isManager = actor.roles.includes('claims_manager');
  const isCommittee = actor.roles.includes('review_committee');
  const adminCount = admin.configs.length + admin.roles.length + admin.imports.length;

  return (
    <div className="pg">
      <PageHeader
        title="Approvals"
        subtitle={isManager ? 'Work that needs a second person: claim recommendations and admin changes.' : "Recommendations above a subordinate's authority limit, awaiting a manager or the committee."}
        meta={[<span key="n"><Badge tone="outline">{rows.length + adminCount} pending</Badge></span>]}
      />

      {isManager ? (
        <section className="pg-stack" aria-labelledby="admin-changes">
          <h2 id="admin-changes" className="pg-section-title">Admin changes</h2>
          {adminCount ? (
            <>
              {admin.configs.map((c) => (
                <Card key={c.id}>
                  <CardHeader
                    title={`${CONFIG_KIND_LABELS[c.kind] ?? titleCase(c.kind)}: ${titleCase(c.key)}`}
                    subtitle={`Version ${c.version} · by ${c.author} · ${formatDateTime(c.createdAt)}`}
                    actions={c.emergency ? <StatusChip tone="warning" size="sm">Emergency</StatusChip> : null}
                    level={3}
                  />
                  <CardBody className="pg-stack">
                    {c.reason ? <p>{c.reason}</p> : null}
                    {c.testSummary ? <p className="pg-small pg-muted">Test: {c.testSummary}</p> : null}
                    <AdminDecisionForm id={c.id} kind="config" />
                  </CardBody>
                </Card>
              ))}
              {admin.imports.map((b) => (
                <Card key={b.batchNo}>
                  <CardHeader
                    title={`Policyholder import ${b.batchNo}`}
                    subtitle={`${b.fileName} · by ${b.uploadedBy} · ${formatDateTime(b.uploadedAt)}`}
                    level={3}
                  />
                  <CardBody className="pg-stack">
                    <p>
                      {b.readyCount} of {b.rowCount} rows are ready. Approving creates their customers, policies and sign-in accounts, and sends each a welcome message.
                      {b.errorCount ? ` ${b.errorCount} rows have problems and will be left out.` : ''}
                    </p>
                    <p className="pg-small pg-muted">{b.fromCore ? 'Every ready row was checked against the core policy system.' : 'The core policy system was not connected, so the rows come from the file only.'}</p>
                    <AdminDecisionForm id={b.batchNo} kind="import" />
                  </CardBody>
                </Card>
              ))}
              {admin.roles.map((r) => (
                <Card key={r.id}>
                  <CardHeader
                    title={`${ROLE_LABELS[r.role] ?? titleCase(r.role)} for ${r.person}`}
                    subtitle={`Granted by ${r.proposedBy} · ${formatDateTime(r.proposedAt)}${r.expiresAt ? ` · ends ${formatDateTime(r.expiresAt)}` : ''}`}
                    level={3}
                  />
                  <CardBody className="pg-stack">
                    {r.personTitle ? <p className="pg-small pg-muted">{r.personTitle}</p> : null}
                    <AdminDecisionForm id={r.id} kind="role" />
                  </CardBody>
                </Card>
              ))}
            </>
          ) : (
            <Card><CardBody><EmptyState title="No admin changes waiting" body="Configuration changes, role grants and policyholder imports made by the admin come here for your approval." icon="check-circle" compact /></CardBody></Card>
          )}
        </section>
      ) : null}

      <section className="pg-stack" aria-labelledby="claim-recommendations">
        {isManager ? <h2 id="claim-recommendations" className="pg-section-title">Claim recommendations</h2> : null}
        {rows.length ? rows.map((r) => {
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
                  requirement="A manager or the committee must approve this, not the recommender."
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
        }) : (
          <Card><CardBody><EmptyState title="Nothing awaiting approval" body="Recommendations above a subordinate's limit queue here for a second pair of eyes." icon="check-circle" compact /></CardBody></Card>
        )}
      </section>
    </div>
  );
}
