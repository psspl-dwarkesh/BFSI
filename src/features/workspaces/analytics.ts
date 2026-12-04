import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { CaseSummary } from '@/features/cases/http';
import { queryCases } from '@/features/cases/http';
import { readAudit, readOverview, type AuditEvent, type Overview } from './overview';
import type { Membership } from './read';
import { canReadCases } from './read';

const DAY = 86_400_000;
const OPEN_STAGES = new Set(['draft', 'review_ready', 'in_review', 'needs_evidence', 'decision_ready']);

export const actionLabels: Record<string, string> = {
  createCase: 'Case created', saveDraft: 'Draft saved', submitIntake: 'Intake submitted', claimCase: 'Review claimed',
  addEvidence: 'Evidence added', requestEvidence: 'Evidence requested', verifyEvidence: 'Evidence verified', resubmitEvidence: 'Evidence resubmitted',
  saveAssessmentDraft: 'Assessment saved', submitAssessment: 'Recommendation submitted', claimDecision: 'Decision claimed',
  recordDecision: 'Decision recorded', returnForReassessment: 'Returned for reassessment',
};

export type StageAgeing = { stage: string; openCount: number; avgDaysInStage: number; oldestDays: number };
export type ThroughputDay = { day: string; label: string; count: number };
export type TurnaroundCase = { caseRef: string; days: number; outcome: string };
export type PrioritySignal = { caseRef: string; applicantName: string | null; amountMinor: string | null; stage: string; score: number; reasons: string[] };
export type Insight = { tone: 'ok' | 'info' | 'warn'; title: string; detail: string };

