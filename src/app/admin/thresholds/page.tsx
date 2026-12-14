// A3 Thresholds: the live threshold values decisions run on (claims, renewals), with version history. A change is
// made here as a new draft from the live values, then tested, approved by the claims manager (never the author) and
// scheduled. The outer bounds are shown but cannot be changed from this form.
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { read } from '@/server/command';
import { formatINR } from '@/server/core/money';
import { requirePageRole } from '@/server/portal';
import { adminThresholds, configStateTone, type AdminConfigVersion, type AdminRuleGroup } from '@/server/read/admin';
import { Amount, Badge, Card, CardBody, CardHeader, EmptyState, KeyValueList, PageHeader, StatusChip, Timeline, type KeyValueItem, type TimelineItem } from '@/ui';
import { adminConfigActivity } from '@/server/read/admin-overview';
import { ownerCandidates, type OwnerCandidate } from '@/server/domain/ownership';
import { fieldLabel, thresholdFields } from '@/server/domain/admin-config-form';
import { ChangeFeed, configStateLabel, configTitle } from '../AdminWidgets';
import { OwnerChange } from '../ownership/OwnerChange';
import { ConfigLifecycle } from '../ConfigLifecycle';
import { ThresholdEditForm } from './ThresholdEditForm';

const ACTIONABLE = new Set(['draft', 'tested', 'approved']);

export const metadata: Metadata = { title: 'Thresholds' };
export const dynamic = 'force-dynamic';

export default async function AdminThresholdsPage() {
  const actor = await requirePageRole('admin', 'threshold_owner');
  const [groups, activity, people] = await Promise.all([
    read((db) => adminThresholds(db)),
    read((db) => adminConfigActivity(db, 'threshold')),
    read((db) => ownerCandidates(db)),
  ]);
  const canEdit = actor.roles.includes('threshold_owner');

  return (
    <div className="pg">
      <PageHeader
        title="Thresholds"
        subtitle="The caps, limits and sampling rates decisions run on. A change is a new version. Only one is live at a time."
      />

      <div className="pg-split ad-split">
      {groups.length ? (
        <div className="pg-stack">
          {groups.map((g) => <ThresholdCard key={g.key} group={g} people={people} me={actor.id} canEdit={canEdit} />)}
        </div>
      ) : (
        <EmptyState title="No thresholds configured" body="Threshold sets appear here once a threshold owner drafts one." icon="sliders" />
      )}

      <aside className="ad-side" aria-label="Recent threshold changes">
        <Card>
          <CardHeader title="Recent changes" subtitle="Latest version activity across all threshold sets." icon="history" />
          <CardBody>
            {activity.recent.length
              ? <ChangeFeed label="Recent threshold changes" rows={activity.recent.map((r) => ({ id: r.id, title: configTitle('threshold', r.key), version: r.version, state: r.state, reason: r.reason, authorName: r.authorName, at: r.at }))} />
              : <EmptyState title="No changes yet" compact />}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="How changes go live" icon="shield-check" />
          <CardBody>
            <p className="ad-note">Change the values and save a draft. Run the replay test to see which recent decisions would change. The claims manager approves it in Approvals, then you schedule when it goes live. Nobody approves their own change.</p>
          </CardBody>
        </Card>
      </aside>
      </div>
    </div>
  );
}

