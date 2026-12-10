// A8 Ops health: platform settings (demo mode, clock offset, failure toggles), kill switches, active catastrophe
// events, work-queue depths and recent domain-event volume. Each pause switch stops one kind of automatic decision;
// pausing or resuming one needs the typed confirmation and is audited.
import type { Metadata } from 'next';
import { formatDateTime } from '@/i18n';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { canSetKillSwitch } from '@/server/domain/kill-switches';
import { adminHealth } from '@/server/read/admin';
import { adminEventInsights } from '@/server/read/admin-overview';
import { Alert, Badge, BarChart, Card, CardBody, CardHeader, DataTable, EmptyState, KeyValueList, KillSwitchConfirm, PageHeader, StatTile, StatusChip, SubmitButton, type DataTableColumn, type KeyValueItem } from '@/ui';
import { DayBars } from '../AdminWidgets';
import { setKillSwitchAction, endCatastropheAction } from './actions';
import { killSwitchPhrase } from './phrase';
import { ClockOffsetForm, DeclareCatastropheForm } from './HealthControls';
import { ChannelsPanel } from './ChannelsPanel';
import { messagingHealth } from './channels';
import { CorePolicyPanel, corePolicyHealth } from './CorePolicyPanel';

export const metadata: Metadata = { title: 'System health' };
export const dynamic = 'force-dynamic';

