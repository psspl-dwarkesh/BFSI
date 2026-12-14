// O · Team & access (claims manager): the claims that need a person, with assign in place; the claims team the manager
// can add to, their roles and open claims; the assignment rules the manager drafts for the administrator to approve; and the role requests the manager raised that are waiting for the administrator. Adding someone creates their operations account and
// requests one role below the manager's own (role-ladder.ts); nothing becomes active without a second person.
import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate, formatDateTime } from '@/i18n';
import { formatINR } from '@/server/core/money';
import { ROLE_LABELS } from '@/server/core/types';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { proposableRoles } from '@/server/domain/role-ladder';
import { authorityCaps } from '@/server/domain/people';
import { claimsToAssign, teamForManager, type ClaimToAssign, type PendingProposal, type TeamMember } from '@/server/read/people';
import { Alert, Badge, Card, CardBody, CardHeader, DataTable, EmptyState, PageHeader, StatusChip, type DataTableColumn } from '@/ui';
import { assignmentRulesFor, type AssignmentRuleView, type AssignmentRulesView } from '@/server/read/assignment-rules';
import { AssignClaimForm } from './AssignClaimForm';
import { AssignmentRulesForm, WithdrawRulesForm } from './AssignmentRulesForm';
import { AddPersonForm } from '@/app/admin/users/AddPersonForm';
import { addTeamMember } from './actions';
import '@/app/admin/users/people.css';

export const metadata: Metadata = { title: 'Team & access' };

const WHY: Record<ClaimToAssign['why'], { label: string; tone: 'warning' | 'critical' }> = {
  unassigned: { label: 'Unassigned', tone: 'warning' },
  overdue: { label: 'Past promise date', tone: 'critical' },
  holder_inactive: { label: 'Holder switched off', tone: 'warning' },
};
export const dynamic = 'force-dynamic';

