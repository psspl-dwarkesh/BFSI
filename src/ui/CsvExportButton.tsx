'use client';

import { useCallback, type ReactNode } from 'react';
import { Button } from './Button';
import { toCsv, type CsvRow } from './csv';

export interface CsvExportButtonProps {
  /** File name without extension, e.g. "claims-2026-12-04". */
  filename: string;
  headers: CsvRow;
  /** Body rows, or a function returning them (so the current, filtered set is exported on click). */
  rows: ReadonlyArray<CsvRow> | (() => ReadonlyArray<CsvRow>);
  /** Trailing note, e.g. a synthetic-data reminder. */
  note?: string;
  children?: ReactNode;
  disabled?: boolean;
}

/** Downloads the given rows as a CSV file, with spreadsheet-formula neutralisation (see csv.ts). */
export function CsvExportButton({ filename, headers, rows, note, children, disabled }: CsvExportButtonProps) {
  const onClick = useCallback(() => {
    const body = typeof rows === 'function' ? rows() : rows;
    const csv = toCsv(headers, body, note);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filename}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }, [filename, headers, rows, note]);

  return (
    <Button type="button" variant="secondary" size="sm" icon="download" onClick={onClick} disabled={disabled}>
      {children ?? 'Export CSV'}
    </Button>
  );
}
