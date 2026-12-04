'use client';

import { buildAuditCsv, type AuditCsvRow } from '@/features/cases/csv';
import { Icon } from '@/features/site/icons';

export function AuditExportButton({ rows, slug }: { rows: AuditCsvRow[]; slug: string }) {
  const download = () => {
    const csv = buildAuditCsv(rows, slug);
    const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `casefile-${slug}-audit.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <button type="button" className="button secondary" onClick={download} disabled={!rows.length}>
      <Icon name="file" size={15} />
      Export CSV
    </button>
  );
}
