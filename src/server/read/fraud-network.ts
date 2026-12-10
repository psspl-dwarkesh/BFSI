// Read model for the fraud network graph (O6). It finds rings: entities shared by two or more claims where at
// least one claim is flagged by the fraud model. Entities are the policyholder, the hospital or garage, and the
// bank account money would be paid to (by its fingerprint, never the number). Pure projection, claim scope applied,
// so a staff member only ever sees claims in their line and region. No sensitive value leaves the server.
import 'server-only';
import type { UserActor } from '../core/types.ts';
import type { Db } from '../db.ts';
import { claimScope } from '../policy.ts';

export type FraudNode =
  | { id: string; kind: 'claim'; label: string; holder: string; score: number | null; band: string | null; flagged: boolean }
  | { id: string; kind: 'party' | 'hospital' | 'garage' | 'account'; label: string };
export type FraudEdge = { from: string; to: string; via: string };
export type FraudNetwork = { nodes: FraudNode[]; edges: FraudEdge[]; ringCount: number };

type Link = { claimNo: string; holder: string; score: number | null; band: string | null; flagged: boolean; entityId: string; entityKind: 'party' | 'hospital' | 'garage' | 'account'; entityLabel: string };

/** The links between flagged claims and the entities they share, for the network view. */
export async function opsFraudNetwork(db: Db, actor: UserActor, at: Date): Promise<FraudNetwork> {
  const scope = claimScope(actor, 1, at.toISOString());
  // Every (claim, entity) link in scope, with the claim's worst fraud score. The entity is the policyholder, the
  // hospital or garage on the claim, or the bank account a payment on the claim targets.
  const links = await db.query<Link>(
    `with scoped as (
       select c.id as claim_id, c.claim_no as "claimNo", py.id as party_id, py.name as holder,
              c.hospital_id, c.garage_id,
              (select max(fa.score) from insure.fraud_alerts fa where fa.claim_id = c.id) as score,
              (select fa.band from insure.fraud_alerts fa where fa.claim_id = c.id order by fa.score desc limit 1) as band
         from insure.claims c
         join insure.policies p on p.id = c.policy_id
         join insure.parties py on py.id = p.party_id
        where ${scope.sql}
     )
     select "claimNo", holder, score, (score is not null) as flagged, band,
            'party:' || party_id as "entityId", 'party'::text as "entityKind", holder as "entityLabel"
       from scoped
     union all
     select s."claimNo", s.holder, s.score, (s.score is not null), s.band,
            'hospital:' || s.hospital_id, 'hospital', pr.name
       from scoped s join insure.partners pr on pr.id = s.hospital_id where s.hospital_id is not null
     union all
     select s."claimNo", s.holder, s.score, (s.score is not null), s.band,
            'garage:' || s.garage_id, 'garage', pr.name
       from scoped s join insure.partners pr on pr.id = s.garage_id where s.garage_id is not null
     union all
     select distinct s."claimNo", s.holder, s.score, (s.score is not null), s.band,
            'account:' || pa.account_fingerprint, 'account', 'Bank account at ' || pa.bank_name
       from scoped s
       join insure.payments pm on pm.claim_id = s.claim_id
       join insure.payee_accounts pa on pa.id = pm.payee_account_id`,
    scope.params);

  // Keep only entities shared by two or more claims, and only if at least one of those claims is flagged: that is
  // what makes a ring worth showing.
  const byEntity = new Map<string, Link[]>();
  for (const l of links) {
    const arr = byEntity.get(l.entityId) ?? [];
    arr.push(l);
    byEntity.set(l.entityId, arr);
  }
  const nodes = new Map<string, FraudNode>();
  const edges: FraudEdge[] = [];
  let ringCount = 0;
  for (const [entityId, group] of byEntity) {
    const claimNos = new Set(group.map((g) => g.claimNo));
    if (claimNos.size < 2) continue;
    if (!group.some((g) => g.flagged)) continue;
    ringCount += 1;
    const first = group[0];
    nodes.set(entityId, { id: entityId, kind: first.entityKind, label: first.entityLabel });
    for (const g of group) {
      if (!nodes.has(g.claimNo)) nodes.set(g.claimNo, { id: g.claimNo, kind: 'claim', label: g.claimNo, holder: g.holder, score: g.score, band: g.band, flagged: g.flagged });
      edges.push({ from: g.claimNo, to: entityId, via: first.entityKind });
    }
  }
  return { nodes: [...nodes.values()], edges, ringCount };
}
