import type { CaseDetail, CaseSummary } from './http';
import type { Analytics } from '@/features/workspaces/analytics';
import { displayAmount, stageLabels } from './presentation';

/** Quote a cell and neutralize formula-like leading characters (=, +, -, @, tab, CR). */
function cell(value: string | number | null | undefined): string {
  let s = value == null ? '' : String(value);
  // Neutralize formula-like cells, including a formula character hidden behind leading whitespace
  // (spreadsheets trim leading spaces before evaluating, so " =1+1" is still a formula).
  if (/^[=+\-@\t\r]/.test(s) || /^[=+\-@]/.test(s.trimStart())) s = `'${s}`;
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

const stageLabel = (stage: string) => stageLabels[stage as CaseSummary['stage']] ?? stage;

export function buildReportCsv(analytics: Analytics, workspaceName: string): string {
  const k = analytics.kpis;
  const lines: string[] = [];
  lines.push(row(['# Casefile analytics export (synthetic demonstration · aggregates only, no personal identifiers)']));
  lines.push(row(['workspace', workspaceName]));
  lines.push(row(['generated_at', analytics.asOf]));
  lines.push(row(['events_considered', analytics.eventsConsidered]));

  lines.push(row([]));
  lines.push(row(['# Key metrics']));
  lines.push(row(['metric', 'value']));
  lines.push(row(['Total cases', k.total]));
  lines.push(row(['Overdue actions', k.overdue]));
  lines.push(row(['Decisions recorded', k.decisions]));
  lines.push(row(['Approved', k.approved]));
  lines.push(row(['Declined', k.declined]));
  lines.push(row(['Approval rate %', k.approvalRate ?? '–']));
  lines.push(row(['Avg decision turnaround (days)', k.avgTurnaroundDays ?? '–']));
  lines.push(row(['Activity (last 7 days)', k.activity7d]));

  lines.push(row([]));
  lines.push(row(['# Pipeline by stage']));
  lines.push(row(['stage', 'count']));
  for (const [stage, count] of Object.entries(analytics.stages)) {
    lines.push(row([stageLabel(stage), count]));
  }

  lines.push(row([]));
  lines.push(row(['# Case ageing by stage']));
  lines.push(row(['stage', 'open_cases', 'avg_days_in_stage', 'oldest_days']));
  for (const a of analytics.ageing) {
    lines.push(row([stageLabel(a.stage), a.openCount, a.avgDaysInStage, a.oldestDays]));
  }

  lines.push(row([]));
  lines.push(row(['# Decision turnaround']));
  lines.push(row(['case_ref', 'days', 'outcome']));
  for (const c of analytics.turnaround.cases) {
    lines.push(row([c.caseRef, c.days, stageLabel(c.outcome)]));
  }

  if (analytics.priority) {
    lines.push(row([]));
    lines.push(row(['# Heuristic prioritisation (synthetic demonstration · not a credit score or ML model)']));
    lines.push(row(['case_ref', 'applicant', 'amount', 'stage', 'priority_score', 'reasons']));
    for (const p of analytics.priority) {
      lines.push(row([p.caseRef, p.applicantName ?? '', displayAmount(p.amountMinor), stageLabel(p.stage), p.score, p.reasons.join('; ')]));
    }
  }

  return lines.join('\r\n') + '\r\n';
}
