// A4 Message templates: the approved communication templates, their category, channels and compliance state.
// Read-only this pass.
import type { Metadata } from 'next';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { adminTemplates, configStateTone } from '@/server/read/admin';
import { Badge, BarChart, Card, CardBody, CardHeader, DataTable, Donut, EmptyState, PageHeader, StatTile, StatusChip, type DataTableColumn } from '@/ui';
import { adminConfigActivity } from '@/server/read/admin-overview';
import { ownerCandidates } from '@/server/domain/ownership';
import { ChangeFeed } from '../AdminWidgets';
import { OwnerChange } from '../ownership/OwnerChange';
import { ConfigLifecycle } from '../ConfigLifecycle';

export const metadata: Metadata = { title: 'Message templates' };
export const dynamic = 'force-dynamic';

type TemplateDraft = { id: string; key: string; version: number; state: string; reason: string; owner: string | null };

const CATEGORY_TONE: Record<string, 'accent' | 'brand' | 'outline' | 'neutral'> = {
  service: 'accent', transactional: 'brand', renewal: 'accent', statutory: 'outline', marketing: 'neutral',
};

export default async function AdminTemplatesPage() {
  await requirePageRole('admin', 'template_admin');
  const [rows, drafts, activity, people] = await Promise.all([
    read((db) => adminTemplates(db)),
    read((db) => db.query<TemplateDraft>(
      `select ci.id, ci.key, ci.version, ci.state, ci.reason, bo.display_name as owner
         from insure.config_items ci left join insure.users bo on bo.id = ci.business_owner_id
        where ci.kind = 'template' and ci.state in ('draft', 'tested', 'approved')
        order by ci.key, ci.version desc`)),
    read((db) => adminConfigActivity(db, 'template')),
    read((db) => ownerCandidates(db)),
  ]);
  const unowned = rows.filter((r) => !r.businessOwnerName).length;

  const approved = rows.filter((r) => r.compliance === 'approved').length;
  const pending = rows.filter((r) => r.compliance === 'pending').length;
  const tally = (items: string[]) => {
    const m = new Map<string, number>();
    for (const i of items) m.set(i, (m.get(i) ?? 0) + 1);
    return [...m.entries()].map(([label, value]) => ({ label: label.charAt(0).toUpperCase() + label.slice(1), value })).sort((a, b) => b.value - a.value);
  };
  const categories = tally(rows.map((r) => r.category ?? 'uncategorised'));
  const channels = tally(rows.flatMap((r) => r.channels));

  return (
    <div className="pg">
      <PageHeader title="Message templates" subtitle="The approved templates for every channel. Marketing and statutory messages carry a compliance state." />

      <section aria-label="Template summary" className="pg-grid pg-grid--tiles">
        <StatTile label="Live templates" value={rows.length} icon="message" />
        <StatTile label="Compliance approved" value={approved} tone="good" icon="check-circle" />
        <StatTile label="Pending compliance" value={pending} tone={pending ? 'warning' : 'neutral'} icon="clock" />
        <StatTile label="Without a business owner" value={unowned} tone={unowned ? 'warning' : 'good'} icon="user-check" />
        <StatTile label="Changes in flight" value={drafts.length} tone={drafts.length ? 'info' : 'neutral'} icon="edit" hint="Draft, tested or approved" />
      </section>

      <div className="pg-split ad-split">
      <div className="pg-stack">
      <Card>
        <CardHeader title="Templates" icon="message" />
        <CardBody>
          <DataTable
            caption="Message templates"
            captionHidden
            rowKey={(r) => r.id}
            rows={rows}
            empty={<EmptyState title="No templates" body="Approved templates appear here once a template admin publishes one." icon="message" compact />}
            columns={[
              { key: 'key', header: 'Template', rowHeader: true, render: (r) => <strong>{r.key}</strong> },
              {
                key: 'category', header: 'Category',
                render: (r) => r.category ? <Badge tone={CATEGORY_TONE[r.category] ?? 'neutral'}>{r.category}</Badge> : <span className="pg-muted">—</span>,
              },
              {
                key: 'channels', header: 'Channels',
                render: (r) => r.channels.length
                  ? <span className="pg-actions">{r.channels.map((c) => <Badge key={c} tone="outline">{c}</Badge>)}</span>
                  : <span className="pg-muted">—</span>,
              },
              {
                key: 'compliance', header: 'Compliance',
                render: (r) => r.compliance
                  ? <StatusChip tone={r.compliance === 'approved' ? 'good' : 'warning'} size="sm">{r.compliance}</StatusChip>
                  : <span className="pg-muted">—</span>,
              },
              { key: 'owner', header: 'Business owner', hideBelow: 'md', render: (r) => r.businessOwnerName ?? <span className="pg-muted">Not named</span> },
              { key: 'version', header: 'Version', align: 'end', render: (r) => <span className="pg-num">v{r.version}</span> },
            ] satisfies DataTableColumn<(typeof rows)[number]>[]}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Business owner" subtitle="Each template has a named owner who answers for what it tells customers." icon="user-check" />
        <CardBody>
          <OwnerChange kind="template" configKey="" keys={rows.map((r) => ({ key: r.key, ownerId: r.businessOwnerId }))} currentId={null} options={people} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="In-flight template changes" subtitle="Test, approve (four-eyes) and schedule draft templates. Both English and Hindi text and placeholder parity are checked." icon="message" />
        <CardBody>
          {drafts.length ? (
            <div className="pg-stack">
              {drafts.map((d) => (
                <div key={d.id} className="pg-stack pg-stack--tight">
                  <span className="pg-cluster" style={{ gap: '0.5rem' }}>
                    <strong>{d.key}</strong>
                    <span className="pg-num pg-muted">v{d.version}</span>
                    <StatusChip tone={configStateTone(d.state)} size="sm">{d.state}</StatusChip>
                    <span className="pg-small pg-muted">{d.reason}</span>
                  </span>
                  <span className="pg-small pg-muted">Business owner: {d.owner ?? 'not named'}</span>
                  <ConfigLifecycle id={d.id} kind="template" state={d.state} />
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="No draft templates" body="Draft and tested template versions awaiting approval appear here. New template authoring is not available in this console." icon="message" compact />
          )}
        </CardBody>
      </Card>
      </div>

      <aside className="ad-side" aria-label="Template summaries">
        <Card>
          <CardBody>
            {categories.length ? (
              <Donut
                title="Templates by category"
                segments={categories}
                centerLabel="Templates"
                labels={{ part: 'Category', value: 'Templates', share: 'Share' }}
              />
            ) : <EmptyState title="No templates" compact />}
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            {channels.length ? (
              <BarChart title="Templates by channel" description="A template can serve more than one channel." data={channels} categoryLabel="Channel" valueLabel="Templates" />
            ) : <EmptyState title="No channels" compact />}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Recent changes" subtitle="Latest template version activity." icon="history" />
          <CardBody>
            {activity.recent.length
              ? <ChangeFeed label="Recent template changes" rows={activity.recent.map((r) => ({ id: r.id, title: r.key, version: r.version, state: r.state, reason: r.reason, authorName: r.authorName, at: r.at }))} />
              : <EmptyState title="No changes yet" compact />}
          </CardBody>
        </Card>
      </aside>
      </div>
    </div>
  );
}