export default async function AdminHealthPage() {
  const actor = await requirePageRole('admin', 'integration_admin', 'security_admin');
  const canPause = canSetKillSwitch(actor);
  const [data, events, messaging, core] = await Promise.all([
    read((db, at) => adminHealth(db, at.toISOString())),
    read((db, at) => adminEventInsights(db, at.toISOString())),
    read((db) => messagingHealth(db)),
    read((db, at) => corePolicyHealth(db, at)),
  ]);

  const activeSwitches = data.killSwitches.filter((k) => k.active).length;
  const activeCats = data.catastrophes.filter((c) => c.active);
  const queueTotal = data.queues.reduce((n, q) => n + q.open + q.inProgress, 0);

  const settingItems: KeyValueItem[] = data.settings.map((s) => ({
    label: s.key.replace(/_/g, ' '),
    value: formatSettingValue(s.value),
    hint: s.updatedAt ? `updated ${formatDateTime(s.updatedAt)}` : undefined,
  }));

  return (
    <div className="pg">
      <PageHeader title="System health" subtitle="Platform settings, kill switches, catastrophe mode, messaging channels, the core policy system, queue depths and event volume." />

      <section aria-label="Health summary" className="pg-grid pg-grid--tiles">
        <StatTile label="Active kill switches" value={activeSwitches} tone={activeSwitches ? 'critical' : 'good'} icon="power" />
        <StatTile label="Active catastrophes" value={activeCats.length} tone={activeCats.length ? 'warning' : 'good'} icon="alert" />
        <StatTile label="Items in work queues" value={queueTotal} icon="inbox" />
        <StatTile label="Domain events (7 days)" value={data.domainEventsRecent} hint={`${data.domainEventsTotal} total`} icon="activity" trend={events.perDay.map((d) => d.count)} trendLabel="Domain events per day, last 7 days" />
        <StatTile label="Kill switches defined" value={data.killSwitches.length} icon="toggle" hint={`${data.killSwitches.length - activeSwitches} running`} />
      </section>

      {activeCats.length ? (
        <Alert tone="warning" icon="alert" title={`${activeCats.length} catastrophe event${activeCats.length === 1 ? '' : 's'} active`}>
          Relaxations (document grace, survey waivers) may apply in the affected regions:{' '}
          {activeCats.map((c) => `${c.name} (${c.regions.join(', ')})`).join('; ')}.
        </Alert>
      ) : null}

      <div className="pg-split ad-split pg-flow">
        <div className="pg-stack">
          <Card>
            <CardHeader title="Platform settings" icon="settings" />
            <CardBody>
              {settingItems.length ? <KeyValueList items={settingItems} /> : <EmptyState title="No settings" compact />}
            </CardBody>
          </Card>

          <ChannelsPanel data={messaging} />

          <CorePolicyPanel data={core} />

          <Card>
            <CardHeader title="Kill switches" subtitle="Pause one kind of automatic decision at once. While paused, every case at that point goes to a person." icon="power" />
            <CardBody>
              <DataTable
                caption="Kill switches"
                captionHidden
                rowKey={(k) => `${k.decisionPoint}:${k.scope}`}
                rows={data.killSwitches}
                empty={<EmptyState title="No kill switches" icon="power" compact />}
                columns={[
                  { key: 'dp', header: 'Decision point', rowHeader: true, render: (k) => <span className="pg-stack pg-stack--tight"><strong>{k.label}</strong>{k.whenPaused ? <span className="pg-small pg-muted">{k.whenPaused}</span> : null}</span> },
                  { key: 'scope', header: 'Scope', render: (k) => <Badge tone="outline">{k.scope}</Badge> },
                  { key: 'state', header: 'State', render: (k) => <StatusChip tone={k.active ? 'warning' : 'good'} size="sm">{k.active ? 'Paused' : 'Running'}</StatusChip> },
                  { key: 'reason', header: 'Reason', hideBelow: 'md', render: (k) => k.reason ?? <span className="pg-muted">—</span> },
                  {
                    key: 'action', header: 'Action',
                    render: (k) => !canPause ? <span className="pg-small pg-muted">A claims manager or security admin</span> : (
                      <KillSwitchConfirm
                        triggerLabel={k.active ? 'Resume' : 'Pause'}
                        triggerVariant={k.active ? 'secondary' : 'danger'}
                        title={`${k.active ? 'Resume' : 'Pause'}: ${k.label}`}
                        description={<p>Scope: {k.scope}. {k.active ? 'Automatic decisions at this point resume.' : (k.effect ?? 'Automatic decisions at this point stop until resumed.')}</p>}
                        confirmPhrase={killSwitchPhrase(!k.active)}
                        confirmLabel={k.active ? 'Resume' : 'Pause'}
                        action={setKillSwitchAction}
                        hiddenFields={{ decisionPoint: k.decisionPoint, scope: k.scope, active: String(!k.active) }}
                      />
                    ),
                  },
                ] satisfies DataTableColumn<(typeof data.killSwitches)[number]>[]}
              />
            </CardBody>
          </Card>
        </div>

        <div className="ad-side">
          <Card>
            <CardHeader title="Event volume" subtitle="Domain events per day, last 7 days." icon="activity" />
            <CardBody>
              <DayBars data={events.perDay} label="Domain events" unit="events" />
            </CardBody>
          </Card>

          <Card>
            <CardBody>
              {events.topTypes.length ? (
                <BarChart
                  title="Busiest event types"
                  description="Most frequent domain events in the last 7 days."
                  data={events.topTypes.map((t) => ({ label: t.label.replace(/[._]/g, ' '), value: t.count }))}
                  categoryLabel="Event type"
                  valueLabel="Events"
                />
              ) : <EmptyState title="No events this week" compact />}
            </CardBody>
          </Card>

          <Card as="aside">
            <CardHeader title="Work-queue depths" subtitle="Open and in-progress tasks by queue." icon="inbox" />
            <CardBody>
              {data.queues.length ? (
                <DataTable
                  caption="Queue depths"
                  captionHidden
                  rowKey={(q) => q.queueRole}
                  rows={data.queues}
                  columns={[
                    { key: 'role', header: 'Queue', rowHeader: true, render: (q) => q.queueRole.replace(/_/g, ' ') },
                    { key: 'open', header: 'Open', align: 'end', render: (q) => <span className="pg-num">{q.open}</span> },
                    { key: 'prog', header: 'In progress', align: 'end', render: (q) => <span className="pg-num">{q.inProgress}</span> },
                  ] satisfies DataTableColumn<(typeof data.queues)[number]>[]}
                />
              ) : <EmptyState title="No queued work" icon="inbox" compact />}
            </CardBody>
          </Card>

          <Card as="aside">
            <CardHeader title="Catastrophe events" icon="alert" />
            <CardBody>
              {data.catastrophes.length ? (
                <ul className="pg-list pg-list--divided" role="list">
                  {data.catastrophes.map((c) => (
                    <li key={c.id} className="pg-cluster pg-cluster--between">
                      <span className="pg-stack pg-stack--tight">
                        <strong>{c.name}</strong>
                        <span className="pg-small pg-muted pg-num">{c.code} · {c.regions.join(', ')} · declared {formatDateTime(c.declaredAt)}</span>
                      </span>
                      <span className="pg-cluster" style={{ gap: '0.5rem' }}>
                        <StatusChip tone={c.active ? 'warning' : 'neutral'} size="sm">{c.active ? 'Active' : 'Ended'}</StatusChip>
                        {c.active ? (
                          <form action={endCatastropheAction}>
                            <input type="hidden" name="code" value={c.code} />
                            <SubmitButton size="sm" variant="secondary" pendingLabel="Ending…">End</SubmitButton>
                          </form>
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : <EmptyState title="No catastrophe events" icon="alert" compact />}
            </CardBody>
          </Card>

          <Card as="aside">
            <CardHeader title="Clock and catastrophe controls" subtitle="Shift the system clock or declare catastrophe mode. Clock shifts only work where this environment allows them." icon="settings" />
            <CardBody className="pg-stack">
              <ClockOffsetForm />
              <DeclareCatastropheForm />
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}

function formatSettingValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'boolean') return value ? 'on' : 'off';
  if (typeof value === 'number' || typeof value === 'string') return String(value);
  return JSON.stringify(value);
}
