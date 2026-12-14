'use client';

import { useMemo, useState } from 'react';
import { formatDateTime } from '@/i18n/shared';
import { Badge } from '@/ui/Badge';
import { CsvExportButton } from '@/ui/CsvExportButton';
import { DataTable, type DataTableColumn } from '@/ui/DataTable';
import { EmptyState } from '@/ui/EmptyState';
import { Input, Select } from '@/ui/Form';
import { auditActionLabel } from '../labels';

export type AuditRow = {
  id: string;
  at: string;
  actor: string;
  actorLabel: string | null;
  action: string;
  recordType: string;
  recordRef: string | null;
  reason: string | null;
  prevHash: string | null;
  hash: string | null;
};

const shortHash = (h: string | null) => (h ? `${h.slice(0, 10)}…` : '—');

export function AuditBrowser({ rows }: { rows: AuditRow[] }) {
  const [query, setQuery] = useState('');
  const [action, setAction] = useState('all');

  const actions = useMemo(() => Array.from(new Set(rows.map((r) => r.action))).sort(), [rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (action !== 'all' && r.action !== action) return false;
      if (!q) return true;
      return [r.recordRef, r.actorLabel, r.actor, r.recordType].some((v) => v?.toLowerCase().includes(q));
    });
  }, [rows, query, action]);

  const columns: DataTableColumn<AuditRow>[] = [
    { key: 'at', header: 'At', rowHeader: true, render: (r) => <span className="pg-num">{formatDateTime(r.at)}</span> },
    { key: 'actor', header: 'Actor', render: (r) => r.actorLabel ?? <span className="pg-num pg-small">{r.actor}</span> },
    { key: 'action', header: 'Action', render: (r) => <Badge tone="accent">{auditActionLabel(r.action)}</Badge> },
    { key: 'record', header: 'Record', render: (r) => (r.recordRef ? <span className="pg-small"><Badge tone="outline">{r.recordType}</Badge> <span className="pg-num">{r.recordRef}</span></span> : <Badge tone="outline">{r.recordType}</Badge>) },
    { key: 'reason', header: 'Reason', hideBelow: 'md', render: (r) => r.reason ?? <span className="pg-muted">—</span> },
    {
      key: 'chain', header: 'Hash chain', hideBelow: 'md',
      render: (r) => (
        <span className="pg-stack pg-stack--tight pg-small pg-num">
          <span className="pg-muted">prev {shortHash(r.prevHash)}</span>
          <span>hash {shortHash(r.hash)}</span>
        </span>
      ),
    },
  ];

  const csvRows = () => filtered.map((r) => [
    r.at, r.actorLabel ?? r.actor, r.action, r.recordType, r.recordRef ?? '', r.reason ?? '', r.prevHash ?? '', r.hash ?? '',
  ]);

  return (
    <div className="pg-stack">
      <div className="pg-cluster pg-cluster--between">
        <div className="pg-cluster">
          <Input
            name="q"
            label="Filter audit events"
            labelHidden
            placeholder="Record, actor or type"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pg-input--search"
            type="search"
          />
          <Select name="action" label="Action" labelHidden value={action} onChange={(e) => setAction(e.target.value)}>
            <option value="all">All actions</option>
            {actions.map((a) => <option key={a} value={a}>{auditActionLabel(a)}</option>)}
          </Select>
        </div>
        <CsvExportButton
          filename="audit-events"
          headers={['At', 'Actor', 'Action', 'Record type', 'Record', 'Reason', 'Prev hash', 'Hash']}
          rows={csvRows}
          note="Personal identifiers and document text are excluded from the audit log."
          disabled={filtered.length === 0}
        >
          Export CSV
        </CsvExportButton>
      </div>
      <p className="pg-small pg-muted" role="status">Showing {filtered.length} of {rows.length} events</p>
      <DataTable
        caption="Audit events"
        captionHidden
        rowKey={(r) => r.id}
        rows={filtered}
        empty={<EmptyState title="No matching events" body="Change the filter to see more." icon="history" compact />}
        columns={columns}
      />
    </div>
  );
}
