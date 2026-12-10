// Read model for the regulatory report (O-level, managers and compliance). A pure projection that composes the
// settlement, decision and grievance figures an insurer reports to IRDAI, over the last 12 months. It reads live
// records, never mutates, and holds no targets of its own: every figure is counted from decisions and grievances.
import 'server-only';
import type { Db } from '../db.ts';
import { claimDecisionRates, publicSettlementFigures } from './claims-analytics.ts';
import { opsGrievanceMix } from './ops-overview.ts';

export type RegLineRow = {
  line: string | null; // null = all lines
  decisions: number;
  approvals: number;
  rejected: number;
  straightThrough: number;
  settlementPct: number | null;
};

export type RegulatoryReport = {
  periodDays: number;
  settlement: {
    decidedClaims: number;
    settledClaims: number;
    repudiatedClaims: number;
    ratioPct: number | null;
    medianSettlementH: number | null;
    paidCount: number;
  };
  byLine: RegLineRow[];
  grievance: {
    resolved: number;
    resolvedOnTime: number;
    disposalPct: number | null;
    open: number;
    dueSoon: number;
    avgOpenDays: number | null;
    byCategory: Array<{ category: string; count: number }>;
    byLevel: Array<{ level: string; count: number }>;
  };
};

const pct = (num: number, denom: number): number | null => (denom > 0 ? Math.round((num / denom) * 1000) / 10 : null);

/** The 12-month regulatory snapshot: claim settlement ratio, settlement time and grievance disposal. */
export async function regulatoryReport(db: Db, at: Date): Promise<RegulatoryReport> {
  const [settle, rates, grievance] = await Promise.all([
    publicSettlementFigures(db, at),
    claimDecisionRates(db, at, { period: 365, line: 'all' }),
    opsGrievanceMix(db, at),
  ]);
  const byLine: RegLineRow[] = rates.map((r) => ({
    line: r.line,
    decisions: r.decisions,
    approvals: r.approvals,
    rejected: r.rejected,
    straightThrough: r.straightThrough,
    settlementPct: pct(r.approvals, r.decisions),
  }));
  const all = rates.find((r) => r.line === null);
  const open = grievance.byStatus.filter((s) => s.status !== 'resolved' && s.status !== 'closed').reduce((n, s) => n + s.count, 0);
  return {
    periodDays: 365,
    settlement: {
      decidedClaims: settle.decidedClaims,
      settledClaims: settle.settledClaims,
      repudiatedClaims: all?.rejected ?? 0,
      ratioPct: pct(settle.settledClaims, settle.decidedClaims),
      medianSettlementH: settle.medianSettlementH,
      paidCount: settle.paidCount,
    },
    byLine,
    grievance: {
      resolved: grievance.resolvedCount,
      resolvedOnTime: grievance.resolvedOnTime,
      disposalPct: pct(grievance.resolvedOnTime, grievance.resolvedCount),
      open,
      dueSoon: grievance.dueSoon,
      avgOpenDays: grievance.avgOpenDays,
      byCategory: grievance.openByCategory,
      byLevel: grievance.openByLevel,
    },
  };
}