export type Analytics = {
  asOf: string;
  eventsConsidered: number;
  kpis: {
    total: number; overdue: number; assigned: number;
    decisions: number; approved: number; declined: number;
    approvalRate: number | null; avgTurnaroundDays: number | null; activity7d: number;
  };
  stages: Record<string, number>;
  ageing: StageAgeing[];
  throughput: ThroughputDay[];
  turnaround: { avgDays: number | null; isSample: boolean; cases: TurnaroundCase[] };
  priority: PrioritySignal[] | null;
  insights: Insight[];
};

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Pure derivation of workspace analytics from already-fetched data. */
export function computeAnalytics(
  overview: Overview,
  audit: AuditEvent[],
  cases: CaseSummary[] | null,
  now: number = Date.now(),
): Analytics {
  const stages = overview.stages;
  const approved = stages.approved ?? 0;
  const declined = stages.declined ?? 0;
  const decisions = approved + declined;

  // Group audit events by case for turnaround, and for ageing when the viewer cannot read cases.
  const byCase = new Map<string, AuditEvent[]>();
  for (const event of audit) {
    const list = byCase.get(event.caseRef);
    if (list) list.push(event);
    else byCase.set(event.caseRef, [event]);
  }

  const turnaroundCases: TurnaroundCase[] = [];
  for (const [caseRef, events] of byCase) {
    const sorted = [...events].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    const opened = sorted.find((event) => event.action === 'createCase');
    const decided = sorted.find((event) => event.action === 'recordDecision');
    if (opened && decided) {
      turnaroundCases.push({
        caseRef,
        days: round1((Date.parse(decided.createdAt) - Date.parse(opened.createdAt)) / DAY),
        outcome: decided.stage,
      });
    }
  }

  // Case ageing by stage. Prefer the live case list (every open case, accurate time in stage);
  // fall back to the recent-events feed only when the viewer cannot read cases (e.g. an auditor).
  const ageingByStage = new Map<string, { count: number; totalDays: number; oldest: number }>();
  const addAge = (stage: string, enteredAt: string) => {
    if (!OPEN_STAGES.has(stage)) return;
    const days = (now - Date.parse(enteredAt)) / DAY;
    const bucket = ageingByStage.get(stage) ?? { count: 0, totalDays: 0, oldest: 0 };
    bucket.count += 1;
    bucket.totalDays += days;
    bucket.oldest = Math.max(bucket.oldest, days);
    ageingByStage.set(stage, bucket);
  };
  if (cases) {
    for (const c of cases) addAge(c.stage, c.updatedAt);
  } else {
    for (const events of byCase.values()) {
      const sorted = [...events].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
      const latest = sorted[sorted.length - 1];
      addAge(latest.stage, latest.createdAt);
    }
  }

  const ageing: StageAgeing[] = [...ageingByStage.entries()]
    .map(([stage, b]) => ({ stage, openCount: b.count, avgDaysInStage: round1(b.totalDays / b.count), oldestDays: round1(b.oldest) }))
    .sort((a, b) => b.avgDaysInStage - a.avgDaysInStage);

  // Throughput over the last 14 days, bucketed by the IST calendar day so the bars line up with
  // the IST timestamps shown everywhere else (en-CA formats as YYYY-MM-DD).
  const istDayKey = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
  const throughput: ThroughputDay[] = [];
  const dayFmt = new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', timeZone: 'Asia/Kolkata' });
  const counts = new Map<string, number>();
  for (const event of audit) {
    const key = istDayKey(new Date(event.createdAt));
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  let activity7d = 0;
  for (let i = 13; i >= 0; i -= 1) {
    const date = new Date(now - i * DAY);
    const key = istDayKey(date);
    const count = counts.get(key) ?? 0;
    if (i < 7) activity7d += count;
    throughput.push({ day: key, label: dayFmt.format(date), count });
  }

  const turnaroundDays = turnaroundCases.map((c) => c.days);
  const avgTurnaround = turnaroundDays.length
    ? round1(turnaroundDays.reduce((sum, d) => sum + d, 0) / turnaroundDays.length)
    : null;
  // The audit feed holds the most recent events only, so turnaround may cover fewer cases than the
  // full decision count. Flag that so the UI and insight copy can say so honestly.
  const turnaroundIsSample = turnaroundCases.length < decisions;

  // Heuristic prioritisation of open cases — a synthetic demonstration signal, not a credit score or ML model.
  let priority: PrioritySignal[] | null = null;
  if (cases) {
    const open = cases.filter((c) => OPEN_STAGES.has(c.stage));
    const maxAmount = Math.max(1, ...open.map((c) => Number(c.amountMinor ?? 0)));
    const stageWeight: Record<string, number> = {
      decision_ready: 1, review_ready: 0.9, needs_evidence: 0.8, in_review: 0.6, draft: 0.3,
    };
    priority = open
      .map((c) => {
        const amount = Number(c.amountMinor ?? 0);
        const amountScore = amount / maxAmount;
        const ageDays = (now - Date.parse(c.updatedAt)) / DAY;
        const ageScore = Math.min(ageDays / 10, 1);
        const overdue = c.dueAt !== null && Date.parse(c.dueAt) < now;
        const stageScore = stageWeight[c.stage] ?? 0.5;
        const score = Math.round((amountScore * 0.35 + ageScore * 0.3 + stageScore * 0.2 + (overdue ? 1 : 0) * 0.15) * 100);
        const reasons: string[] = [];
        if (amountScore >= 0.66) reasons.push('High exposure');
        if (overdue) reasons.push('Past due date');
        if (ageScore >= 0.6) reasons.push(`Idle ${round1(ageDays)}d`);
        if (c.stage === 'decision_ready') reasons.push('Awaiting decision');
        else if (c.stage === 'needs_evidence') reasons.push('Blocked on evidence');
        if (!reasons.length) reasons.push('Routine priority');
        return { caseRef: c.caseRef, applicantName: c.applicantName, amountMinor: c.amountMinor, stage: c.stage, score, reasons };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
  }

  // Narrative insights, all computed from the aggregates above.
  const insights: Insight[] = [];
  const bottleneck = ageing[0];
  if (bottleneck && bottleneck.openCount > 0) {
    insights.push({
      tone: bottleneck.avgDaysInStage >= 5 ? 'warn' : 'info',
      title: 'Pipeline bottleneck',
      detail: `${bottleneck.openCount} ${bottleneck.openCount === 1 ? 'case is' : 'cases are'} sitting in “${stageLabel(bottleneck.stage)}” for an average of ${bottleneck.avgDaysInStage} day${bottleneck.avgDaysInStage === 1 ? '' : 's'}.`,
    });
  }
  if (decisions > 0) {
    const rate = Math.round((approved / decisions) * 100);
    insights.push({
      tone: 'ok',
      title: 'Decision outcomes',
      detail: `${rate}% approval across ${decisions} recorded decision${decisions === 1 ? '' : 's'}.${avgTurnaround !== null ? ` Intake to decision runs about ${avgTurnaround} day${avgTurnaround === 1 ? '' : 's'}${turnaroundIsSample ? ' on recent cases' : ''}.` : ''}`,
    });
  }
  if (overview.overdue > 0) {
    insights.push({
      tone: 'warn',
      title: 'Overdue work',
      detail: `${overview.overdue} active case${overview.overdue === 1 ? ' is' : 's are'} past the target SLA and need${overview.overdue === 1 ? 's' : ''} attention.`,
    });
  }
  if (!insights.length) {
    insights.push({ tone: 'ok', title: 'All clear', detail: 'No bottlenecks, overdue work or pending decisions in the current synthetic sample.' });
  }

  return {
    asOf: overview.asOf,
    eventsConsidered: audit.length,
    kpis: {
      total: overview.total, overdue: overview.overdue, assigned: overview.assigned,
      decisions, approved, declined,
      approvalRate: decisions > 0 ? Math.round((approved / decisions) * 100) : null,
      avgTurnaroundDays: avgTurnaround, activity7d,
    },
    stages,
    ageing,
    throughput,
    turnaround: { avgDays: avgTurnaround, isSample: turnaroundIsSample, cases: turnaroundCases.sort((a, b) => b.days - a.days) },
    priority,
    insights,
  };
}

function stageLabel(stage: string): string {
  const labels: Record<string, string> = {
    draft: 'Draft', review_ready: 'Ready for review', in_review: 'In review',
    needs_evidence: 'Needs evidence', decision_ready: 'Awaiting decision', approved: 'Approved', declined: 'Declined',
  };
  return labels[stage] ?? stage;
}

/** Fetch workspace data and compute analytics, respecting the viewer's role. */
export async function getAnalytics(db: SupabaseClient, slug: string, membership: Membership): Promise<Analytics> {
  const [overview, audit] = await Promise.all([readOverview(db, slug), readAudit(db, slug)]);
  let cases: CaseSummary[] | null = null;
  if (canReadCases(membership)) {
    const result = await queryCases(db, slug, new URLSearchParams({ limit: '100' }));
    if (!(result instanceof Response)) cases = result.items;
  }
  return computeAnalytics(overview, audit, cases);
}
