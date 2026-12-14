// O5 · Approvals: work that needs a second person. Claim recommendations above a subordinate's authority wait for a
// manager or the committee, each with a before/after so the approver sees exactly what changes. Admin changes
// (configuration and role grants) wait for the operations manager, who is the admin's checker. Appeals wait for an
// independent approver (approve) or the committee (uphold), and cashless denials a medical officer recommended wait for
// a claims manager to confirm or return.
import type { Metadata } from 'next';
import Link from 'next/link';
import { read } from '@/server/command';
import { CLAIM_STATUS_LABELS, ROLE_LABELS } from '@/server/core/types';
import type { ConfigKind } from '@/server/config';
import { requirePageRole } from '@/server/portal';
import { opsApprovals, opsAppeals, opsCashlessDenials } from '@/server/read/ops';
import { adminApprovalsFor } from '@/server/read/admin-approvals';
import { formatDate, formatDateTime } from '@/i18n';
import { Amount, Badge, Card, CardBody, CardHeader, EmptyState, MakerCheckerDiff, PageHeader, StatusChip } from '@/ui';
import { PREAUTH_STATUS_LABELS, RECO_STATUS_LABELS, RECOMMENDATION_LABELS, titleCase } from '../labels';
import { AdminDecisionForm, AppealApproveForm, AppealUpholdForm, CashlessDenialForm, CommitteeDecideForm, DecideAboveLimitForm, ManagerReviewForm } from './ApprovalForms';

export const metadata: Metadata = { title: 'Approvals' };
export const dynamic = 'force-dynamic';

const CONFIG_KIND_LABELS: Record<ConfigKind, string> = {
  rule_set: 'Rule set', threshold: 'Threshold', template: 'Message template', checklist: 'Document checklist', offer: 'Retention offer',
  sla: 'Service clock', reason_codes: 'Reason codes', authority_matrix: 'Approval limits', feature_flag: 'Feature switch', branding: 'Branding',
  cadence: 'Reminder schedule',
};

