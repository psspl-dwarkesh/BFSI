// Renewal analytics for /ops/renewals: conversion (issued over issued, lost and lapsed) and premium retained,
// broken down by product, region, channel, payment method, agent, and the control group (renewals held out of
// automated outreach, §7.1 measurement). Only reads; one aggregate query over the
// renewals that closed in the period. Lost includes ported out. Money is integer paise.
import 'server-only';
import type { Db } from '../db.ts';
import { conversionRate, type Period } from './analytics-math.ts';

export type RenewalDimension = 'product' | 'region' | 'channel' | 'method' | 'agent' | 'group';

export type RenewalBreakdownRow = {
  dim: RenewalDimension;
  key: string;
  label: string;
  issued: number;
  lost: number;
  lapsed: number;
  /** Expiring premium on renewals that were issued. */
  retainedPaise: number;
  /** Expiring premium on renewals that were lost or lapsed. */
  lostPaise: number;
  /** Premium on the renewed policies (the expiring premium when the new policy is not linked). */
  renewedPaise: number;
};

export type RenewalTotals = Omit<RenewalBreakdownRow, 'dim' | 'key' | 'label'> & { conversion: number | null; premiumRetention: number | null };

export type RenewalAnalytics = {
  period: Period;
  totals: RenewalTotals;
  byDimension: Record<RenewalDimension, RenewalBreakdownRow[]>;
};

const DIMENSIONS: RenewalDimension[] = ['product', 'region', 'channel', 'method', 'agent', 'group'];

const METHOD_LABELS: Record<string, string> = {
  upi: 'UPI', card: 'Card', netbanking: 'Net banking', wallet: 'Wallet', mandate: 'Auto-debit mandate', invoice: 'Invoice', instalment: 'Instalments',
};

export async function renewalAnalytics(db: Db, at: Date, period: Period): Promise<RenewalAnalytics> {
  const rows = await db.query<Omit<RenewalBreakdownRow, 'label'> & { label: string | null }>(
    `with closed as (
       select r.status, r.control_group, p.premium_paise as expiring, np.premium_paise as renewed,
              p.product_code, pr.name as product_name, py.region, p.agent_user_id, u.display_name as agent_name,
              (select pp.method from insure.premium_payments pp
                where pp.renewal_id = r.id and pp.status = 'success'
                order by pp.completed_at desc nulls last limit 1) as method
         from insure.renewals r
         join insure.policies p on p.id = r.policy_id
         join insure.products pr on pr.code = p.product_code
         join insure.parties py on py.id = p.party_id
         left join insure.users u on u.id = p.agent_user_id
         left join insure.policies np on np.id = r.new_policy_id
        where r.status in ('issued','lost','ported_out','lapsed')
          and coalesce(r.status_changed_at, r.due_date::timestamptz) > $1::timestamptz - make_interval(days => $2::int)
          and coalesce(r.status_changed_at, r.due_date::timestamptz) <= $1::timestamptz
     )
     select d.dim, d.key, max(d.label) as label,
            count(*) filter (where c.status = 'issued')::int as issued,
            count(*) filter (where c.status in ('lost','ported_out'))::int as lost,
            count(*) filter (where c.status = 'lapsed')::int as lapsed,
            coalesce(sum(c.expiring) filter (where c.status = 'issued'), 0)::float8 as "retainedPaise",
            coalesce(sum(c.expiring) filter (where c.status <> 'issued'), 0)::float8 as "lostPaise",
            coalesce(sum(coalesce(c.renewed, c.expiring)) filter (where c.status = 'issued'), 0)::float8 as "renewedPaise"
       from closed c
       cross join lateral (values
         ('product', c.product_code, c.product_name),
         ('region', coalesce(c.region, 'unassigned'), c.region),
         ('channel', case when c.agent_user_id is null then 'direct' else 'agent' end, null),
         ('method', coalesce(c.method, 'none'), null),
         ('agent', coalesce(c.agent_user_id::text, 'direct'), c.agent_name),
         ('group', case when c.control_group then 'control' else 'treated' end, null)
       ) as d(dim, key, label)
      group by d.dim, d.key
      order by d.dim, count(*) desc, d.key`,
    [at.toISOString(), period],
  );

  const labelFor = (r: { dim: RenewalDimension; key: string; label: string | null }): string => {
    if (r.dim === 'channel') return r.key === 'agent' ? 'Agent sourced' : 'Direct';
    if (r.dim === 'method') return r.key === 'none' ? 'No premium received' : METHOD_LABELS[r.key] ?? r.key;
    if (r.dim === 'agent' && r.key === 'direct') return 'Direct (no agent)';
    if (r.dim === 'group') return r.key === 'control' ? 'Control group: no automated outreach' : 'With automated outreach';
    if (r.dim === 'region') return r.key === 'unassigned' ? 'Region not recorded' : r.key.charAt(0).toUpperCase() + r.key.slice(1);
    return r.label ?? r.key;
  };

  const byDimension = Object.fromEntries(DIMENSIONS.map((dim) => [dim, [] as RenewalBreakdownRow[]])) as Record<RenewalDimension, RenewalBreakdownRow[]>;
  for (const r of rows) byDimension[r.dim]?.push({ ...r, label: labelFor(r) });

  // Channel splits every closed renewal into agent or direct, so its rows sum to the totals.
  const sum = (k: 'issued' | 'lost' | 'lapsed' | 'retainedPaise' | 'lostPaise' | 'renewedPaise') => byDimension.channel.reduce((n, r) => n + r[k], 0);
  const issued = sum('issued');
  const lost = sum('lost');
  const lapsed = sum('lapsed');
  const retainedPaise = sum('retainedPaise');
  const lostPaise = sum('lostPaise');
  return {
    period,
    totals: {
      issued, lost, lapsed, retainedPaise, lostPaise, renewedPaise: sum('renewedPaise'),
      conversion: conversionRate({ issued, lost, lapsed }),
      premiumRetention: retainedPaise + lostPaise > 0 ? retainedPaise / (retainedPaise + lostPaise) : null,
    },
    byDimension,
  };
}
