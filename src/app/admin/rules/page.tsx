// A2 Rules studio: every rule_set configuration, grouped by key, with its full version lifecycle
// (draft → tested → approved → scheduled → live → retired). The live version is highlighted. Read-only this pass.
import type { Metadata } from 'next';
import { formatDateTime } from '@/i18n';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { adminRules, configStateTone, type AdminConfigVersion, type AdminRuleGroup } from '@/server/read/admin';
import { Badge, Card, CardBody, CardHeader, EmptyState, PageHeader, StatusChip, Timeline, type TimelineItem } from '@/ui';
import { ConfigLifecycle } from '../ConfigLifecycle';

export const metadata: Metadata = { title: 'Rules studio' };
export const dynamic = 'force-dynamic';

const LIFECYCLE = ['draft', 'tested', 'approved', 'scheduled', 'live', 'retired'] as const;

export default async function AdminRulesPage() {
  await requirePageRole('admin', 'rules_configurator');
  const groups = await read((db) => adminRules(db));

  return (
    <div className="pg">
      <PageHeader
        title="Rules studio"
        subtitle="Each rule set is versioned. Only one version is live; decisions record the exact version they used."
      />

      {LIFECYCLE.length ? (
        <Card>
          <CardBody className="pg-cluster">
            <span className="pg-small pg-muted">Lifecycle:</span>
            {LIFECYCLE.map((s, i) => (
              <span key={s} className="pg-cluster" style={{ gap: '0.35rem' }}>
                <StatusChip tone={configStateTone(s)} size="sm">{s}</StatusChip>
                {i < LIFECYCLE.length - 1 ? <span className="pg-muted" aria-hidden="true">→</span> : null}
              </span>
            ))}
          </CardBody>
        </Card>
      ) : null}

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
              <CardBody className="pg-stack">
                {g.live ? <LiveBody live={g.live} /> : null}
                <InFlight group={g} kind="rule_set" />
                <h3 className="pg-section-title">Version history</h3>
                <Timeline label={`Version history for ${g.key}`} items={g.versions.map(toTimelineItem)} />
              </CardBody>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState
          title="No rule sets configured"
          body="Rule sets appear here once a rules configurator drafts one. The demo seeds the renewal add-on rule set."
          icon="sliders"
        />
      )}
      <p className="pg-sample">Sample data · the rule sets and their versions are invented for the demo.</p>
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
      <span className="pg-small pg-muted">
        {v.reason}
        {when ? ` · ${formatDateTime(when)}` : ''}
      </span>
    ),
  };
}
