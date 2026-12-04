// A3 Thresholds: the live threshold values decisions run on (claims, renewals), with version history and any
// draft awaiting four-eyes approval (author must differ from approver). Read-only this pass.
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { formatDateTime } from '@/i18n';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { adminThresholds, configStateTone, type AdminConfigVersion, type AdminRuleGroup } from '@/server/read/admin';
import { Alert, Amount, Badge, Card, CardBody, CardHeader, EmptyState, KeyValueList, PageHeader, StatusChip, Timeline, type KeyValueItem, type TimelineItem } from '@/ui';
import { ConfigLifecycle } from '../ConfigLifecycle';

const ACTIONABLE = new Set(['draft', 'tested', 'approved']);

export const metadata: Metadata = { title: 'Thresholds' };
export const dynamic = 'force-dynamic';

export default async function AdminThresholdsPage() {
  await requirePageRole('admin', 'threshold_owner');
  const groups = await read((db) => adminThresholds(db));

  return (
    <div className="pg">
      <PageHeader
        title="Thresholds"
        subtitle="The caps, limits and sampling rates decisions run on. A change is a new version; only one is live at a time."
      />

      {groups.length ? (
        <div className="pg-stack">
          {groups.map((g) => <ThresholdCard key={g.key} group={g} />)}
        </div>
      ) : (
        <EmptyState title="No thresholds configured" body="Threshold sets appear here once a threshold owner drafts one." icon="sliders" />
      )}
      <p className="pg-sample">Sample data · every threshold value here is invented for the demo.</p>
    </div>
  );
}

function ThresholdCard({ group }: { group: AdminRuleGroup }) {
  const { key, live, versions } = group;
  const draft = versions.find((v) => v.state === 'draft');
  const pending = versions.filter((v) => ACTIONABLE.has(v.state));
  return (
    <Card aria-labelledby={`thr-${key}`}>
      <CardHeader
        id={`thr-${key}`}
        title={`threshold / ${key}`}
        icon="sliders"
        actions={live ? <StatusChip tone="good" size="sm">v{live.version} live</StatusChip> : <StatusChip tone="warning" size="sm">no live version</StatusChip>}
      />
      <CardBody className="pg-stack">
        {live ? (
          <>
            <h3 className="pg-section-title">Live values (version {live.version})</h3>
            <KeyValueList columns={2} items={scalarItems(live.body)} />
          </>
        ) : null}

        {draft ? (
          <Alert tone="warning" title={`Draft version ${draft.version} awaiting approval`} icon="clock">
            <div className="pg-stack pg-stack--tight">
              <span>{draft.reason}</span>
              <span className="pg-small">
                Authored by <strong>{draft.authorName ?? draft.author}</strong>.{' '}
                {draft.approver
                  ? <>Approved by <strong>{draft.approverName ?? draft.approver}</strong>.</>
                  : <>Needs a different person to approve it (four-eyes) before it can go live.</>}
              </span>
            </div>
          </Alert>
        ) : null}

        {pending.length ? (
          <div className="pg-stack pg-stack--tight">
            <h3 className="pg-section-title">Move a change through its lifecycle</h3>
            {pending.map((v) => (
              <div key={v.id} className="pg-stack pg-stack--tight">
                <span className="pg-cluster" style={{ gap: '0.5rem' }}>
                  <strong>Version {v.version}</strong>
                  <StatusChip tone={configStateTone(v.state)} size="sm">{v.state}</StatusChip>
                </span>
                <ConfigLifecycle id={v.id} kind="threshold" state={v.state} />
              </div>
            ))}
            <p className="pg-small pg-muted">Four-eyes: the approver must be a different person from the author. The database enforces it.</p>
          </div>
        ) : null}

        <h3 className="pg-section-title">Version history</h3>
        <Timeline label={`Version history for ${key}`} items={versions.map(toTimelineItem)} />
      </CardBody>
    </Card>
  );
}

/** Top-level scalar entries of a threshold body, money/percent-aware; nested objects and arrays are summarised. */
function scalarItems(body: Record<string, unknown>): KeyValueItem[] {
  return Object.entries(body).map(([k, v]) => ({ label: humanise(k), value: renderValue(k, v) }));
}

function renderValue(key: string, v: unknown): ReactNode {
  if (typeof v === 'number') {
    if (/paise$/i.test(key)) return <Amount paise={v} />;
    if (/percent$/i.test(key)) return <span className="pg-num">{v}%</span>;
    return <span className="pg-num">{v}</span>;
  }
  if (typeof v === 'boolean') return <StatusChip tone={v ? 'good' : 'neutral'} size="sm">{v ? 'on' : 'off'}</StatusChip>;
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return <Badge tone="outline">{v.length} values</Badge>;
  if (v && typeof v === 'object') return <Badge tone="outline">{Object.keys(v).length} fields</Badge>;
  return <span className="pg-muted">—</span>;
}

function humanise(k: string): string {
  return k.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/Paise$/, '').replace(/^./, (c) => c.toUpperCase()).trim();
}

function toTimelineItem(v: AdminConfigVersion): TimelineItem {
  const when = v.liveAt ?? v.approvedAt ?? v.createdAt;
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
    actorLabel: v.approver && v.state !== 'draft' ? `by ${v.authorName ?? 'author'}, approved by ${v.approverName ?? v.approver}` : `by ${v.authorName ?? v.author}`,
    detail: <span className="pg-small pg-muted">{v.reason}{when ? ` · ${formatDateTime(when)}` : ''}</span>,
  };
}
