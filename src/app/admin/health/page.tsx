// A8 Ops health: kill switches, active catastrophe events, messaging channels and the core policy system. Each pause
// switch stops one kind of automatic decision; pausing or resuming one needs a reason and the typed confirmation, and
// is audited. The clock shift shows only where this environment allows it.
import type { Metadata } from 'next';
import { formatDateTime } from '@/i18n';
import { read } from '@/server/command';
import { demoState, requirePageRole } from '@/server/portal';
import { canSetKillSwitch } from '@/server/domain/kill-switches';
import { adminHealth } from '@/server/read/admin';
import { Alert, Badge, Card, CardBody, CardHeader, DataTable, EmptyState, PageHeader, StatTile, StatusChip, type DataTableColumn } from '@/ui';
import { ClockOffsetForm, DeclareCatastropheForm, EndCatastropheForm, KillSwitchDialog } from './HealthControls';
import { ChannelsPanel } from './ChannelsPanel';
import { messagingHealth } from './channels';
import { CorePolicyPanel, corePolicyHealth } from './CorePolicyPanel';

export const metadata: Metadata = { title: 'System health' };
export const dynamic = 'force-dynamic';

export default async function AdminHealthPage() {
  const actor = await requirePageRole('admin', 'integration_admin', 'security_admin');
  const canPause = canSetKillSwitch(actor);
  const [data, messaging, core, demo] = await Promise.all([
    read((db) => adminHealth(db)),
    read((db) => messagingHealth(db)),
    read((db, at) => corePolicyHealth(db, at)),
    demoState(),
  ]);

  const activeSwitches = data.killSwitches.filter((k) => k.active).length;
  const activeCats = data.catastrophes.filter((c) => c.active);
  const queueTotal = data.queues.reduce((n, q) => n + q.open + q.inProgress, 0);

  return (
    <div className="pg">
      <PageHeader title="System health" subtitle="Kill switches, catastrophe mode, messaging channels and the core policy system." />

      <section aria-label="Health summary" className="pg-grid pg-grid--tiles">
        <StatTile label="Active kill switches" value={activeSwitches} tone={activeSwitches ? 'critical' : 'good'} icon="power" />
        <StatTile label="Active catastrophes" value={activeCats.length} tone={activeCats.length ? 'warning' : 'good'} icon="alert" />
        <StatTile label="Items in work queues" value={queueTotal} icon="inbox" />
      </section>

      {activeCats.length ? (
        <Alert tone="warning" icon="alert" title={`${activeCats.length} catastrophe event${activeCats.length === 1 ? '' : 's'} active`}>
          Relaxations (document grace, survey waivers) may apply in the affected regions:{' '}
          {activeCats.map((c) => `${c.name} (${c.regions.join(', ')})`).join('; ')}.
        </Alert>
      ) : null}

      <div className="pg-split ad-split pg-flow">
        <div className="pg-stack">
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
                  { key: 'scope', header: 'Scope', render: (k) => <Badge tone="outline">{k.scope === 'all' ? 'Everywhere' : k.scope}</Badge> },
                  { key: 'state', header: 'State', render: (k) => <StatusChip tone={k.active ? 'warning' : 'good'} size="sm">{k.active ? 'Paused' : 'Running'}</StatusChip> },
                  { key: 'reason', header: 'Reason', hideBelow: 'md', render: (k) => k.reason ?? <span className="pg-muted">—</span> },
                  {
                    key: 'action', header: 'Action',
                    render: (k) => !canPause
                      ? <span className="pg-small pg-muted">A claims manager or security admin</span>
                      : <KillSwitchDialog decisionPoint={k.decisionPoint} scope={k.scope} active={k.active} label={k.label} effect={k.effect ?? null} />,
                  },
                ] satisfies DataTableColumn<(typeof data.killSwitches)[number]>[]}
              />
            </CardBody>
          </Card>
        </div>

        <div className="ad-side">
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
                        {c.active ? <EndCatastropheForm code={c.code} /> : null}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : <EmptyState title="No catastrophe events" icon="alert" compact />}
            </CardBody>
          </Card>

          <Card as="aside">
            <CardHeader
              title={demo.enabled ? 'Clock and catastrophe controls' : 'Catastrophe controls'}
              subtitle={demo.enabled ? 'Shift the system clock or declare catastrophe mode.' : 'Declare catastrophe mode for the affected regions.'}
              icon="settings"
            />
            <CardBody className="pg-stack">
              {demo.enabled ? <ClockOffsetForm /> : null}
              <DeclareCatastropheForm />
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
