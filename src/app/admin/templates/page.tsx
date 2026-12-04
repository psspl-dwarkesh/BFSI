// A4 Message templates: the approved communication templates, their category, channels and compliance state.
// Read-only this pass.
import type { Metadata } from 'next';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { adminTemplates, configStateTone } from '@/server/read/admin';
import { Badge, Card, CardBody, CardHeader, DataTable, EmptyState, PageHeader, StatTile, StatusChip, type DataTableColumn } from '@/ui';
import { ConfigLifecycle } from '../ConfigLifecycle';

export const metadata: Metadata = { title: 'Message templates' };
export const dynamic = 'force-dynamic';

type TemplateDraft = { id: string; key: string; version: number; state: string; reason: string };

const CATEGORY_TONE: Record<string, 'accent' | 'brand' | 'outline' | 'neutral'> = {
  service: 'accent', transactional: 'brand', renewal: 'accent', statutory: 'outline', marketing: 'neutral',
};

export default async function AdminTemplatesPage() {
  await requirePageRole('admin', 'template_admin');
  const [rows, drafts] = await Promise.all([
    read((db) => adminTemplates(db)),
    read((db) => db.query<TemplateDraft>(
      `select id, key, version, state, reason from insure.config_items
        where kind = 'template' and state in ('draft', 'tested', 'approved')
        order by key, version desc`)),
  ]);

  const approved = rows.filter((r) => r.compliance === 'approved').length;
  const pending = rows.filter((r) => r.compliance === 'pending').length;

  return (
    <div className="pg">
      <PageHeader title="Message templates" subtitle="The approved templates for every channel; marketing and statutory messages carry a compliance state." />

      <section aria-label="Template summary" className="pg-grid pg-grid--wide">
        <StatTile label="Live templates" value={rows.length} icon="message" />
        <StatTile label="Compliance approved" value={approved} tone="good" icon="check-circle" />
        <StatTile label="Pending compliance" value={pending} tone={pending ? 'warning' : 'neutral'} icon="clock" />
      </section>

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
              { key: 'version', header: 'Version', align: 'end', render: (r) => <span className="pg-num">v{r.version}</span> },
            ] satisfies DataTableColumn<(typeof rows)[number]>[]}
          />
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
                  <ConfigLifecycle id={d.id} kind="template" state={d.state} />
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="No draft templates" body="Draft and tested template versions awaiting approval appear here. Authoring a new template opens in the full demo." icon="message" compact />
          )}
        </CardBody>
      </Card>

      <p className="pg-sample">Sample data · the templates and their compliance states are invented for the demo.</p>
    </div>
  );
}
