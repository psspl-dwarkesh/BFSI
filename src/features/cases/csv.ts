import type { CaseDetail } from './http';
import { displayAmount, stageLabels } from './presentation';

/** Quote a cell and neutralize formula-like leading characters (=, +, -, @, tab, CR). */
function cell(value: string | number | null | undefined): string {
  let s = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

function row(cells: (string | number | null | undefined)[]): string {
  return cells.map(cell).join(',');
}

export function buildCaseCsv(item: CaseDetail, workspaceName: string): string {
  const lines: string[] = [];
  lines.push(row(['# Casefile case export (synthetic demonstration)']));
  lines.push(row(['workspace', 'case_ref', 'applicant_name', 'product', 'amount', 'stage', 'version', 'updated_at', 'due_at']));
  lines.push(row([
    workspaceName,
    item.caseRef,
    item.applicantName ?? '',
    item.productCode,
    displayAmount(item.amountMinor),
    stageLabels[item.stage],
    item.version,
    item.updatedAt,
    item.dueAt ?? '',
  ]));

  lines.push(row([]));
  lines.push(row(['# Evidence versions']));
  lines.push(row(['slot', 'revision', 'title', 'created_at', 'verified_at']));
  for (const ev of item.evidence) {
    lines.push(row([ev.slot, ev.revision, ev.title, ev.createdAt, ev.verifiedAt ?? 'unverified']));
  }

  if (item.assessment) {
    lines.push(row([]));
    lines.push(row(['# Latest recommendation']));
    lines.push(row(['revision', 'outcome', 'reason', 'rationale', 'created_at']));
    lines.push(row([item.assessment.revision, item.assessment.outcome, item.assessment.reason, item.assessment.rationale, item.assessment.createdAt]));
  }

  if (item.decision) {
    lines.push(row([]));
    lines.push(row(['# Recorded decision (simulated)']));
    lines.push(row(['outcome', 'reason', 'rationale', 'created_at']));
    lines.push(row([item.decision.outcome, item.decision.reason, item.decision.rationale, item.decision.createdAt]));
  }

  lines.push(row([]));
  lines.push(row(['# Activity timeline']));
  lines.push(row(['version', 'action', 'stage', 'created_at', 'note']));
  for (const ev of item.activity) {
    lines.push(row([ev.version, ev.action, ev.stage, ev.createdAt, ev.note ?? '']));
  }

  return lines.join('\r\n') + '\r\n';
}

export type AuditCsvRow = {
  id: string;
  caseRef: string;
  action: string;
  stage: string;
  version: number;
  createdAt: string;
};

export function buildAuditCsv(rows: AuditCsvRow[], workspaceSlug: string): string {
  const lines: string[] = [];
  lines.push(row(['# Casefile audit export (masked · no personal identifiers or document text)']));
  lines.push(row(['workspace', 'event_id', 'case_ref', 'action', 'stage', 'version', 'created_at']));
  for (const r of rows) {
    lines.push(row([workspaceSlug, r.id, r.caseRef, r.action, r.stage, r.version, r.createdAt]));
  }
  return lines.join('\r\n') + '\r\n';
}
