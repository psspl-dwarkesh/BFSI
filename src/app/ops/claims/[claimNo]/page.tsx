// O2 · Claim 360 — the whole case on one screen: header + promise clock, timeline, parties & cover, coverage
// sheet, documents, financials (ledger + adjudication + decision), fraud (role-gated), communications and
// related claims, bill lines (health) and the damage estimate with the cash offer (motor). Case actions and bill-line
// entry are role-gated; decisions are recorded in adjudication.
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { formatDate, formatDateTime, storedText } from '@/i18n';
import { billCategoryLabel } from '@/server/domain/claims/bill-lines';
import { CLAIM_STATUS_LABELS } from '@/server/core/types';
import { clockOffsetMs } from '@/server/clock';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { canRevealContact, maskEmail, maskMobile } from '@/server/policy';
import { opsClaim360, opsClaimDisputes } from '@/server/read/ops';
import { assignableStaffForClaim } from '@/server/read/people';
import { refLabel } from '@/server/read/decision-refs';
import {
  Alert, Amount, Badge, Card, CardBody, CardHeader, ClaimStatusChip, DataTable, EmptyState, KeyValueList, LineItemTable, MaskedField,
  Meter, PageHeader, PromiseClock, StatTile, StatusChip, Timeline, type DataTableColumn,
} from '@/ui';
import { AUTHORITY_LABELS, CHANNEL_LABELS, CLAIM_TYPE_LABELS, DOC_STATE_TONE, FRAUD_STATUS_LABELS, LANE_LABELS, slaLabel, titleCase } from '../../labels';
import { ResolveDisputeForm } from './ResolveDisputeForm';
import { CaseActions } from './CaseActions';
import { revealContactAction } from './actions';
import { DocumentReadings } from './DocumentReadings';
import { liveConfig, type ClaimThresholds } from '@/server/config';
import { BillLinesPanel, MotorOfferPanel } from './ClaimExtras';
import { billView } from '@/server/domain/claims/bill-entry';
import { motorOfferView } from '@/server/domain/claims/motor';
import { queryDraft } from '@/server/domain/claims/queries';

export const metadata: Metadata = { title: 'Claim 360' };

const REOPEN_ROLES: Partial<Record<string, string[]>> = {
  closed: ['claims_manager', 'review_committee'],
  closed_awaiting_documents: ['claims_processor', 'senior_processor', 'claims_manager'],
  withdrawn: ['claims_manager', 'review_committee'],
};
const TERMINAL_STATUSES: string[] = ['paid', 'closed', 'rejected', 'withdrawn', 'closed_awaiting_documents', 'draft'];
export const dynamic = 'force-dynamic';

