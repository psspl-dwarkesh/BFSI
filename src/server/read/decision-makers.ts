// Links the model register to the code (/admin/models). Reads, in the last 90 days, how many records carry each
// reference the code stores, straight from the tables that hold them, then joins the register entry and the
// business owner. Only reads. The reference list and the matching are pure (decision-refs.ts).
import 'server-only';
import type { Db } from '../db.ts';
import {
  registryMatches, summariseRefs, type MakerSummary, type RefCount, type RefSource,
} from './decision-refs.ts';

export const REF_WINDOW_DAYS = 90;

/** One query: every place a reference is stored, counted over the window. $1 is now. */
const COUNT_SQL = `
  with w as (select ($1::timestamptz - interval '${REF_WINDOW_DAYS} days') as since, $1::timestamptz as upto)
  select 'decisions' as source, d.decided_by_rule as ref, count(*)::int as records, max(d.decided_at)::text as "lastAt"
    from insure.decisions d, w
   where d.decided_by_rule is not null and d.decided_at > w.since and d.decided_at <= w.upto
   group by 2
  union all
  select 'audit', a.actor, count(*)::int, max(a.at)::text
    from insure.audit_events a, w
   where a.at > w.since and a.at <= w.upto and a.actor ~ '^(rule|rules|model|calc):'
   group by 2
  union all
  select 'fraud_alerts', fa.model_ref, count(*)::int, max(fa.raised_at)::text
    from insure.fraud_alerts fa, w
   where fa.raised_at > w.since and fa.raised_at <= w.upto
   group by 2
  union all
  select 'renewals', r.model_ref, count(*)::int, max(r.scored_at)::text
    from insure.renewals r, w
   where r.model_ref is not null and r.scored_at > w.since and r.scored_at <= w.upto
   group by 2
  union all
  select 'renewal_nba', a.detail ->> 'nbaRef', count(*)::int, max(a.at)::text
    from insure.audit_events a, w
   where a.action = 'decision.renewal_score' and a.detail ->> 'nbaRef' is not null and a.at > w.since and a.at <= w.upto
   group by 2
  union all
  select 'assistant', m.engine, count(*)::int, max(m.at)::text
    from insure.assistant_messages m, w
   where m.role = 'assistant' and m.engine is not null and m.at > w.since and m.at <= w.upto
   group by 2
  union all
  select 'claim_lane', c.lane_set_by, count(*)::int, max(c.created_at)::text
    from insure.claims c, w
   where c.lane_set_by ~ '^(rule|model):' and c.created_at > w.since and c.created_at <= w.upto
   group by 2
  union all
  select 'assessments', x.ref, count(*)::int, max(x.at)::text
    from (select a.author as ref, a.created_at as at from insure.assessments a, w where a.author ~ '^(rule|calc|model):' and a.created_at > w.since and a.created_at <= w.upto
          union all
          select a.meta ->> 'engine', a.created_at from insure.assessments a, w where a.meta ->> 'engine' is not null and a.created_at > w.since and a.created_at <= w.upto) x
   group by 2
  union all
  select 'sales_quote', q.rules_ref, count(*)::int, max(q.created_at)::text
    from insure.proposal_quotes q, w
   where q.created_at > w.since and q.created_at <= w.upto
   group by 2
  union all
  select 'sales_decision', pd.decided_by_rule, count(*)::int, max(pd.decided_at)::text
    from insure.proposal_decisions pd, w
   where pd.decided_by_rule is not null and pd.decided_at > w.since and pd.decided_at <= w.upto
   group by 2
  union all
  select 'photo_fill', f.engine, count(*)::int, max(f.created_at)::text
    from insure.claim_photo_fills f, w
   where f.created_at > w.since and f.created_at <= w.upto
   group by 2`;

export type RegistryRef = { id: string; modelKey: string; version: string; stage: string; businessOwnerName: string | null };

export type DecisionMakerRow = MakerSummary & {
  /** Register entries that correspond to this reference, champion first. */
  registry: RegistryRef[];
  /** Who answers for it: the register entry's business owner, else the owner of the configuration it runs on. */
  ownerName: string | null;
  ownerVia: 'register' | 'configuration' | null;
};

export type DecisionMakerRegister = {
  windowDays: number;
  makers: DecisionMakerRow[];
  /** Stored references no code reference matches (older versions, or a reference the code no longer writes). */
  unmatched: Array<RefCount & { registry: RegistryRef[] }>;
};

export async function decisionMakerRegister(db: Db, at: Date): Promise<DecisionMakerRegister> {
  const [counts, registry, owners] = await Promise.all([
    db.query<RefCount & { source: RefSource }>(COUNT_SQL, [at.toISOString()]),
    db.query<RegistryRef>(
      `select m.id, m.model_key as "modelKey", m.version, m.stage, bo.display_name as "businessOwnerName"
         from insure.models m left join insure.users bo on bo.id = m.business_owner_id`),
    db.query<{ kind: string; key: string; owner: string | null }>(
      `select ci.kind, ci.key, bo.display_name as owner
         from insure.config_items ci left join insure.users bo on bo.id = ci.business_owner_id
        where ci.state = 'live'`),
  ]);
  const { makers, unmatched } = summariseRefs(counts);
  const ownerOf = (kind: string, key: string) => owners.find((o) => o.kind === kind && o.key === key)?.owner ?? null;
  const rows = makers.map((m): DecisionMakerRow => {
    const hits = registryMatches(m.maker, m.counts.map((c) => c.ref), registry);
    const fromRegistry = hits.find((h) => h.businessOwnerName)?.businessOwnerName ?? null;
    const fromConfig = m.maker.config ? ownerOf(m.maker.config.kind, m.maker.config.key) : null;
    return {
      ...m, registry: hits,
      ownerName: fromRegistry ?? fromConfig,
      ownerVia: fromRegistry ? 'register' : fromConfig ? 'configuration' : null,
    };
  });
  return {
    windowDays: REF_WINDOW_DAYS,
    makers: rows,
    unmatched: unmatched.map((u) => ({ ...u, registry: registry.filter((r) => `${r.modelKey}@${r.version}` === u.ref) })),
  };
}
