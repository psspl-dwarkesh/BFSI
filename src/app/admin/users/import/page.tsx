// A1 Import policyholders: bring in people who already hold cover so they can sign in to the customer portal.
// Download the template, upload it, check every row, and a second person approves the batch.
import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDateTime } from '@/i18n';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { corePolicyConfig } from '@/server/adapters/core-policy';
import { IMPORT_ROLES } from '@/server/domain/people';
import { importBatches, type ImportBatchSummary } from '@/server/read/people';
import { IMPORT_COLUMNS, IMPORT_LIMITS } from '@/server/import/policyholders';
import { Alert, ButtonLink, Card, CardBody, CardHeader, DataTable, EmptyState, PageHeader, StatTile, StatusChip, type DataTableColumn } from '@/ui';
import { BATCH_STATUS } from './labels';
import { UploadForm } from './UploadForm';
import '../people.css';

export const metadata: Metadata = { title: 'Import policyholders' };
export const dynamic = 'force-dynamic';

const NEED: Record<(typeof IMPORT_COLUMNS)[number]['need'], string> = {
  always: 'Every row', health: 'Health rows', motor: 'Motor rows', optional: 'Optional',
};

export default async function ImportPolicyholdersPage() {
  const actor = await requirePageRole('admin', ...IMPORT_ROLES);
  const batches = await read((db) => importBatches(db));
  const core = corePolicyConfig();
  const waiting = batches.filter((b) => b.status === 'pending_approval');
  const forMe = waiting.filter((b) => b.uploadedById !== actor.id).length;
  const imported = batches.filter((b) => b.status === 'approved').reduce((n, b) => n + (b.result.accounts ?? 0), 0);

  return (
    <div className="pg">
      <PageHeader
        title="Import policyholders"
        subtitle="Bring in customers who already hold cover with us, so they can sign in and see their policies."
        breadcrumbs={[{ label: 'Users & roles', href: '/admin/users' }, { label: 'Import policyholders' }]}
      />

      <section aria-label="Import summary" className="pg-grid pg-grid--tiles">
        <StatTile label="Batches waiting for approval" value={waiting.length} icon="clock" tone={waiting.length ? 'info' : 'neutral'} />
        <StatTile label="Waiting for you" value={forMe} icon="user-check" tone={forMe ? 'info' : 'neutral'} hint="Uploaded by someone else" />
        <StatTile label="Accounts created by recent imports" value={imported} icon="users" />
      </section>

      {core ? (
        <Alert tone="info" title="Checked with the core policy system">
          {`Each policy number is looked up in the core policy system (${new URL(core.baseUrl).host}). Its dates, sum insured and members are used where they differ from the file.`}
        </Alert>
      ) : (
        <Alert tone="warning" title="The core policy system is not connected">
          Rows are checked against the portal&apos;s own records only. Policy details come from the file, and the preview says so on every batch.
        </Alert>
      )}

      <div className="pg-split ad-split">
        <div className="pg-stack">
          <Card>
            <CardHeader title="Bring in a file" subtitle="Nothing is created until a second person approves." icon="upload" />
            <CardBody className="pg-stack">
              <ol className="im-steps">
                <li>
                  <div>
                    <p className="im-steps__title">Get the template</p>
                    <p className="im-steps__body">One row per policy. Keep the first row as it is. The three example rows are refused until you replace them.</p>
                    <div className="pg-actions">
                      <ButtonLink href="/admin/users/import/template?format=xlsx" variant="secondary" icon="download" prefetch={false}>Excel template (.xlsx)</ButtonLink>
                      <ButtonLink href="/admin/users/import/template?format=csv" variant="ghost" icon="download" prefetch={false}>CSV template</ButtonLink>
                    </div>
                  </div>
                </li>
                <li>
                  <div>
                    <p className="im-steps__title">Upload and check</p>
                    <p className="im-steps__body">Every row is checked. You see what is wrong with each one and what will happen to the rest.</p>
                    <UploadForm maxBytes={IMPORT_LIMITS.maxBytes} maxRows={IMPORT_LIMITS.maxRows} />
                  </div>
                </li>
                <li>
                  <div>
                    <p className="im-steps__title">A second person approves</p>
                    <p className="im-steps__body">A security or user administrator other than you approves the batch. Customers, policies and sign-in accounts are then created together, and each new customer gets a welcome message.</p>
                  </div>
                </li>
              </ol>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Batches" subtitle="Most recent first. Open a batch to see every row." icon="list" />
            <CardBody>
              <DataTable
                caption="Policyholder import batches"
                captionHidden
                rowKey={(b) => b.id}
                rows={batches}
                empty={<EmptyState title="No imports yet" body="Upload a filled-in template to start." icon="upload" compact />}
                columns={[
                  {
                    key: 'batch', header: 'Batch', rowHeader: true,
                    render: (b) => (
                      <div className="pg-stack pg-stack--tight">
                        <Link href={`/admin/users/import/${b.batchNo}`} className="pg-num">{b.batchNo}</Link>
                        <span className="pg-small pg-muted im-masked">{b.fileName}</span>
                      </div>
                    ),
                  },
                  {
                    key: 'rows', header: 'Rows', align: 'end',
                    render: (b) => (
                      <span className="pg-stack pg-stack--tight">
                        <span className="pg-num">{`${b.readyCount} of ${b.rowCount} ready`}</span>
                        {b.errorCount ? <span className="pg-small pg-muted">{`${b.errorCount} to fix`}</span> : null}
                      </span>
                    ),
                  },
                  { key: 'status', header: 'Status', render: (b) => <StatusChip tone={BATCH_STATUS[b.status].tone} size="sm">{BATCH_STATUS[b.status].label}</StatusChip> },
                  {
                    key: 'who', header: 'Uploaded', hideBelow: 'md',
                    render: (b) => (
                      <span className="pg-stack pg-stack--tight">
                        <span>{b.uploadedBy}</span>
                        <span className="pg-small pg-muted">{formatDateTime(b.uploadedAt)}</span>
                      </span>
                    ),
                  },
                  {
                    key: 'decided', header: 'Decided by', hideBelow: 'md',
                    render: (b) => b.decidedBy && b.status !== 'withdrawn' ? b.decidedBy : <span className="pg-muted">—</span>,
                  },
                ] satisfies DataTableColumn<ImportBatchSummary>[]}
              />
            </CardBody>
          </Card>
        </div>

        <aside className="ad-side" aria-label="Template columns">
          <Card>
            <CardHeader title="Columns" subtitle="Names can be in any order. Upper or lower case both work." icon="grid" />
            <CardBody>
              <dl className="pg-stack pg-stack--tight pg-small">
                {IMPORT_COLUMNS.map((c) => (
                  <div key={c.field}>
                    <dt><strong>{c.header}</strong> <span className="pg-muted">{`· ${NEED[c.need]}`}</span></dt>
                    {c.hint ? <dd className="pg-muted im-dd">{c.hint}</dd> : null}
                  </div>
                ))}
              </dl>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="What the import does" icon="shield-check" />
            <CardBody>
              <ul className="pg-small im-list">
                <li>Matches an existing customer by mobile or email, and never creates them twice.</li>
                <li>Leaves a policy that is already on file as it is.</li>
                <li>Only takes cover that is in force today.</li>
                <li>Gives each new customer the policyholder role and nothing else.</li>
                <li>Hides mobile, email and date of birth in the preview.</li>
                <li>Records every step in the audit trail.</li>
              </ul>
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
