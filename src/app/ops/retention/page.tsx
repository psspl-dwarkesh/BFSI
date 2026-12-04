import { now as clockNow } from '@/server/clock';
// O9 · Retention — red/amber retention cases with their playbook, party and renewal link, plus the
// claims-to-renewal signals feeding the risk score.
import type { Metadata } from 'next';
import { formatDate, formatRelative } from '@/i18n';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { opsRetention } from '@/server/read/ops';
import { opsRetentionMix } from '@/server/read/ops-overview';
import { BarChart, Badge, Card, CardBody, CardHeader, DataTable, Donut, EmptyState, Meter, PageHeader, StatTile, StatusChip, type DataTableColumn } from '@/ui';
import { RETENTION_PLAYBOOK_LABELS, titleCase } from '../labels';
import { RetentionActions } from './RetentionActions';

export const metadata: Metadata = { title: 'Retention' };
export const dynamic = 'force-dynamic';

const CLASS_TONE = { red: 'critical', amber: 'warning', green: 'good' } as const;
const EFFECT_TONE: Record<string, 'critical' | 'warning' | 'neutral' | 'good'> = {
  strong_increase: 'critical', increase: 'warning', neutral: 'neutral', decrease: 'good',
};

export default async function OpsRetentionPage() {
  const actor = await requirePageRole('ops', 'retention_specialist', 'claims_manager', 'renewal_ops');
  const { cases, signals, mix } = await read(async (db, at) => {
    const [r, mix] = await Promise.all([opsRetention(db), opsRetentionMix(db, at)]);
    return { ...r, mix };
  });
  const CLASS_ORDER = ['red', 'amber', 'green'];
  const classSegments = [...mix.byClass].sort((a, b) => CLASS_ORDER.indexOf(a.class) - CLASS_ORDER.indexOf(b.class)).map((c) => ({ label: titleCase(c.class), value: c.count }));
  const playbookData = mix.byPlaybook.map((p) => ({ label: RETENTION_PLAYBOOK_LABELS[p.playbook] ?? titleCase(p.playbook), value: p.count }));
  const outcomeData = mix.outcomes.map((o) => ({ label: titleCase(o.outcome), value: o.count }));
  const contactPct = cases.length ? Math.round((mix.contacted / cases.length) * 100) : null;
  const effectCount = (e: string) => signals.filter((s) => s.effect === e || (e === 'increase' && s.effect === 'strong_increase')).length;
  const canLog = actor.roles.includes('retention_specialist') || actor.roles.includes('grievance_officer');
  const now = (await clockNow()).getTime();
  const red = cases.filter((c) => c.class === 'red').length;

  const caseCols: DataTableColumn<(typeof cases)[number]>[] = [
    { key: 'class', header: 'Risk', rowHeader: true, render: (c) => <StatusChip tone={CLASS_TONE[c.class]} size="sm">{titleCase(c.class)}</StatusChip> },
    { key: 'partyName', header: 'Customer', render: (c) => c.partyName },
    { key: 'playbook', header: 'Playbook', render: (c) => RETENTION_PLAYBOOK_LABELS[c.playbook] ?? titleCase(c.playbook) },
    { key: 'renewal', header: 'Renewal', hideBelow: 'md', render: (c) => (c.renewalNo ? <span className="pg-num">{c.renewalNo}</span> : <span className="pg-muted">—</span>) },
    { key: 'renewalStatus', header: 'Renewal status', hideBelow: 'md', render: (c) => (c.renewalStatus ? titleCase(c.renewalStatus) : '—') },
    { key: 'status', header: 'Case', render: (c) => <Badge tone="outline">{titleCase(c.status)}</Badge> },
    {
      key: 'firstContact', header: 'First contact', align: 'end', hideBelow: 'sm',
      render: (c) => (c.firstContactAt
        ? <span className="pg-small pg-muted">Done {formatDate(c.firstContactAt)}</span>
        : <StatusChip tone={Date.parse(c.firstContactDueAt) < now ? 'critical' : 'warning'} size="sm" icon="clock">{formatRelative(c.firstContactDueAt, 'en', now)}</StatusChip>),
    },
    { key: 'action', header: 'Action', render: (c) => <RetentionActions caseId={c.id} canLog={canLog} /> },
  ];

  return (
    <div className="pg">
      <PageHeader title="Retention" subtitle="Save cases for at-risk customers, highest risk first, with the signals behind the score." />
      <div className="ops-kpis">
        <StatTile label="Open cases" value={cases.length} icon="activity" />
        <StatTile label="Red" value={red} tone={red ? 'critical' : 'neutral'} icon="alert" />
        <StatTile label="First contact overdue" value={mix.firstContactOverdue} tone={mix.firstContactOverdue ? 'critical' : 'good'} icon="clock" />
        <StatTile label="Contacted" value={mix.contacted} tone="good" icon="phone" />
        <StatTile label="Active signals" value={signals.length} icon="trend-up" hint={`${effectCount('increase')} raising risk`} />
      </div>

      <div className="ops-split">
      <div className="pg-stack pg-stack--loose">
      <Card>
        <CardHeader title="Retention cases" icon="activity" />
        <CardBody>
          <DataTable caption="Retention cases" captionHidden rowKey={(c) => c.id} rows={cases}
            empty={<EmptyState title="No open retention cases" body="At-risk customers surface here as renewals approach." icon="activity" compact />} columns={caseCols} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Claims-to-renewal signals" icon="trend-up" subtitle="What is pushing renewal risk up or down" />
        <CardBody>
          {signals.length ? (
            <ul className="pg-list pg-list--divided" role="list">
              {signals.map((s) => (
                <li key={s.id} className="pg-cluster pg-cluster--between">
                  <span>{s.partyName} <span className="pg-muted pg-small">· {s.detail ?? titleCase(s.code)}</span></span>
                  <span className="pg-cluster">
                    <StatusChip tone={EFFECT_TONE[s.effect] ?? 'neutral'} size="sm">{titleCase(s.effect)}</StatusChip>
                    <Badge tone="outline">weight {s.weight}</Badge>
                  </span>
                </li>
              ))}
            </ul>
          ) : <EmptyState title="No active signals" compact icon="trend-up" />}
        </CardBody>
      </Card>
      </div>
        <div className="ops-side">
          <Card><CardBody>
            {classSegments.length
              ? <Donut title="Open cases by risk" segments={classSegments} centerLabel="Cases" />
              : <EmptyState title="No open cases" compact icon="activity" />}
          </CardBody></Card>
          <Card>
            <CardHeader title="Outreach" icon="phone" />
            <CardBody>
              {contactPct != null
                ? <Meter label="Cases with first contact made" value={contactPct} tone={contactPct >= 80 ? 'good' : contactPct >= 50 ? 'warning' : 'critical'}
                    hint={`${mix.contacted} of ${cases.length} open cases`} bands={[{ upTo: 49, label: 'Low' }, { upTo: 79, label: 'Fair' }, { upTo: 100, label: 'Good' }]} />
                : <EmptyState title="No open cases" compact icon="phone" />}
            </CardBody>
          </Card>
          <Card><CardBody>
            {playbookData.length
              ? <BarChart title="Open cases by playbook" data={playbookData} categoryLabel="Playbook" valueLabel="Cases" />
              : <EmptyState title="No open cases" compact icon="list" />}
          </CardBody></Card>
          <Card><CardBody>
            {outcomeData.length
              ? <BarChart title="Closed cases by outcome" data={outcomeData} categoryLabel="Outcome" valueLabel="Cases" />
              : <EmptyState title="No closed cases yet" body="Outcomes appear once a save case is closed." compact icon="check-circle" />}
          </CardBody></Card>
        </div>
      </div>
    </div>
  );
}
