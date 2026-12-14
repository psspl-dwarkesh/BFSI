// A2 Rules studio: every rule_set configuration, grouped by key, with its full version lifecycle
// (draft → tested → approved → scheduled → live → retired). The live version is highlighted. Read-only this pass.
import type { Metadata } from 'next';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { adminRules, configStateTone, type AdminConfigVersion, type AdminRuleGroup } from '@/server/read/admin';
import { Card, CardBody, CardHeader, EmptyState, KeyValueList, PageHeader, StatusChip, Timeline, type TimelineItem } from '@/ui';
import { adminConfigActivity } from '@/server/read/admin-overview';
import { ownerCandidates } from '@/server/domain/ownership';
import { ChangeFeed, configTitle } from '../AdminWidgets';
import { OwnerChange } from '../ownership/OwnerChange';
import { ConfigLifecycle } from '../ConfigLifecycle';
import { CLAIM_ASSIGNMENT_KEY, describeAssignmentRule, parseAssignmentRules } from '@/server/domain/claims/assignment';
import { assignmentRulesTestSummaries } from '@/server/read/assignment-rules';

export const metadata: Metadata = { title: 'Rules studio' };
export const dynamic = 'force-dynamic';

const LIFECYCLE = ['draft', 'tested', 'approved', 'scheduled', 'live', 'retired'] as const;