export default async function OpsApprovalsPage() {
  const actor = await requirePageRole('ops', 'claims_manager', 'review_committee', 'senior_processor');
  const isManager = actor.roles.includes('claims_manager');
  const { rows, committee, admin, appeals, denials, nowMs } = await read(async (db, at) => {
    const [rows, committee, admin, appeals, denials] = await Promise.all([
      opsApprovals(db, actor, at),
      db.query<{ id: string; name: string }>(
        `select u.id, u.display_name as name from insure.users u
           join insure.role_assignments r on r.user_id = u.id and r.role = 'review_committee' and r.status = 'active'
          where u.active and u.id <> $1 order by u.display_name`, [actor.id]),
      adminApprovalsFor(db, actor),
      opsAppeals(db, actor, at),
      isManager ? opsCashlessDenials(db, actor, at) : Promise.resolve([]),
    ]);
    return { rows, committee, admin, appeals, denials, nowMs: at.getTime() };
  });
  const canDecideAbove = actor.roles.some((r) => ['senior_processor', 'claims_manager', 'review_committee'].includes(r));
  const isCommittee = actor.roles.includes('review_committee');
  const adminCount = admin.configs.length + admin.roles.length + admin.imports.length;

  return (
    <div className="pg">
      <PageHeader
        title="Approvals"
        subtitle={isManager ? 'Work that needs a second person: claim recommendations and admin changes.' : "Recommendations above a subordinate's authority limit, awaiting a manager or the committee."}
        meta={[<span key="n"><Badge tone="outline">{rows.length + adminCount + appeals.length + denials.length} pending</Badge></span>]}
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
                    {c.changes.length ? (
                      <MakerCheckerDiff
                        title={`What changes · ${c.changes.length} value${c.changes.length === 1 ? '' : 's'}`}
                        maker={{ name: c.author, at: c.createdAt }}
                        checker={null}
                        requirement="Compare each value with the one in force before you approve."
                        rows={c.changes.slice(0, 20).map((d) => ({ field: d.path, before: d.before, after: d.after, changed: true }))}
                      />
                    ) : <p className="pg-small pg-muted">No value differs from the version in force.</p>}
                    {c.changes.length > 20 ? <p className="pg-small pg-muted">{c.changes.length - 20} more changes are in the test report.</p> : null}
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
                  requirement={r.status === 'pending_committee' ? 'The review committee decides this, not the recommender.' : 'A manager or the committee must approve this, not the recommender.'}
                  rows={[
                    { field: 'Outcome', before: CLAIM_STATUS_LABELS[r.claimStatus] ?? titleCase(r.claimStatus), after: RECOMMENDATION_LABELS[r.kind] ?? titleCase(r.kind) },
                    { field: 'Payable', before: <Amount paise={currentPayable} />, after: <Amount paise={r.amountPaise} variant="payable" />, changed: currentPayable !== r.amountPaise },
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

      <section className="pg-stack" aria-labelledby="appeals">
        <h2 id="appeals" className="pg-section-title">Appeals</h2>
        {appeals.length ? appeals.map((a) => {
          const overdue = a.dueAt ? Date.parse(a.dueAt) < nowMs : false;
          return (
            <Card key={a.claimNo}>
              <CardHeader
                title={<Link href={`/ops/claims/${a.claimNo}`} className="pg-num">{a.claimNo}</Link>}
                subtitle={`${a.holder} · ${a.line === 'health' ? 'Health' : 'Motor'}${a.reviewer ? ` · with ${a.reviewer}` : ''}`}
                actions={a.dueAt ? <StatusChip tone={overdue ? 'critical' : 'info'} size="sm" icon="clock">{overdue ? 'Reply overdue' : `Reply by ${formatDate(a.dueAt)}`}</StatusChip> : null}
                level={3}
              />
              <CardBody className="pg-stack">
                <p className="pg-small">
                  {a.decisionNo ? <>Decision under appeal: <span className="pg-num">{a.decisionNo}</span> · {titleCase(a.decisionOutcome)}{a.decidedBy ? ` by ${a.decidedBy}` : ''}{a.decidedAt ? ` on ${formatDate(a.decidedAt)}` : ''}. </> : null}
                  Claimed <Amount paise={a.claimedPaise} />{a.payablePaise != null ? <> · assessed payable <Amount paise={a.payablePaise} /></> : null}
                </p>
                {a.grounds ? <p className="pg-small"><span className="pg-muted">Customer&rsquo;s grounds:</span> {a.grounds}</p> : null}
                {a.awaitingApproval ? (
                  <p className="pg-small pg-muted">An approval above the reviewer&rsquo;s limit is waiting in Claim recommendations above.</p>
                ) : (
                  <>
                    <AppealApproveForm claimNo={a.claimNo} suggestedRupees={(((a.payablePaise ?? a.claimedPaise) ?? 0) / 100).toString()} />
                    {isCommittee
                      ? <AppealUpholdForm claimNo={a.claimNo} members={committee} />
                      : <p className="pg-small pg-muted">Upholding the decision needs the review committee, with three members present.</p>}
                  </>
                )}
                <p className="pg-small pg-muted">Only someone who took no part in the original decision can decide the appeal.</p>
              </CardBody>
            </Card>
          );
        }) : (
          <Card><CardBody><EmptyState title="No appeals waiting" body="When a customer appeals a decision, the claim waits here for an independent reviewer." icon="check-circle" compact /></CardBody></Card>
        )}
      </section>

      {isManager ? (
        <section className="pg-stack" aria-labelledby="cashless-denials">
          <h2 id="cashless-denials" className="pg-section-title">Cashless denials</h2>
          {denials.length ? denials.map((d) => (
            <Card key={d.requestNo}>
              <CardHeader
                title={<span className="pg-num">{d.requestNo}</span>}
                subtitle={`${d.hospitalName} · ${titleCase(d.kind)} · ${d.holder}`}
                actions={<StatusChip tone="warning" size="sm">{PREAUTH_STATUS_LABELS.denial_recommended}</StatusChip>}
                level={3}
              />
              <CardBody className="pg-stack">
                <p className="pg-small">Claim <Link href={`/ops/claims/${d.claimNo}`} className="pg-num">{d.claimNo}</Link> · {d.diagnosis} · estimate <Amount paise={d.estimatePaise} /></p>
                {d.recommendation ? <p className="pg-small"><span className="pg-muted">Medical officer&rsquo;s recommendation{d.recommendedBy ? ` (${d.recommendedBy}${d.recommendedAt ? `, ${formatDateTime(d.recommendedAt)}` : ''})` : ''}:</span> {d.recommendation}</p> : null}
                {d.recommendedById === actor.id
                  ? <p className="pg-small pg-muted">You recommended this, so another claims manager decides it.</p>
                  : <CashlessDenialForm requestNo={d.requestNo} />}
                <p className="pg-small pg-muted">Not approving cashless is not a claim rejection. The patient can still pay and claim reimbursement.</p>
              </CardBody>
            </Card>
          )) : (
            <Card><CardBody><EmptyState title="No cashless denials waiting" body="A medical officer's recommendation to refuse cashless comes here for a claims manager." icon="check-circle" compact /></CardBody></Card>
          )}
        </section>
      ) : null}
    </div>
  );
}
