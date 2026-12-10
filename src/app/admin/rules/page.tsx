// A2 Rules studio: every rule_set configuration, grouped by key, with its full version lifecycle
// (draft → tested → approved → scheduled → live → retired). The live version is highlighted. Read-only this pass.
import type { Metadata } from 'next';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { adminRules, configStateTone, type AdminConfigVersion, type AdminRuleGroup } from '@/server/read/admin';
import { Badge, Card, CardBody, CardHeader, Donut, EmptyState, PageHeader, StatTile, StatusChip, Timeline, type TimelineItem } from '@/ui';
import { adminConfigActivity } from '@/server/read/admin-overview';
import { ownerCandidates } from '@/server/domain/ownership';
import { ChangeFeed } from '../AdminWidgets';
import { OwnerChange } from '../ownership/OwnerChange';
import { ConfigLifecycle } from '../ConfigLifecycle';

export const metadata: Metadata = { title: 'Rules studio' };
export const dynamic = 'force-dynamic';

const LIFECYCLE = ['draft', 'tested', 'approved', 'scheduled', 'live', 'retired'] as const;

export default async function AdminRulesPage() {
  await requirePageRole('admin', 'rules_configurator');
  const [groups, activity, people] = await Promise.all([
    read((db) => adminRules(db)),
    read((db) => adminConfigActivity(db, 'rule_set')),
    read((db) => ownerCandidates(db)),
  ]);
  const noOwner = groups.filter((g) => !(g.live ?? g.versions[0])?.businessOwnerName).length;
  const withLive = groups.filter((g) => g.live).length;
  const inFlight = groups.reduce((n, g) => n + g.versions.filter((v) => ACTIONABLE.has(v.state)).length, 0);
  const totalVersions = groups.reduce((n, g) => n + g.versions.length, 0);
  const stateSegments = activity.stateCounts.map((c) => ({ label: c.label.charAt(0).toUpperCase() + c.label.slice(1), value: c.count }));

  return (
    <div className="pg">
      <PageHeader
        title="Rules studio"
        subtitle="Each rule set is versioned. Only one version is live. Decisions record the exact version they used."
      />

      <section aria-label="Rules summary" className="pg-grid pg-grid--tiles">
        <StatTile label="Rule sets" value={groups.length} icon="sliders" />
        <StatTile label="Rule sets in force" value={withLive} tone={withLive === groups.length ? 'good' : 'warning'} icon="check-circle" hint={withLive === groups.length ? 'Every rule set has a live version' : `${groups.length - withLive} without a live version`} />
        <StatTile label="Changes in flight" value={inFlight} tone={inFlight ? 'info' : 'neutral'} icon="clock" hint="Draft, tested or approved" />
        <StatTile label="Versions on record" value={totalVersions} icon="history" />
        <StatTile label="Without a business owner" value={noOwner} tone={noOwner ? 'warning' : 'good'} icon="user-check" hint={noOwner ? 'Name one on the next version' : 'Every rule set has a named owner'} />
      </section>

      <div className="pg-split ad-split pg-flow">
      {groups.length ? (
        <div className="pg-stack">
          {groups.map((g) => (
            <Card key={g.key} aria-labelledby={`rule-${g.key}`}>
              <CardHeader
                id={`rule-${g.key}`}
                title={g.key}
                icon="sliders"
                subtitle={g.live ? `Live: version ${g.live.version}` : 'No live version'}
                actions={g.live ? <StatusChip tone="good" size="sm">v{g.live.version} live</StatusChip> : <StatusChip tone="warning" size="sm">no live version</StatusChip>}
              />
              <CardBody className="ad-rule">
                <div className="pg-stack">
                  {g.live ? <LiveBody live={g.live} /> : null}
                  <OwnerLine version={g.live ?? g.versions[0]} />
                  <OwnerChange kind="rule_set" configKey={g.key} currentId={(g.live ?? g.versions[0])?.businessOwnerId ?? null} options={people} />
                  <InFlight group={g} kind="rule_set" />
                </div>
                <div className="pg-stack ad-rule__history">
                  <h3 className="pg-section-title">Version history</h3>
                  <Timeline label={`Version history for ${g.key}`} items={g.versions.map(toTimelineItem)} />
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

      <aside className="ad-side" aria-label="Rules summaries">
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
          <CardBody>
            {stateSegments.length ? (
              <Donut
                title="Versions by state"
                segments={stateSegments}
                centerLabel="Versions"
                labels={{ part: 'State', value: 'Versions', share: 'Share' }}
              />
            ) : <EmptyState title="No versions yet" compact />}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Recent changes" subtitle="Latest version activity across all rule sets." icon="history" />
          <CardBody>
            {activity.recent.length
              ? <ChangeFeed label="Recent rule set changes" rows={activity.recent.map((r) => ({ id: r.id, title: r.key, version: r.version, state: r.state, reason: r.reason, authorName: r.authorName, at: r.at }))} />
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
function InFlight({ group, kind }: { group: AdminRuleGroup; kind: 'rule_set' | 'threshold' | 'template' }) {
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
          <ConfigLifecycle id={v.id} kind={kind} state={v.state} />
        </div>
      ))}
    </div>
  );
}

function LiveBody({ live }: { live: AdminConfigVersion }) {
  const keys = Object.keys(live.body);
  return (
    <div className="pg-stack pg-stack--tight">
      <span className="pg-small pg-muted">Live body keys</span>
      <span className="pg-actions">
        {keys.length ? keys.map((k) => <Badge key={k} tone="outline">{k}</Badge>) : <span className="pg-muted">(empty)</span>}
      </span>
    </div>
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