function ThresholdCard({ group, people, me, canEdit }: { group: AdminRuleGroup; people: OwnerCandidate[]; me: string; canEdit: boolean }) {
  const { key, live, versions } = group;
  const pending = versions.filter((v) => ACTIONABLE.has(v.state));
  const myDraft = pending.find((v) => v.state === 'draft' && v.author === me) ?? null;
  const otherInFlight = pending.find((v) => v !== myDraft) ?? null;
  const owned = live ?? versions[0];
  const base = myDraft ?? live;
  const bounds = (live?.body as { outerBounds?: Record<string, number> } | undefined)?.outerBounds;
  return (
    <Card aria-labelledby={`thr-${key}`}>
      <CardHeader
        id={`thr-${key}`}
        title={configTitle('threshold', key)}
        icon="sliders"
        actions={live ? <StatusChip tone="good" size="sm">v{live.version} live</StatusChip> : <StatusChip tone="warning" size="sm">No live version</StatusChip>}
      />
      <CardBody className="pg-stack">
        {live ? (
          <>
            <h3 className="pg-section-title">Live values (version {live.version})</h3>
            <KeyValueList columns={2} items={scalarItems(live.body)} />
          </>
        ) : null}

        <div className="pg-stack pg-stack--tight">
          <span className="pg-small pg-muted">Business owner</span>
          <strong>{owned?.businessOwnerName ?? <span className="pg-muted">Not named</span>}</strong>
          <OwnerChange kind="threshold" configKey={key} currentId={owned?.businessOwnerId ?? null} options={people} />
        </div>

        {canEdit && base ? (
          myDraft || !otherInFlight ? (
            <details open={Boolean(myDraft)}>
              <summary className="pg-section-title">{myDraft ? `Edit your draft (version ${myDraft.version})` : 'Change values'}</summary>
              <div className="pg-stack pg-stack--tight" style={{ marginTop: 'var(--space-3)' }}>
                {myDraft ? <span className="pg-small pg-muted">Reason: {myDraft.reason}</span> : null}
                {bounds ? (
                  <span className="pg-small pg-muted">
                    Outer bounds, which no change can cross: {Object.entries(bounds).map(([k, v]) => `${fieldLabel(k)} ${/Paise$/.test(k) ? formatINR(v) : v}`).join(', ')}.
                  </span>
                ) : null}
                <ThresholdEditForm configKey={key} fields={thresholdFields(base.body)} draftId={myDraft?.id ?? null} />
              </div>
            </details>
          ) : (
            <p className="pg-small pg-muted">Version {otherInFlight?.version} is already in progress. Finish or withdraw it before starting another change.</p>
          )
        ) : null}

        {pending.length ? (
          <div className="pg-stack pg-stack--tight">
            <h3 className="pg-section-title">Changes in progress</h3>
            {pending.map((v) => (
              <div key={v.id} className="pg-stack pg-stack--tight">
                <span className="pg-cluster" style={{ gap: 'var(--space-2)' }}>
                  <strong>Version {v.version}</strong>
                  <StatusChip tone={configStateTone(v.state)} size="sm">{configStateLabel(v.state)}</StatusChip>
                  <span className="pg-small pg-muted">{v.reason}</span>
                </span>
                <span className="pg-small pg-muted">Written by {v.author === me ? 'you' : (v.authorName ?? 'another person')}. Business owner: {v.businessOwnerName ?? 'not named'}.</span>
                <ConfigLifecycle id={v.id} kind="threshold" state={v.state} mine={v.author === me} />
              </div>
            ))}
          </div>
        ) : null}

        <h3 className="pg-section-title">Version history</h3>
        <Timeline label={`Version history for ${configTitle('threshold', key)}`} items={versions.map(toTimelineItem)} />
      </CardBody>
    </Card>
  );
}

/** Top-level scalar entries of a threshold body, money/percent-aware; nested objects and arrays are summarised. */
function scalarItems(body: Record<string, unknown>): KeyValueItem[] {
  return Object.entries(body).filter(([k]) => k !== 'outerBounds').map(([k, v]) => ({ label: fieldLabel(k), value: renderValue(k, v) }));
}

function renderValue(key: string, v: unknown): ReactNode {
  if (typeof v === 'number') {
    if (/paise$/i.test(key)) return <Amount paise={v} />;
    if (/percent/i.test(key)) return <span className="pg-num">{v}%</span>;
    if (/days$/i.test(key)) return <span className="pg-num">{v} days</span>;
    return <span className="pg-num">{v}</span>;
  }
  if (typeof v === 'boolean') return <StatusChip tone={v ? 'good' : 'neutral'} size="sm">{v ? 'On' : 'Off'}</StatusChip>;
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return <span className="pg-num">{v.join(', ')}</span>;
  if (v && typeof v === 'object') {
    const entries = Object.entries(v as Record<string, unknown>).filter(([, x]) => typeof x === 'number') as Array<[string, number]>;
    if (!entries.length) return <Badge tone="outline">{Object.keys(v).length} fields</Badge>;
    return (
      <span className="pg-stack pg-stack--tight">
        {entries.map(([k, x]) => <span key={k} className="pg-small">{fieldLabel(k)}: {/paise$/i.test(key) || /paise$/i.test(k) ? <Amount paise={x} /> : <span className="pg-num">{x}</span>}</span>)}
      </span>
    );
  }
  return <span className="pg-muted">None</span>;
}

function toTimelineItem(v: AdminConfigVersion): TimelineItem {
  const when = v.liveAt ?? v.approvedAt ?? v.createdAt;
  return {
    id: v.id,
    at: when,
    state: v.state === 'live' ? 'current' : v.state === 'retired' ? 'done' : 'upcoming',
    title: (
      <span className="pg-cluster" style={{ gap: 'var(--space-2)' }}>
        <strong>Version {v.version}</strong>
        <StatusChip tone={configStateTone(v.state)} size="sm">{configStateLabel(v.state)}</StatusChip>
      </span>
    ),
    actorLabel: v.approver && v.state !== 'draft' ? `by ${v.authorName ?? 'author'}, approved by ${v.approverName ?? 'a second person'}` : `by ${v.authorName ?? 'author'}`,
    detail: <span className="pg-small pg-muted">{v.reason}. Business owner: {v.businessOwnerName ?? 'not named'}.</span>,
  };
}
