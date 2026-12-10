// A1 Import policyholders, one batch: every row of the file with its problems and what approval will do, the core
// policy system check, and the second person's decision. Mobile, email and date of birth are masked; one row at a
// time can be revealed with a logged reason.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { formatDate, formatDateTime } from '@/i18n';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { IMPORT_ROLES } from '@/server/domain/people';
import { importBatchDetail, type ImportRowView } from '@/server/read/people';
import {
  Alert, Amount, Badge, Card, CardBody, CardHeader, DataTable, EmptyState, PageHeader, StatTile, StatusChip,
  type DataTableColumn,
} from '@/ui';
import { BATCH_STATUS } from '../labels';
import { DecideBatch, RevealRow, WithdrawBatch } from './BatchForms';
import '../../people.css';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ batchNo: string }> }): Promise<Metadata> {
  const { batchNo } = await params;
  return { title: `Import ${batchNo}` };
}

function CoreCell({ row }: { row: ImportRowView }) {
  const c = row.core;
  if (c.source === 'core') {
    return c.differences.length
      ? <StatusChip tone="warning" size="sm" title={c.differences.map((d) => `${d.field}: file ${d.file}, core ${d.core}`).join('; ')}>Core values used</StatusChip>
      : <StatusChip tone="good" size="sm">Matches core</StatusChip>;
  }
  if (c.source === 'core_unavailable') return <StatusChip tone="warning" size="sm">Core not reached</StatusChip>;
  if (c.source === 'portal') return <span className="pg-small pg-muted">From the file</span>;
  return <span className="pg-small pg-muted">Not checked</span>;
}

function WhatHappens({ row, decided }: { row: ImportRowView; decided: boolean }) {
  if (decided && row.outcome) {
    if (row.outcome.status === 'skipped') {
      return (
        <div className="pg-stack pg-stack--tight">
          <StatusChip tone="warning" size="sm">Skipped at approval</StatusChip>
          <ul className="pg-small im-list">{(row.outcome.errors ?? []).map((e) => <li key={e}>{e}</li>)}</ul>
        </div>
      );
    }
    return (
      <div className="pg-stack pg-stack--tight">
        <StatusChip tone="good" size="sm">Imported</StatusChip>
        <span className="pg-small">{row.outcome.partyNo ? `Customer ${row.outcome.partyNo}` : 'Customer on file'}{row.outcome.account === 'new' ? ' · new account' : ''}</span>
        {row.outcome.welcome ? <span className="pg-small pg-muted">{row.outcome.welcome === 'not_sent' ? 'Welcome message not sent' : 'Welcome message sent'}</span> : null}
      </div>
    );
  }
  if (row.errors.length) {
    return (
      <div className="pg-stack pg-stack--tight">
        <StatusChip tone="warning" size="sm">{`Fix ${row.errors.length === 1 ? '1 thing' : `${row.errors.length} things`}`}</StatusChip>
        <ul className="pg-small im-list">{row.errors.map((e) => <li key={e}>{e}</li>)}</ul>
      </div>
    );
  }
  return (
    <div className="pg-stack pg-stack--tight">
      <span className="pg-small">{row.planText}</span>
      {row.warnings.length ? <ul className="pg-small pg-muted im-list">{row.warnings.map((w) => <li key={w}>{w}</li>)}</ul> : null}
    </div>
  );
}