export default async function AdminRulesPage() {
  await requirePageRole('admin', 'rules_configurator');
  const [groups, activity, people, assignmentTests] = await Promise.all([
    read((db) => adminRules(db)),
    read((db) => adminConfigActivity(db, 'rule_set')),
    read((db) => ownerCandidates(db)),
    read((db) => assignmentRulesTestSummaries(db)),
  ]);

  return (
    <div className="pg">
      <PageHeader
        title="Rules studio"
        subtitle="Each rule set is versioned. Only one version is live. Decisions record the exact version they used."
      />

      <div className="pg-split ad-split pg-flow">
      {groups.length ? (
        <div className="pg-stack">
          {groups.map((g) => (
            <Card key={g.key} aria-labelledby={`rule-${g.key}`}>
              <CardHeader
                id={`rule-${g.key}`}
                title={configTitle('rule_set', g.key)}
                icon="sliders"
                subtitle={g.live ? `Live: version ${g.live.version}` : 'No live version'}
                actions={g.live ? <StatusChip tone="good" size="sm">v{g.live.version} live</StatusChip> : <StatusChip tone="warning" size="sm">no live version</StatusChip>}
              />
              <CardBody className="ad-rule">
                <div className="pg-stack">
                  {g.live ? <LiveBody live={g.live} /> : null}
                  <OwnerLine version={g.live ?? g.versions[0]} />
                  <OwnerChange kind="rule_set" configKey={g.key} currentId={(g.live ?? g.versions[0])?.businessOwnerId ?? null} options={people} />
                  <InFlight group={g} kind="rule_set" testSummaries={assignmentTests} />
                </div>
                <div className="pg-stack ad-rule__history">
                  <h3 className="pg-section-title">Version history</h3>
                  <Timeline label={`Version history for ${configTitle('rule_set', g.key)}`} items={g.versions.map(toTimelineItem)} />
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState
          title="No rule sets configured"
          body="Rule sets appear here once a rules configurator drafts one."
          icon="sliders"
        />
      )}

      <aside className="ad-side" aria-label="Rule lifecycle and recent changes">
        <Card>
          <CardHeader title="Lifecycle" subtitle="Every version moves through these states." icon="layers" />
          <CardBody className="pg-cluster">
            {LIFECYCLE.map((s, i) => (
              <span key={s} className="pg-cluster" style={{ gap: '0.35rem' }}>
                <StatusChip tone={configStateTone(s)} size="sm">{s}</StatusChip>
                {i < LIFECYCLE.length - 1 ? <span className="pg-muted" aria-hidden="true">→</span> : null}
              </span>
            ))}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Recent changes" subtitle="Latest version activity across all rule sets." icon="history" />
          <CardBody>
            {activity.recent.length
              ? <ChangeFeed label="Recent rule set changes" rows={activity.recent.map((r) => ({ id: r.id, title: configTitle('rule_set', r.key), version: r.version, state: r.state, reason: r.reason, authorName: r.authorName, at: r.at }))} />
              : <EmptyState title="No changes yet" compact />}
          </CardBody>
        </Card>
      </aside>
      </div>
    </div>
  );
}

const ACTIONABLE = new Set(['draft', 'tested', 'approved']);

/** In-flight versions (draft/tested/approved) with their lifecycle controls; the four-eyes gate is enforced server-side. */
function InFlight({ group, kind, testSummaries = {} }: { group: AdminRuleGroup; kind: 'rule_set' | 'threshold' | 'template'; testSummaries?: Record<string, string> }) {
  const pending = group.versions.filter((v) => ACTIONABLE.has(v.state));
  if (!pending.length) return null;
  return (
    <div className="pg-stack pg-stack--tight">
      <h3 className="pg-section-title">In-flight changes</h3>
      {pending.map((v) => (
        <div key={v.id} className="pg-stack pg-stack--tight">
          <span className="pg-cluster" style={{ gap: '0.5rem' }}>
            <strong>Version {v.version}</strong>
            <StatusChip tone={configStateTone(v.state)} size="sm">{v.state}</StatusChip>
            <span className="pg-small pg-muted">{v.reason}</span>
          </span>
          <span className="pg-small pg-muted">Business owner: {v.businessOwnerName ?? 'not named'}</span>
          {group.key === CLAIM_ASSIGNMENT_KEY ? (
            <>
              <span className="pg-small pg-muted">{`Written by ${v.authorName ?? 'a claims manager'}. You test and approve it, then set the date it starts.`}</span>
              <AssignmentRuleWords body={v.body} label={`Rules in version ${v.version}`} />
              {testSummaries[v.id] ? <span className="pg-small">{`Test: ${testSummaries[v.id]}`}</span> : null}
            </>
          ) : null}
          <ConfigLifecycle id={v.id} kind={kind} state={v.state} />
        </div>
      ))}
    </div>
  );
}

/** What the live version holds, in words: "Plans: 6", "Quote validity days: 30". */
function LiveBody({ live }: { live: AdminConfigVersion }) {
  if (live.key === CLAIM_ASSIGNMENT_KEY) {
    return (
      <div className="pg-stack pg-stack--tight">
        <h3 className="pg-section-title">Live version {live.version} holds</h3>
        <AssignmentRuleWords body={live.body} label={`Rules in live version ${live.version}`} />
      </div>
    );
  }
  const items = Object.entries(live.body)
    .filter(([k]) => k !== 'version')
    .map(([k, v]) => ({
      label: k.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().replace(/^./, (c) => c.toUpperCase()),
      value: Array.isArray(v) ? `${v.length} ${v.length === 1 ? 'entry' : 'entries'}`
        : v && typeof v === 'object' ? `${Object.keys(v).length} ${Object.keys(v).length === 1 ? 'entry' : 'entries'}`
        : String(v),
    }));
  return (
    <div className="pg-stack pg-stack--tight">
      <h3 className="pg-section-title">Live version {live.version} holds</h3>
      {items.length ? <KeyValueList columns={2} items={items} /> : <span className="pg-muted">Nothing yet</span>}
    </div>
  );
}

/** The claims manager's assignment rules in plain words: "Motor claims, in the west region, go to Asha Rao." */
function AssignmentRuleWords({ body, label }: { body: unknown; label: string }) {
  const rules = parseAssignmentRules(body);
  if (!rules.length) return <span className="pg-small pg-muted">No rules: every new claim goes to whoever on the team can take it, least busy first.</span>;
  return (
    <ul className="pg-list" role="list" aria-label={label}>
      {rules.map((r) => <li key={r.id} className="pg-small">{describeAssignmentRule(r)}</li>)}
    </ul>
  );
}

function toTimelineItem(v: AdminConfigVersion): TimelineItem {
  const when = v.liveAt ?? v.approvedAt ?? v.createdAt;
  const by = v.approverName && v.state !== 'draft'
    ? `by ${v.authorName ?? 'author'}, approved by ${v.approverName}`
    : `by ${v.authorName ?? 'author'}`;
  return {
    id: v.id,
    at: when,
    state: v.state === 'live' ? 'current' : v.state === 'retired' ? 'done' : 'upcoming',
    title: (
      <span className="pg-cluster" style={{ gap: '0.5rem' }}>
        <strong>Version {v.version}</strong>
        <StatusChip tone={configStateTone(v.state)} size="sm">{v.state}</StatusChip>
      </span>
    ),
    actorLabel: by,
    detail: (
      <span className="pg-small pg-muted">{v.reason}. Business owner: {v.businessOwnerName ?? 'not named'}.</span>
    ),
  };
}

/** Who answers for this rule, apart from the person who wrote it and the person who approved it. */
function OwnerLine({ version }: { version: AdminConfigVersion | undefined }) {
  return (
    <div className="pg-stack pg-stack--tight">
      <span className="pg-small pg-muted">Business owner</span>
      <strong>{version?.businessOwnerName ?? <span className="pg-muted">Not named</span>}</strong>
    </div>
  );
}
