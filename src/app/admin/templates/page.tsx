// A4 Message templates: the live communication templates, their category, channels and compliance state. Choose a
// template to change its English and Hindi text: that saves a draft, which is tested, approved by the claims manager
// (never the author) and scheduled like every other configuration change.
import type { Metadata } from 'next';
import Link from 'next/link';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { adminTemplateForEdit, adminTemplates, configStateTone } from '@/server/read/admin';
import { Badge, ButtonLink, Card, CardBody, CardHeader, DataTable, EmptyState, PageHeader, Select, StatusChip, SubmitButton, type DataTableColumn } from '@/ui';
import { adminConfigActivity } from '@/server/read/admin-overview';
import { ownerCandidates } from '@/server/domain/ownership';
import { ChangeFeed, configTitle } from '../AdminWidgets';
import { channelLabel, configStateLabel, sentence } from '../labels';
import { OwnerChange } from '../ownership/OwnerChange';
import { ConfigLifecycle } from '../ConfigLifecycle';
import { TemplateEditForm } from './TemplateEditForm';

export const metadata: Metadata = { title: 'Message templates' };
export const dynamic = 'force-dynamic';

type TemplateDraft = { id: string; key: string; version: number; state: string; reason: string; owner: string | null; author: string; authorName: string | null };

const CATEGORY_TONE: Record<string, 'accent' | 'brand' | 'outline' | 'neutral'> = {
  service: 'accent', transactional: 'brand', renewal: 'accent', statutory: 'outline', marketing: 'neutral',
};