export default async function ImportBatchPage({ params }: { params: Promise<{ batchNo: string }> }) {
  const actor = await requirePageRole('admin', ...IMPORT_ROLES);
  const { batchNo } = await params;
  if (!/^IMP-\d+$/.test(batchNo)) notFound();
  const detail = await read((db) => importBatchDetail(db, batchNo));
  if (!detail) notFound();
  const { batch, rows } = detail;

  const pending = batch.status === 'pending_approval';
  const decided = batch.status === 'approved';
  const isUploader = batch.uploadedById === actor.id;
  const canDecide = pending && !isUploader && actor.roles.some((r) => IMPORT_ROLES.includes(r));
  const ready = rows.filter((r) => r.plan);
  const newCustomers = ready.filter((r) => r.plan?.customer === 'new' && !r.plan.sameAsRow).length;
  const existing = ready.filter((r) => r.plan?.customer === 'existing').length;
  const onFile = ready.filter((r) => r.plan?.policy === 'on_file').length;
  const unreachable = rows.filter((r) => r.core.source === 'core_unavailable').length;
  const status = BATCH_STATUS[batch.status];
  const result = batch.result;

  return (
    <div className="pg">
      <PageHeader
        eyebrow="Policyholder import"
        title={batch.batchNo}
        status={<StatusChip tone={status.tone}>{status.label}</StatusChip>}
        breadcrumbs={[{ label: 'Users & roles', href: '/admin/users' }, { label: 'Import policyholders', href: '/admin/users/import' }, { label: batch.batchNo }]}
        meta={[batch.fileName, `Uploaded by ${batch.uploadedBy}, ${formatDateTime(batch.uploadedAt)}`]}
      />

      <section aria-label="Batch summary" className="pg-grid pg-grid--tiles">
        <StatTile label="Rows in the file" value={batch.rowCount} icon="list" />
        <StatTile label="Ready to import" value={batch.readyCount} icon="check-circle" tone={batch.readyCount ? 'good' : 'neutral'} />
        <StatTile label="Rows to fix" value={batch.errorCount} icon="alert-circle" tone={batch.errorCount ? 'warning' : 'neutral'} />
        <StatTile label="New customers" value={newCustomers} icon="user" />
        <StatTile label="Existing customers" value={existing} icon="users" hint={onFile ? `${onFile} ${onFile === 1 ? 'policy' : 'policies'} already on file` : undefined} />
      </section>

      {batch.coreSource === 'portal' ? (
        <Alert tone="warning" title="Not checked with the core policy system">
          The core policy system is not connected, so policy numbers, dates and sums insured come from the file. They were checked only against the portal&apos;s own records. Compare them with the policy schedules before approving.
        </Alert>
      ) : unreachable ? (
        <Alert tone="warning" title={`The core policy system did not answer for ${unreachable} ${unreachable === 1 ? 'row' : 'rows'}`}>
          Those rows use the file&apos;s values. Check them against the policy schedules before approving.
        </Alert>
      ) : (
        <Alert tone="info" title="Checked with the core policy system">
          {`Every ready row was confirmed by ${batch.coreSystem ?? 'the core policy system'}. Where it differs from the file, its values are used.`}
        </Alert>
      )}
      {result.ignoredColumns?.length ? (
        <Alert tone="info" compact>{`Columns not used: ${result.ignoredColumns.join(', ')}.`}</Alert>
      ) : null}

      <div className="pg-split ad-split">
        <div className="pg-stack">
          <Card>
            <CardHeader title="Rows" subtitle="Mobile, email and date of birth are hidden. Reveal one row at a time with a reason." icon="list" />
            <CardBody>
              <DataTable
                caption={`Rows in ${batch.batchNo}`}
                captionHidden
                rowKey={(r) => String(r.rowNo)}
                rows={rows}
                empty={<EmptyState title="No rows" compact />}
                columns={[
                  { key: 'row', header: 'Row', render: (r) => <span className="pg-num">{r.rowNo}</span> },
                  {
                    key: 'who', header: 'Policyholder', rowHeader: true,
                    render: (r) => (
                      <div className="pg-stack pg-stack--tight">
                        <strong>{r.name || <span className="pg-muted">No name</span>}</strong>
                        {r.readable ? <span className="pg-small pg-muted mono im-masked">{`${r.mobile} · ${r.email} · ${r.dob}`}</span> : null}
                      </div>
                    ),
                  },
                  {
                    key: 'policy', header: 'Policy',
                    render: (r) => (
                      <div className="pg-stack pg-stack--tight">
                        <span className="pg-num">{r.policyNo || '—'}</span>
                        {r.line ? (
                          <span className="pg-small pg-muted">
                            {`${r.productCode} · ${r.line === 'health' ? 'Health' : 'Motor'}`}
                            {r.members.length ? ` · ${r.members.join(', ')}` : ''}
                            {r.vehicle ? ` · ${r.vehicle}` : ''}
                          </span>
                        ) : null}
                      </div>
                    ),
                  },
                  {
                    key: 'cover', header: 'Cover', hideBelow: 'md',
                    render: (r) => r.coverStart && r.coverEnd ? (
                      <div className="pg-stack pg-stack--tight">
                        <span className="pg-small pg-num">{`${formatDate(r.coverStart)} to ${formatDate(r.coverEnd)}`}</span>
                        {r.sumInsuredPaise ? <span className="pg-small">Sum insured <Amount paise={r.sumInsuredPaise} /></span> : null}
                      </div>
                    ) : <span className="pg-muted">—</span>,
                  },
                  { key: 'core', header: 'Core system', hideBelow: 'md', render: (r) => <CoreCell row={r} /> },
                  { key: 'what', header: decided ? 'Result' : 'What happens', render: (r) => <WhatHappens row={r} decided={decided} /> },
                ] satisfies DataTableColumn<ImportRowView>[]}
              />
            </CardBody>
          </Card>
        </div>

        <aside className="ad-side" aria-label="Decision">
          {canDecide ? (
            <Card>
              <CardHeader title="Approve or reject" subtitle="You are the second person. Approval creates every ready row in one step." icon="user-check" />
              <CardBody className="pg-stack">
                <p className="pg-small">
                  {`${batch.readyCount} ${batch.readyCount === 1 ? 'row' : 'rows'} will be imported. Rows marked to fix are left out. Each new customer gets a sign-in account and a welcome message in their language.`}
                </p>
                <DecideBatch batchNo={batch.batchNo} ready={batch.readyCount} />
              </CardBody>
            </Card>
          ) : null}
          {pending && isUploader ? (
            <Card>
              <CardHeader title="Waiting for a second person" icon="clock" />
              <CardBody className="pg-stack">
                <p className="pg-small">You uploaded this batch, so someone else must approve it. A security or user administrator sees it in their task queue.</p>
                <WithdrawBatch batchNo={batch.batchNo} />
              </CardBody>
            </Card>
          ) : null}
          {!pending ? (
            <Card>
              <CardHeader title={status.label} icon={decided ? 'check-circle' : 'info'} />
              <CardBody className="pg-stack pg-stack--tight">
                <p className="pg-small">{batch.decidedBy ? `${batch.decidedBy}, ${batch.decidedAt ? formatDateTime(batch.decidedAt) : ''}` : ''}</p>
                {batch.decisionNote ? <p className="pg-small pg-muted">{batch.decisionNote}</p> : null}
                {decided ? (
                  <ul className="pg-small im-list">
                    <li>{`${result.newCustomers ?? 0} new ${result.newCustomers === 1 ? 'customer' : 'customers'}, ${result.accounts ?? 0} sign-in ${result.accounts === 1 ? 'account' : 'accounts'}`}</li>
                    <li>{`${result.policies ?? 0} ${result.policies === 1 ? 'policy' : 'policies'} added, ${result.policiesOnFile ?? 0} already on file`}</li>
                    {result.skipped ? <li>{`${result.skipped} skipped because they no longer fit`}</li> : null}
                    {result.welcome ? (
                      <li>
                        {`Welcome messages: ${result.welcome.queued} queued for the customer's phone or email, ${result.welcome.inApp} in the app only`}
                        {result.welcome.notSent ? `, ${result.welcome.notSent} not sent because the welcome message is not live or not approved in Templates` : ''}
                      </li>
                    ) : null}
                  </ul>
                ) : null}
              </CardBody>
            </Card>
          ) : null}
          <Card>
            <CardHeader title="See a row's contact details" subtitle="Your reason is recorded in the audit trail." icon="lock" />
            <CardBody>
              <RevealRow
                batchNo={batch.batchNo}
                rows={rows.filter((r) => r.readable).map((r) => ({ rowNo: r.rowNo, label: r.name, masked: `${r.mobile} · ${r.email} · ${r.dob}` }))}
              />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Rules for this import" icon="shield-check" />
            <CardBody>
              <ul className="pg-small im-list">
                <li>A different person approves. The uploader cannot.</li>
                <li>A customer matched by mobile or email is not created again. A policy already on file is not added again.</li>
                <li>Each new customer gets the policyholder role only. Nothing else.</li>
                <li>Rows are checked again at approval. A row that no longer fits is skipped with the reason.</li>
              </ul>
              <p className="pg-small pg-muted">
                <Badge tone="outline">{batch.fileFormat === 'xlsx' ? 'Excel workbook' : 'CSV file'}</Badge>
              </p>
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