export default async function TeamPage() {
  const actor = await requirePageRole('ops', 'claims_manager');
  const roles = proposableRoles(actor.roles);
  const [{ members, proposals }, caps, queue, rules] = await Promise.all([
    read((db) => teamForManager(db, actor)),
    read((db) => authorityCaps(db, actor, roles)),
    read((db, at) => claimsToAssign(db, actor, at)),
    read((db) => assignmentRulesFor(db, actor)),
  ]);
  const lines = actor.lines.filter((l): l is 'health' | 'motor' => l === 'health' || l === 'motor');

  return (
    <div className="pg">
      <PageHeader
        title="Team & access"
        subtitle="Give claims to your team and add people to it. Each role you propose starts working once the administrator approves it."
      />

      <div className="pg-split ops-split">
        <div className="pg-stack">
          <Card>
            <CardHeader title="Claims waiting for a person" subtitle="Unassigned, past their promise date, or held by a switched-off account, in your lines and regions." icon="inbox" />
            <CardBody>
              {queue.length ? (
                <ul className="pg-list pg-list--divided" role="list" aria-label="Claims waiting for a person">
                  {queue.map((c) => (
                    <li key={c.claimNo} className="ops-queue__row">
                      <div className="pg-stack pg-stack--tight">
                        <span className="pg-cluster">
                          <Link href={`/ops/claims/${c.claimNo}`} className="pg-num">{c.claimNo}</Link>
                          <StatusChip tone={WHY[c.why].tone} size="sm">{WHY[c.why].label}</StatusChip>
                        </span>
                        <span className="pg-small pg-muted">
                          {[c.customer, c.line === 'health' ? 'Health' : 'Motor', c.holder ? `with ${c.holder}` : null, c.slaDueAt ? `${c.pastDue ? 'was due' : 'due'} ${formatDate(c.slaDueAt)}` : null].filter(Boolean).join(' · ')}
                        </span>
                      </div>
                      <AssignClaimForm claimNo={c.claimNo} people={c.candidates} />
                    </li>
                  ))}
                </ul>
              ) : <EmptyState title="Every open claim has someone on it" icon="check-circle" compact />}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Your team" subtitle={`Claims staff on ${lines.map((l) => (l === 'health' ? 'health' : 'motor')).join(' and ')}${actor.regions.length ? ` in ${actor.regions.join(', ')}` : ''}.`} icon="users" />
            <CardBody>
              <DataTable
                caption="Your claims team"
                captionHidden
                rowKey={(m) => m.id}
                rows={members}
                empty={<EmptyState title="Nobody in your team yet" body="Add a team member to get started." icon="users" compact />}
                columns={[
                  {
                    key: 'who', header: 'Person', rowHeader: true,
                    render: (m) => (
                      <div className="pg-stack pg-stack--tight">
                        <strong>{m.displayName}</strong>
                        <span className="pg-small pg-muted">{m.title ?? ''}</span>
                      </div>
                    ),
                  },
                  {
                    key: 'roles', header: 'Roles',
                    render: (m) => (
                      <div className="pg-cluster">
                        {m.roles.map((r) => <Badge key={r} tone="brand">{ROLE_LABELS[r]}</Badge>)}
                        {m.pendingRoles.map((r) => <Badge key={r} tone="outline">{`${ROLE_LABELS[r]} · waiting`}</Badge>)}
                      </div>
                    ),
                  },
                  { key: 'scope', header: 'Lines and regions', hideBelow: 'md', render: (m) => <span className="pg-small">{`${m.lines.join(', ')}${m.regions.length ? ` · ${m.regions.join(', ')}` : ''}`}</span> },
                  { key: 'authority', header: 'Authority', align: 'end', hideBelow: 'md', render: (m) => <span className="pg-num">{m.authorityLimitPaise ? formatINR(m.authorityLimitPaise) : '—'}</span> },
                  { key: 'open', header: 'Open claims', align: 'end', render: (m) => <span className="pg-num">{m.openClaims}</span> },
                  { key: 'state', header: 'Account', render: (m) => <StatusChip tone={m.active ? 'good' : 'neutral'} size="sm">{m.active ? 'Active' : 'Switched off'}</StatusChip> },
                ] satisfies DataTableColumn<TeamMember>[]}
              />
            </CardBody>
          </Card>

          <AssignmentRules view={rules} />

          <Card>
            <CardHeader title="Your role requests" subtitle="Waiting for the administrator." icon="clock" />
            <CardBody>
              <DataTable
                caption="Role requests you raised"
                captionHidden
                rowKey={(p) => p.id}
                rows={proposals}
                empty={<EmptyState title="No requests waiting" compact />}
                columns={[
                  { key: 'who', header: 'Person', rowHeader: true, render: (p) => p.userName },
                  { key: 'role', header: 'Role', render: (p) => ROLE_LABELS[p.role] },
                  { key: 'when', header: 'Requested', render: (p) => <span className="pg-small">{formatDateTime(p.requestedAt)}</span> },
                ] satisfies DataTableColumn<PendingProposal>[]}
              />
            </CardBody>
          </Card>
        </div>

        <aside className="ops-side" aria-label="Add a team member">
          <Card>
            <CardHeader title="Add a team member" subtitle="Roles below claims manager only. Finance, fraud and grievance roles are added by the administrator." icon="user" />
            <CardBody>
              <AddPersonForm
                action={addTeamMember}
                roles={roles.map((r) => ({ value: r, label: ROLE_LABELS[r], capPaise: caps[r] ?? 0 }))}
                lines={lines}
                regionsDefault={actor.regions.join(', ')}
                regionsHint={actor.regions.length ? `Within your regions: ${actor.regions.join(', ')}.` : 'Comma separated. Blank means every region.'}
                submitLabel="Add and request role"
                approvalNote="The administrator approves the role in Access reviews. They sign in with their work email or mobile."
              />
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}

const PENDING: Record<string, { label: string; tone: 'info' | 'good' | 'neutral'; next: string }> = {
  draft: { label: 'Waiting for a test', tone: 'neutral', next: 'The administrator tests it against recent claims next.' },
  tested: { label: 'Tested', tone: 'info', next: 'The administrator approves it or sends it back.' },
  approved: { label: 'Approved', tone: 'good', next: 'The administrator sets the date it starts.' },
  scheduled: { label: 'Scheduled', tone: 'good', next: 'It starts' },
};

/** One rule in plain words, with anything that stops it working as written. */
function RuleLine({ rule, mark }: { rule: AssignmentRuleView; mark?: 'new' | 'out' }) {
  const off = rule.people.filter((p) => !p.active).map((p) => p.name);
  return (
    <div className="pg-stack pg-stack--tight">
      <span className="pg-cluster">
        {mark ? <Badge tone={mark === 'new' ? 'brand' : 'outline'}>{mark === 'new' ? 'New' : 'Taken out'}</Badge> : null}
        <span className={mark === 'out' ? 'pg-muted' : undefined}>{rule.words}</span>
      </span>
      {off.length ? <span className="pg-small pg-muted">{`${off.join(', ')} ${off.length === 1 ? 'is' : 'are'} switched off, so the rest of the team is used for them.`}</span> : null}
      {!rule.yours ? <span className="pg-small pg-muted">Outside your lines or regions. Another manager looks after it.</span> : null}
    </div>
  );
}

/** "Assignment rules": the live rules, the change on its way to the administrator, and the form to draft one. */
function AssignmentRules({ view }: { view: AssignmentRulesView }) {
  const { live, pending, sentBack, options } = view;
  const liveRules = live?.rules ?? [];
  const step = pending ? PENDING[pending.state] : null;
  const pendingIds = new Set(pending?.rules.map((r) => r.id) ?? []);
  const liveIds = new Set(liveRules.map((r) => r.id));
  return (
    <Card>
      <CardHeader
        title="Assignment rules"
        subtitle="Who new claims go to first. The narrowest rule that fits a claim applies. When nobody it names can take the claim, the whole team is considered, least busy first."
        icon="sliders"
      />
      <CardBody className="pg-stack">
        <section className="pg-stack pg-stack--tight" aria-labelledby="rules-live">
          <h3 id="rules-live" className="pg-section-title">Live now</h3>
          {liveRules.length ? (
            <ul className="pg-list pg-list--divided" role="list" aria-label="Live assignment rules">
              {liveRules.map((r) => <li key={r.id}><RuleLine rule={r} /></li>)}
            </ul>
          ) : <p className="pg-small pg-muted">No rules are live. New claims go to whoever on the team can take them, least busy first.</p>}
          {live ? <p className="pg-small pg-muted">{`Version ${live.version}${live.liveAt ? `, live since ${formatDate(live.liveAt)}` : ''}${live.approver ? `, approved by ${live.approver}` : ''}.`}</p> : null}
        </section>

        {pending && step ? (
          <section className="pg-stack pg-stack--tight ops-rules__pending" aria-labelledby="rules-pending">
            <span className="pg-cluster">
              <h3 id="rules-pending" className="pg-section-title">{`Version ${pending.version}`}</h3>
              <StatusChip tone={step.tone} size="sm">{step.label}</StatusChip>
            </span>
            <p className="pg-small pg-muted">
              {`By ${pending.author}, ${formatDateTime(pending.createdAt)}. `}
              {pending.state === 'scheduled' && pending.effectiveFrom ? `It starts ${formatDateTime(pending.effectiveFrom)}.` : step.next}
            </p>
            <p className="pg-small">{pending.reason}</p>
            {pending.testSummary ? <p className="pg-small pg-muted">{`Test: ${pending.testSummary}`}</p> : null}
            <ul className="pg-list pg-list--divided" role="list" aria-label={`Rules in version ${pending.version}`}>
              {pending.rules.map((r) => <li key={r.id}><RuleLine rule={r} mark={liveIds.has(r.id) ? undefined : 'new'} /></li>)}
              {liveRules.filter((r) => !pendingIds.has(r.id)).map((r) => <li key={r.id}><RuleLine rule={r} mark="out" /></li>)}
            </ul>
            {!pending.rules.length ? <p className="pg-small pg-muted">With no rules, every claim goes to the whole team.</p> : null}
            {pending.mine && (pending.state === 'draft' || pending.state === 'tested') ? <WithdrawRulesForm id={pending.id} /> : null}
            {!pending.mine ? <p className="pg-small pg-muted">Another manager wrote this change. You can draft yours once it is decided.</p> : null}
          </section>
        ) : null}

        {sentBack && !pending ? (
          <Alert tone={sentBack.withdrawn ? 'info' : 'warning'} compact>
            {sentBack.withdrawn
              ? `Version ${sentBack.version} was withdrawn${sentBack.by ? ` by ${sentBack.by}` : ''}.`
              : `${sentBack.by ?? 'The administrator'} sent back version ${sentBack.version}${sentBack.note ? `: ${sentBack.note}` : '.'}`}
          </Alert>
        ) : null}

        {!pending ? (
          <AssignmentRulesForm
            rules={liveRules.filter((r) => r.yours).map((r) => ({ id: r.id, words: r.words }))}
            lines={options.lines}
            regions={options.regions}
            anyRegion={options.anyRegion}
            people={options.people}
          />
        ) : null}
      </CardBody>
    </Card>
  );
}