export default async function Claim360Page({ params }: { params: Promise<{ claimNo: string }> }) {
  const { claimNo } = await params;
  const actor = await requirePortal('ops');
  const canFlag = actor.roles.some((r) => ['retention_specialist', 'claims_manager', 'grievance_officer'].includes(r));
  const canQuery = actor.roles.some((r) => ['claims_processor', 'senior_processor', 'medical_officer', 'motor_assessor', 'claims_manager'].includes(r));
  const canReassign = actor.roles.includes('claims_manager');
  const canReveal = canRevealContact(actor);
  const canEditBill = actor.roles.some((r) => ['claims_processor', 'senior_processor', 'claims_manager', 'medical_officer'].includes(r));
  const canResolveDispute = actor.roles.some((r) => ['senior_processor', 'claims_manager', 'review_committee'].includes(r));
  const canAdjudicate = actor.roles.some((r) => ['claims_processor', 'senior_processor', 'claims_manager', 'medical_officer', 'motor_assessor'].includes(r));
  const { data, offsetMs, staff, bill, motor, threshold, draft, disputes, nowMs } = await read(async (db, at) => ({
    data: await opsClaim360(db, actor, at, claimNo),
    disputes: await opsClaimDisputes(db, claimNo),
    nowMs: at.getTime(),
    bill: await billView(db, claimNo),
    motor: await motorOfferView(db, at, claimNo),
    threshold: (await liveConfig<ClaimThresholds>('threshold', 'claims', db)).body.confidenceThreshold,
    draft: canQuery ? await queryDraft(db, claimNo) : null,
    offsetMs: await clockOffsetMs(),
    staff: canReassign
      ? (await assignableStaffForClaim(db, claimNo)).map((s) => ({
          id: s.id,
          name: `${s.name} · ${s.openClaims} open${s.current ? ' · has it now' : ''}`,
        }))
      : [],
  }));
  if (!data) notFound();
  const { header: h, party, members, timeline, coverage, documents, financials, fraud, communications, relatedClaims } = data;
  // Who may reopen depends on where the claim stopped (the database transition table checks the same).
  const reopenRoles = REOPEN_ROLES[h.status] ?? [];
  const canReopen = actor.roles.some((r) => reopenRoles.includes(r));
  const canMoveLane = canReassign && !TERMINAL_STATUSES.includes(h.status);

  return (
    <div className="pg">
      <PageHeader
        eyebrow="Claim 360"
        title={<span className="pg-num">{h.claimNo}</span>}
        status={<ClaimStatusChip status={h.status} audience="staff" />}
        breadcrumbs={[{ label: 'Claims', href: '/ops/claims' }, { label: h.claimNo }]}
        subtitle={`${party.name} · ${h.line === 'health' ? 'Health' : 'Motor'} · ${CLAIM_TYPE_LABELS[h.type] ?? h.type}`}
        meta={[
          <span key="pol">Policy <Link href="#parties" className="pg-num">{party.policyNo}</Link></span>,
          <span key="asg">{h.assignedTo ? `Assigned to ${h.assignedTo}` : 'Unassigned'}</span>,
          h.claimedPaise != null ? <span key="clm">Claimed <Amount paise={h.claimedPaise} /></span> : null,
        ]}
        actions={h.slaStartedAt && h.slaDueAt
          ? <PromiseClock label={slaLabel(h.slaCode)} startedAt={h.slaStartedAt} dueAt={h.slaDueAt} pausedAt={h.slaPausedAt} serverNowOffsetMs={offsetMs} />
          : undefined}
      />

      {h.emergency ? <Alert tone="warning" title="Emergency claim" icon="alert">Treated on the emergency track. Document and verify after care.</Alert> : null}
      {h.priorityFlag ? <Alert tone="critical" title="Priority" icon="alert">{h.priorityReason ?? 'Flagged for priority handling.'}</Alert> : null}

      {canFlag || canQuery || canReassign || canReopen || canMoveLane ? (
        <Card>
          <CardHeader title="Case actions" icon="zap" subtitle="Available to your role" />
          <CardBody>
            <CaseActions claimNo={h.claimNo} canFlag={canFlag} canQuery={canQuery} canReassign={canReassign && staff.length > 0} staff={staff}
              queryItems={(draft?.items ?? []).map(({ code, label, why }) => ({ code, label, why }))} customerReadsHindi={draft?.customerLanguage === 'hi'}
              canReopen={canReopen} canMoveLane={canMoveLane} lane={h.lane} />
          </CardBody>
        </Card>
      ) : null}

      {bill ? <BillLinesPanel claimNo={h.claimNo} view={bill} canEdit={canEditBill} /> : null}
      {motor && (motor.estimate || motor.state.kind !== 'none') ? <MotorOfferPanel view={motor} /> : null}

      <div className="pg-grid pg-grid--wide">
        {/* ---------------------------------------------------------------- case facts */}
        <Card>
          <CardHeader title="Case" icon="file-text" />
          <CardBody>
            <KeyValueList
              columns={2}
              items={[
                { label: 'Status', value: <ClaimStatusChip status={h.status} audience="staff" size="sm" />, hint: h.statusReason ?? undefined },
                { label: 'Lane', value: h.lane ? (LANE_LABELS[h.lane] ?? h.lane) : '—' },
                { label: 'Incident', value: h.incidentAt ? formatDate(h.incidentAt) : '—' },
                { label: 'Reported', value: h.reportedAt ? formatDate(h.reportedAt) : '—' },
                { label: 'Channel', value: CHANNEL_LABELS[h.channel] ?? h.channel },
                { label: 'Place', value: h.place ?? '—' },
                ...(h.repairStage ? [{ label: 'Repair stage', value: titleCase(h.repairStage) }] : []),
                ...(h.hospitalName ? [{ label: 'Hospital', value: h.hospitalName }] : []),
                ...(h.garageName ? [{ label: 'Garage', value: h.garageName }] : []),
                ...(h.surveyorName ? [{ label: 'Surveyor', value: h.surveyorName }] : []),
                ...(h.satisfaction != null ? [{ label: 'Satisfaction', value: `${h.satisfaction} / 5` }] : []),
              ]}
            />
            {h.description ? <p className="pg-muted" style={{ marginTop: 'var(--space-3)' }}>{h.description}</p> : null}
          </CardBody>
        </Card>

        {/* ---------------------------------------------------------------- timeline */}
        <Card>
          <CardHeader title="Timeline" icon="clock" subtitle="Every status change with its actor" />
          <CardBody>
            {timeline.length ? (
              <Timeline
                label={`History of ${h.claimNo}`}
                items={timeline.map((t, i) => ({
                  id: t.id,
                  at: t.at,
                  title: CLAIM_STATUS_LABELS[t.to as keyof typeof CLAIM_STATUS_LABELS] ?? titleCase(t.to),
                  actorLabel: `by ${t.actor}`,
                  detail: t.reason ?? undefined,
                  state: i === timeline.length - 1 ? 'current' : 'done',
                }))}
              />
            ) : <EmptyState title="No history yet" compact icon="clock" />}
          </CardBody>
        </Card>
      </div>

      {/* ---------------------------------------------------------------- parties & cover */}
      <Card id="parties">
        <CardHeader title="Parties & cover" icon="users" />
        <CardBody>
          <KeyValueList
            columns={3}
            items={[
              { label: 'Policyholder', value: party.name, hint: party.partyNo },
              { label: 'Region', value: [party.city, party.state].filter(Boolean).join(', ') || party.region || '—' },
              { label: 'Policy', value: <span className="pg-num">{party.policyNo}</span>, hint: `${party.plan} · ${party.productCode}` },
              { label: 'Policy status', value: titleCase(party.policyStatus) },
              { label: 'Cover period', value: `${formatDate(party.periodStart)} – ${formatDate(party.periodEnd)}` },
              { label: 'Sum insured', value: <Amount paise={party.sumInsuredPaise} strong /> },
              { label: 'Deductible', value: <Amount paise={party.deductiblePaise} /> },
              { label: 'Co-pay', value: `${party.copayPercent}%` },
              ...(party.financier ? [{ label: 'Financier', value: party.financier }] : []),
              ...(party.memberName ? [{ label: 'Patient / member', value: party.memberName, hint: party.memberRelation ?? undefined }] : []),
            ]}
          />
          <div className="pg-stack pg-stack--tight" style={{ marginTop: 'var(--space-4)' }}>
            <p className="pg-section-title">Policyholder contact</p>
            <MaskedField label="Mobile" maskedValue={maskMobile(party.mobile)} onReveal={revealContactAction.bind(null, h.claimNo, 'mobile')} canReveal={canReveal && Boolean(party.mobile)} />
            <MaskedField label="Email" maskedValue={maskEmail(party.email)} onReveal={revealContactAction.bind(null, h.claimNo, 'email')} canReveal={canReveal && Boolean(party.email)} />
            <p className="pg-small pg-muted">{canReveal ? 'Each reveal is recorded with your name and reason.' : 'Your role cannot reveal contact details.'}</p>
          </div>
          {members.length ? (
            <div style={{ marginTop: 'var(--space-4)' }}>
              <p className="pg-section-title">Insured members</p>
              <ul className="pg-list pg-list--divided" role="list">
                {members.map((m) => (
                  <li key={m.id} className="pg-cluster pg-cluster--between">
                    <span>{m.name} <span className="pg-muted pg-small">· {m.relation}</span></span>
                    <span className="pg-small pg-muted">b. {formatDate(m.dob)} · {m.memberNo}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </CardBody>
      </Card>

      {/* ---------------------------------------------------------------- financials */}
      <Card>
        <CardHeader title="Financials" icon="bank" subtitle="Ledger, adjudication and the recorded decision" />
        <CardBody className="pg-stack">
          <div className="pg-grid">
            <StatTile label="Reserve" value={<Amount paise={financials.reservePaise} />} icon="shield-check" />
            <StatTile label="Approved payable" value={<Amount paise={financials.payablePaise} variant="payable" />} icon="check-circle" />
            <StatTile label="Paid" value={<Amount paise={financials.paidPaise} variant="payable" />} icon="bank" />
          </div>
          {financials.assessment && financials.lines.length ? (
            <div>
              <p className="pg-section-title">{financials.assessment.authorLabel} · {titleCase(financials.assessment.status)}</p>
              <LineItemTable
                caption={`Adjudication for ${h.claimNo}`}
                captionHidden
                items={financials.lines.map((l) => ({
                  id: l.id,
                  description: l.description,
                  category: billCategoryLabel(l.category),
                  claimedPaise: l.claimedPaise,
                  payablePaise: l.payablePaise,
                  deductedPaise: l.deductionPaise,
                  reason: storedText(l.explanation) ?? (l.reasonCode ? titleCase(l.reasonCode) : undefined),
                  clause: l.clause ? { label: `Clause ${l.clause}` } : undefined,
                }))}
              />
            </div>
          ) : <p className="pg-muted pg-small">No adjudication recorded yet.</p>}
          {financials.decision ? (
            <div className="pg-section-title" style={{ marginTop: 'var(--space-2)' }}>Decision</div>
          ) : null}
          {financials.decision ? (
            <>
              <KeyValueList
                columns={2}
                items={[
                  { label: 'Decision', value: <span className="pg-cluster"><span className="pg-num">{financials.decision.decisionNo}</span> <StatusChip tone={financials.decision.outcome === 'rejected' ? 'critical' : financials.decision.outcome === 'partly_approved' ? 'warning' : 'good'} size="sm">{titleCase(financials.decision.outcome)}</StatusChip></span> },
                  { label: 'Amount', value: <Amount paise={financials.decision.amountPaise} variant="payable" strong /> },
                  { label: 'Authority', value: financials.decision.authorityLevel ? (AUTHORITY_LABELS[financials.decision.authorityLevel] ?? titleCase(financials.decision.authorityLevel)) : '—' },
                  { label: 'Decided', value: `${financials.decision.decidedBy ? refLabel(financials.decision.decidedBy) : '—'} · ${formatDateTime(financials.decision.decidedAt)}` },
                ]}
              />
              {financials.decision.rationale ? <p className="pg-muted pg-small">{financials.decision.rationale}</p> : null}
              {financials.decision.minutes ? <Alert tone="info" title="Committee minutes" compact>{financials.decision.minutes}</Alert> : null}
            </>
          ) : null}
        </CardBody>
      </Card>

      <div className="pg-grid pg-grid--wide">
        {/* ---------------------------------------------------------------- coverage sheet */}
        <Card>
          <CardHeader title="Coverage sheet" icon="clipboard" subtitle={coverage ? `Sheet version ${coverage.version} · ${refLabel(coverage.rulesVersion)}` : undefined} />
          <CardBody>
            {coverage ? <PolicySourceNote source={coverage.summary.policySource as PolicySource | undefined} /> : null}
            {coverage ? <CoverageResults results={coverage.results} summary={coverage.summary} /> : <EmptyState title="No coverage sheet" body="The cover check runs during validation." compact icon="clipboard" />}
          </CardBody>
        </Card>

        {/* ---------------------------------------------------------------- fraud (gated) */}
        {fraud.visible ? (
          <Card>
            <CardHeader title="Fraud signal" icon="shield-check" subtitle="Visible to fraud, senior and management roles" />
            <CardBody className="pg-stack">
              {fraud.score != null ? (
                <Meter
                  value={fraud.score}
                  label="Model fraud score"
                  tone={fraud.band === 'high' ? 'critical' : fraud.band === 'medium' ? 'warning' : 'good'}
                  hint={fraud.band ? `Band: ${titleCase(fraud.band)}` : undefined}
                />
              ) : <p className="pg-muted pg-small">Not scored.</p>}
              {fraud.alerts.length ? (
                <ul className="pg-list pg-list--divided" role="list">
                  {fraud.alerts.map((a) => (
                    <li key={a.alertNo} className="pg-stack pg-stack--tight">
                      <div className="pg-cluster pg-cluster--between">
                        <span className="pg-num">{a.alertNo}</span>
                        <StatusChip tone={a.band === 'high' ? 'critical' : a.band === 'medium' ? 'warning' : 'neutral'} size="sm">{a.score} · {titleCase(a.band)}</StatusChip>
                      </div>
                      <span className="pg-small pg-muted">{FRAUD_STATUS_LABELS[a.status] ?? a.status} · {formatDate(a.raisedAt)}</span>
                      {a.reasons?.length ? <ul className="pg-small pg-muted">{a.reasons.map((r, i) => <li key={i}>{r.note ?? r.code}</li>)}</ul> : null}
                    </li>
                  ))}
                </ul>
              ) : fraud.reasons.length ? (
                <ul className="pg-small pg-muted">{fraud.reasons.map((r, i) => <li key={i}>{r.note ?? r.code}</li>)}</ul>
              ) : <p className="pg-muted pg-small">No open fraud alerts.</p>}
            </CardBody>
          </Card>
        ) : null}
      </div>

      {/* ---------------------------------------------------------------- documents */}
      <Card>
        <CardHeader title="Documents" icon="paperclip" subtitle={`${documents.length} on file`} />
        <CardBody>
          <DataTable
            caption={`Documents for ${h.claimNo}`}
            captionHidden
            rowKey={(r) => r.id}
            rows={documents}
            empty={<EmptyState title="No documents yet" compact icon="paperclip" />}
            columns={[
              { key: 'fileName', header: 'File', rowHeader: true, render: (r) => <span>{r.fileName} <span className="pg-muted pg-small">v{r.version}</span></span> },
              { key: 'docType', header: 'Type', render: (r) => titleCase(r.docType) },
              { key: 'source', header: 'Source', hideBelow: 'md', render: (r) => titleCase(r.source) },
              { key: 'state', header: 'State', render: (r) => <StatusChip tone={DOC_STATE_TONE[r.state] ?? 'neutral'} size="sm">{titleCase(r.state)}</StatusChip> },
              { key: 'scan', header: 'Scan', hideBelow: 'md', render: (r) => (r.scanResult === 'clean' ? <StatusChip tone="good" size="sm">Clean</StatusChip> : <StatusChip tone="warning" size="sm">{titleCase(r.scanResult)}</StatusChip>) },
              { key: 'uploaded', header: 'Uploaded', align: 'end', hideBelow: 'sm', render: (r) => formatDate(r.uploadedAt) },
            ] satisfies DataTableColumn<(typeof documents)[number]>[]}
          />
          <DocumentReadings claimNo={h.claimNo} documents={documents} canConfirm={canQuery} threshold={threshold} />
        </CardBody>
      </Card>

      <div className="pg-grid pg-grid--wide">
        {/* ---------------------------------------------------------------- communications */}
        <Card>
          <CardHeader title="Communications" icon="message" subtitle="Messages sent on this claim" />
          <CardBody>
            {communications.length ? (
              <ul className="pg-list pg-list--divided" role="list">
                {communications.map((c) => (
                  <li key={c.id} className="pg-stack pg-stack--tight">
                    <div className="pg-cluster pg-cluster--between">
                      <span>{c.subject ?? titleCase(c.templateKey)}</span>
                      <Badge tone="outline">{titleCase(c.channel)}</Badge>
                    </div>
                    <span className="pg-small pg-muted">{titleCase(c.category)} · {titleCase(c.status)} · {formatDateTime(c.sentAt)}</span>
                  </li>
                ))}
              </ul>
            ) : <EmptyState title="No messages on this claim" body="Claim-level messages to the customer appear here." compact icon="message" />}
          </CardBody>
        </Card>

        {/* ---------------------------------------------------------------- deduction disputes */}
        {disputes.length ? (
          <Card id="disputes">
            <CardHeader title="Deduction disputes" icon="scale" subtitle="Questions on a deducted line. A reviewer who did not decide the claim answers within 48 hours." />
            <CardBody>
              <ul className="pg-list pg-list--divided" role="list">
                {disputes.map((d) => {
                  const overdue = d.status === 'open' && Date.parse(d.dueAt) < nowMs;
                  return (
                    <li key={d.id} className="pg-stack pg-stack--tight">
                      <div className="pg-cluster pg-cluster--between">
                        <span>{d.lineDescription} <span className="pg-muted">· deducted</span> <Amount paise={d.deductionPaise} variant="deduction" /></span>
                        {d.status === 'open'
                          ? <StatusChip tone={overdue ? 'critical' : 'info'} size="sm" icon="clock">{overdue ? 'Answer overdue' : `Due ${formatDate(d.dueAt)}`}</StatusChip>
                          : <StatusChip tone={d.status === 'upheld' ? 'neutral' : 'good'} size="sm">{titleCase(d.status.replace(/_/g, ' '))}</StatusChip>}
                      </div>
                      <p className="pg-small">Raised by the {d.raisedByKind} on {formatDate(d.raisedAt)}: {d.reason}</p>
                      {d.status !== 'open' && d.response ? <p className="pg-small pg-muted">Answer: {d.response}{d.revisedPaise ? <> · refunded <Amount paise={d.revisedPaise} /></> : null}</p> : null}
                      {d.status === 'open' && canResolveDispute ? <ResolveDisputeForm claimNo={h.claimNo} disputeId={d.id} /> : null}
                      {d.status === 'open' && !canResolveDispute ? <p className="pg-small pg-muted">A senior processor or manager who did not decide this claim answers the dispute.</p> : null}
                    </li>
                  );
                })}
              </ul>
            </CardBody>
          </Card>
        ) : null}

        {/* ---------------------------------------------------------------- related claims */}
        <Card>
          <CardHeader title="Other claims on this policy" icon="layers" />
          <CardBody>
            {relatedClaims.length ? (
              <ul className="pg-list pg-list--divided" role="list">
                {relatedClaims.map((r) => (
                  <li key={r.claimNo} className="pg-cluster pg-cluster--between">
                    <Link href={`/ops/claims/${r.claimNo}`} className="pg-num">{r.claimNo}</Link>
                    <span className="pg-cluster">
                      <span className="pg-small pg-muted">{CLAIM_TYPE_LABELS[r.type] ?? r.type}</span>
                      <ClaimStatusChip status={r.status} audience="staff" size="sm" />
                      <Amount paise={r.claimedPaise} />
                    </span>
                  </li>
                ))}
              </ul>
            ) : <EmptyState title="No other claims on this policy" compact icon="layers" />}
          </CardBody>
        </Card>
      </div>

      <p className="pg-sample">Decisions on this claim are recorded in {canAdjudicate ? <Link href="/ops/adjudication">Adjudication</Link> : 'Adjudication'}.</p>
    </div>
  );
}

function CoverageResults({ results, summary }: { results: unknown; summary: Record<string, unknown> }) {
  const rows = Array.isArray(results) ? (results as Array<{ rule?: string; status?: string; clause?: string }>) : [];
  const pass = Number(summary.pass ?? 0);
  const fail = Number(summary.fail ?? 0);
  const refer = Number(summary.refer ?? 0);
  const oop = summary.estimatedOutOfPocketPaise;
  return (
    <div className="pg-stack pg-stack--tight">
      <div className="pg-cluster">
        <Badge tone="outline" icon="check-circle">{pass} pass</Badge>
        {fail > 0 ? <StatusChip tone="critical" size="sm">{fail} fail</StatusChip> : null}
        {refer > 0 ? <StatusChip tone="warning" size="sm">{refer} refer</StatusChip> : null}
        {typeof oop === 'number' ? <span className="pg-small pg-muted">Est. out-of-pocket <Amount paise={oop} /></span> : null}
      </div>
      {rows.length ? (
        <ul className="pg-list pg-list--divided" role="list">
          {rows.map((r, i) => (
            <li key={i} className="pg-cluster pg-cluster--between">
              <span>{r.rule ?? `Rule ${i + 1}`}{r.clause ? <span className="pg-muted pg-small"> · clause {r.clause}</span> : null}</span>
              <StatusChip tone={r.status === 'pass' ? 'good' : r.status === 'fail' ? 'critical' : 'warning'} size="sm">{titleCase(r.status)}</StatusChip>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

type PolicySource =
  | { system: 'core'; host: string; fetchedAt: string; ms: number; differences: Array<{ field: string; portal: string; core: string }> }
  | { system: 'core_unavailable'; host: string; reason: string; ms: number }
  | { system: 'portal' };

/** Which policy record the coverage sheet was decided on (CLM-04): the live core system, or the portal's copy. */
function PolicySourceNote({ source }: { source: PolicySource | undefined }) {
  if (!source || source.system === 'portal') return <p className="ops-note">Policy checked against Abhaya policy records.</p>;
  if (source.system === 'core_unavailable') {
    return <Alert tone="warning" compact title="Live policy check unavailable">The core policy system ({source.host}) did not answer ({source.reason.replace(/_/g, ' ')}). This sheet used the portal copy. Confirm the policy before deciding.</Alert>;
  }
  return (
    <div className="pg-stack pg-stack--tight" style={{ marginBottom: 'var(--space-3)' }}>
      <p className="ops-note">Policy checked live against the core policy system ({source.host}) on {formatDateTime(source.fetchedAt)}.</p>
      {source.differences.length ? (
        <Alert tone="info" compact title={`${source.differences.length} difference${source.differences.length === 1 ? '' : 's'} from the portal copy`}>
          <ul>{source.differences.map((d) => <li key={d.field}>{d.field}: portal {d.portal || 'blank'}, core {d.core || 'blank'}</li>)}</ul>
        </Alert>
      ) : null}
    </div>
  );
}
