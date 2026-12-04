'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { ClaimStatus, ClaimType, Line } from '@/server/core/types';
import { Amount } from '@/ui/Amount';
import { ClaimStatusChip, StatusChip } from '@/ui/StatusChip';
import { CsvExportButton } from '@/ui/CsvExportButton';
import { DataTable, type DataTableColumn } from '@/ui/DataTable';
import { EmptyState } from '@/ui/EmptyState';
import { Input, Select } from '@/ui/Form';
import { PromiseClock } from '@/ui/PromiseClock';
import { CLAIM_TYPE_LABELS, slaLabel, titleCase } from '../labels';

export type ClaimRow = {
  claimNo: string;
  holder: string;
  policyNo: string;
  line: Line;
  type: ClaimType;
  status: ClaimStatus;
  claimedPaise: number | null;
  slaCode: string | null;
  slaStartedAt: string | null;
  slaDueAt: string | null;
  slaPausedAt: string | null;
  assignedTo: string | null;
  priorityFlag: boolean;
};

const CLOSED = ['paid', 'closed', 'rejected', 'withdrawn', 'closed_awaiting_documents'];

export function ClaimsBrowser({ rows, offsetMs }: { rows: ClaimRow[]; offsetMs: number }) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');

  const statuses = useMemo(() => Array.from(new Set(rows.map((r) => r.status))).sort(), [rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (status === 'open' && CLOSED.includes(r.status)) return false;
      if (status !== 'all' && status !== 'open' && r.status !== status) return false;
      if (!q) return true;
      return [r.claimNo, r.holder, r.policyNo].some((v) => v?.toLowerCase().includes(q));
    });
  }, [rows, query, status]);

  const columns: DataTableColumn<ClaimRow>[] = [
    {
      key: 'claimNo', header: 'Claim', rowHeader: true,
      render: (r) => (
        <span className="pg-cluster">
          <Link href={`/ops/claims/${r.claimNo}`} className="pg-num">{r.claimNo}</Link>
          {r.priorityFlag ? <StatusChip tone="critical" size="sm" icon="alert">Priority</StatusChip> : null}
        </span>
      ),
    },
    { key: 'holder', header: 'Policyholder', render: (r) => r.holder },
    { key: 'policyNo', header: 'Policy', hideBelow: 'md', render: (r) => <span className="pg-num">{r.policyNo}</span> },
    { key: 'line', header: 'Line', render: (r) => (r.line === 'health' ? 'Health' : 'Motor') },
    { key: 'type', header: 'Type', hideBelow: 'md', render: (r) => CLAIM_TYPE_LABELS[r.type] ?? r.type },
    { key: 'status', header: 'Status', render: (r) => <ClaimStatusChip status={r.status} audience="staff" size="sm" /> },
    {
      key: 'sla', header: 'Promise', hideBelow: 'sm',
      render: (r) => (r.slaStartedAt && r.slaDueAt
        ? <PromiseClock label={slaLabel(r.slaCode)} startedAt={r.slaStartedAt} dueAt={r.slaDueAt} pausedAt={r.slaPausedAt} serverNowOffsetMs={offsetMs} compact />
        : <span className="pg-muted">—</span>),
    },
    { key: 'claimed', header: 'Claimed', align: 'end', hideBelow: 'md', render: (r) => <Amount paise={r.claimedPaise ?? 0} /> },
    { key: 'assignedTo', header: 'Assigned', hideBelow: 'sm', render: (r) => r.assignedTo ?? <span className="pg-muted">Unassigned</span> },
  ];

  const csvRows = () => filtered.map((r) => [
    r.claimNo, r.holder, r.policyNo, r.line === 'health' ? 'Health' : 'Motor', CLAIM_TYPE_LABELS[r.type] ?? r.type,
    titleCase(r.status), (r.claimedPaise ?? 0) / 100, r.assignedTo ?? 'Unassigned',
  ]);

  return (
    <div className="pg-stack">
      <div className="pg-cluster pg-cluster--between">
        <div className="pg-cluster">
          <Input
            name="q"
            label="Find a claim"
            labelHidden
            placeholder="Claim, policyholder or policy number"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pg-input--search"
            type="search"
          />
          <Select name="status" label="Status" labelHidden value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">All statuses</option>
            <option value="open">Open only</option>
            {statuses.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
          </Select>
        </div>
        <CsvExportButton
          filename="claims"
          headers={['Claim', 'Policyholder', 'Policy', 'Line', 'Type', 'Status', 'Claimed (INR)', 'Assigned']}
          rows={csvRows}
          note="Synthetic demo data — every name, number and amount is invented."
          disabled={filtered.length === 0}
        >
          Export CSV
        </CsvExportButton>
      </div>
      <p className="pg-small pg-muted" role="status">Showing {filtered.length} of {rows.length} claims</p>
      <DataTable
        caption="Claims in your scope"
        captionHidden
        rowKey={(r) => r.claimNo}
        rows={filtered}
        empty={<EmptyState title="No matching claims" body="Change the search or status filter to see more." icon="file-text" compact />}
        columns={columns}
      />
    </div>
  );
}