export default async function AdminTemplatesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requirePageRole('admin', 'template_admin');
  const sp = await searchParams;
  const editKey = typeof sp.edit === 'string' && /^[a-z0-9_.-]{1,80}$/.test(sp.edit) ? sp.edit : null;
  const canEdit = actor.roles.includes('template_admin');
  const [rows, drafts, activity, people, editing] = await Promise.all([
    read((db) => adminTemplates(db)),
    read((db) => db.query<TemplateDraft>(
      `select ci.id, ci.key, ci.version, ci.state, ci.reason, bo.display_name as owner, ci.author, au.display_name as "authorName"
         from insure.config_items ci
         left join insure.users bo on bo.id = ci.business_owner_id
         left join insure.users au on au.id::text = ci.author
        where ci.kind = 'template' and ci.state in ('draft', 'tested', 'approved')
        order by ci.key, ci.version desc`)),
    read((db) => adminConfigActivity(db, 'template')),
    read((db) => ownerCandidates(db)),
    canEdit && editKey ? read((db) => adminTemplateForEdit(db, editKey, actor.id)) : Promise.resolve(null),
  ]);

  return (
    <div className="pg">
      <PageHeader title="Message templates" subtitle="The live templates for every channel. Change the text here; the claims manager approves before it goes live." />

      <div className="pg-split ad-split">
      <div className="pg-stack">
      {canEdit ? (
        <Card id="edit" aria-labelledby="tpl-edit-title">
          <CardHeader id="tpl-edit-title" title="Change a template" subtitle="Edit the English and Hindi text. Placeholders must match in both languages." icon="edit" />
          <CardBody className="pg-stack">
            <form method="get" action="/admin/templates#edit" className="ad-filter">
              <Select name="edit" label="Template" defaultValue={editKey ?? ''} required>
                <option value="" disabled>Choose a template</option>
                {rows.map((r) => <option key={r.key} value={r.key}>{configTitle('template', r.key)}</option>)}
              </Select>
              <div className="pg-actions"><SubmitButton variant="secondary">Open</SubmitButton></div>
            </form>
            {editKey && !editing ? <p className="pg-small pg-muted" role="status">That template has no live version to start from.</p> : null}
            {editing ? (
              editing.myDraftId || editing.inFlightVersion === null ? (
                <div className="pg-stack pg-stack--tight">
                  <span className="pg-small pg-muted">
                    {editing.myDraftId ? `Editing your draft, version ${editing.base.version}. Reason: ${editing.base.reason}` : `Starting from live version ${editing.base.version}.`}
                  </span>
                  <TemplateEditForm configKey={editing.key} en={editing.base.body.en} hi={editing.base.body.hi} draftId={editing.myDraftId} />
                </div>
              ) : (
                <p className="pg-small pg-muted" role="status">Version {editing.inFlightVersion} of this template is already in progress. Finish or withdraw it below before starting another change.</p>
              )
            ) : null}
          </CardBody>
        </Card>
      ) : null}

      <Card>
        <CardHeader title="Changes in progress" subtitle="Test, approve and schedule template changes. Both languages and matching placeholders are checked." icon="message" />
        <CardBody>
          {drafts.length ? (
            <div className="pg-stack">
              {drafts.map((d) => (
                <div key={d.id} className="pg-stack pg-stack--tight">
                  <span className="pg-cluster" style={{ gap: 'var(--space-2)' }}>
                    <strong>{configTitle('template', d.key)}</strong>
                    <span className="pg-num pg-muted">v{d.version}</span>
                    <StatusChip tone={configStateTone(d.state)} size="sm">{configStateLabel(d.state)}</StatusChip>
                    <span className="pg-small pg-muted">{d.reason}</span>
                  </span>
                  <span className="pg-small pg-muted">Written by {d.author === actor.id ? 'you' : (d.authorName ?? 'another person')}. Business owner: {d.owner ?? 'not named'}.</span>
                  {d.author === actor.id && d.state === 'draft' && canEdit ? <Link className="pg-small" href={`/admin/templates?edit=${encodeURIComponent(d.key)}#edit`}>Edit the text</Link> : null}
                  <ConfigLifecycle id={d.id} kind="template" state={d.state} mine={d.author === actor.id} />
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="No template changes in progress" body="Choose a template above to change its text. Your draft then appears here to test." icon="message" compact />
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Templates" icon="message" />
        <CardBody>
          <DataTable
            caption="Message templates"
            captionHidden
            rowKey={(r) => r.id}
            rows={rows}
            empty={<EmptyState title="No templates" body="Live templates appear here once one is published." icon="message" compact />}
            columns={[
              { key: 'key', header: 'Template', rowHeader: true, render: (r) => <strong>{configTitle('template', r.key)}</strong> },
              {
                key: 'category', header: 'Category',
                render: (r) => r.category ? <Badge tone={CATEGORY_TONE[r.category] ?? 'neutral'}>{sentence(r.category)}</Badge> : <span className="pg-muted">None</span>,
              },
              {
                key: 'channels', header: 'Channels', hideBelow: 'md',
                render: (r) => r.channels.length
                  ? <span className="pg-actions">{r.channels.map((c) => <Badge key={c} tone="outline">{channelLabel(c)}</Badge>)}</span>
                  : <span className="pg-muted">None</span>,
              },
              {
                key: 'compliance', header: 'Compliance', hideBelow: 'md',
                render: (r) => r.compliance
                  ? <StatusChip tone={r.compliance === 'approved' ? 'good' : 'warning'} size="sm">{sentence(r.compliance)}</StatusChip>
                  : <span className="pg-muted">None</span>,
              },
              { key: 'owner', header: 'Business owner', hideBelow: 'md', render: (r) => r.businessOwnerName ?? <span className="pg-muted">Not named</span> },
              { key: 'version', header: 'Version', align: 'end', render: (r) => <span className="pg-num">v{r.version}</span> },
              ...(canEdit ? [{
                key: 'edit', header: <span className="sr-only">Change</span>, align: 'end' as const,
                render: (r: (typeof rows)[number]) => <ButtonLink href={`/admin/templates?edit=${encodeURIComponent(r.key)}#edit`} variant="ghost" size="sm">Change</ButtonLink>,
              }] : []),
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
      </div>

      <aside className="ad-side" aria-label="Recent template changes">
        <Card>
          <CardHeader title="Recent changes" subtitle="Latest template version activity." icon="history" />
          <CardBody>
            {activity.recent.length
              ? <ChangeFeed label="Recent template changes" rows={activity.recent.map((r) => ({ id: r.id, title: configTitle('template', r.key), version: r.version, state: r.state, reason: r.reason, authorName: r.authorName, at: r.at }))} />
              : <EmptyState title="No changes yet" compact />}
          </CardBody>
        </Card>
      </aside>
      </div>
    </div>
  );
}
