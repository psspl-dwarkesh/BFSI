'use client';

import { buildReportCsv } from '@/features/cases/csv';
import type { Analytics } from '@/features/workspaces/analytics';
import { Icon } from '@/features/site/icons';

export function ReportExportButton({ analytics, workspaceName, slug }: { analytics: Analytics; workspaceName: string; slug: string }) {
  const download = () => {
    const csv = buildReportCsv(analytics, workspaceName);
    const blob = new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `casefile-${slug}-analytics.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <button type="button" className="button secondary" onClick={download}>
      <Icon name="file" size={15} />
      Export CSV
    </button>
  );
}
