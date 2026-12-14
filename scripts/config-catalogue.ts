// Shared by the full demo seed and the config top-up: the configuration rows the domain services read with
// liveConfig() (checklists, authority matrix, message templates) and the demo mobile numbers used for OTP sign-in.
// Plain Node with type stripping: only data modules are imported from src.

import type { Client } from 'pg';
import { CLAIM_CHECKLISTS, DEFAULT_AUTHORITY_MATRIX } from '../src/server/domain/claims/checklists.ts';
import { CORE_TEMPLATES } from '../src/server/domain/templates.ts';
import { RENEWAL_TEMPLATES } from '../src/server/domain/renewals/templates.ts';
import { SALES_TEMPLATES } from '../src/server/domain/sales/templates.ts';
import { DEFAULT_PLAN_CATALOGUE, PLAN_CATALOGUE_KEY } from '../src/server/domain/sales/catalogue.ts';
import { CLAIM_ASSIGNMENT_KEY, DEFAULT_ASSIGNMENT_RULES } from '../src/server/domain/claims/assignment.ts';

export type CatalogueEntry = { kind: string; key: string; body: unknown; authorPersona: string; approverPersona: string; reason: string };

export function configCatalogue(): CatalogueEntry[] {
  const out: CatalogueEntry[] = [];
  for (const [key, body] of Object.entries(CLAIM_CHECKLISTS)) {
    out.push({ kind: 'checklist', key, body, authorPersona: 'admin', approverPersona: 'ops-manager', reason: `Document checklist for ${key.replace(/_/g, ' ')} claims` });
  }
  out.push({ kind: 'authority_matrix', key: 'default', body: DEFAULT_AUTHORITY_MATRIX, authorPersona: 'admin', approverPersona: 'ops-manager', reason: 'Approval authority by level' });
  for (const [key, body] of Object.entries({ ...CORE_TEMPLATES, ...RENEWAL_TEMPLATES, ...SALES_TEMPLATES })) {
    out.push({ kind: 'template', key, body, authorPersona: 'admin', approverPersona: 'ops-manager', reason: 'Approved message template' });
  }
  out.push({ kind: 'rule_set', key: PLAN_CATALOGUE_KEY, body: DEFAULT_PLAN_CATALOGUE, authorPersona: 'admin', approverPersona: 'ops-manager', reason: 'Plans offered to new customers' });
  // The claims manager writes the assignment rules and the administrator approves them. None to start with.
  out.push({ kind: 'rule_set', key: CLAIM_ASSIGNMENT_KEY, body: DEFAULT_ASSIGNMENT_RULES, authorPersona: 'ops-manager', approverPersona: 'admin', reason: 'No assignment rules yet: new claims go to whoever on the team can take them' });
  return out;
}

/**
 * Inserts a live version for every catalogue entry that has no live version yet. Never edits or retires an
 * existing row, so a configuration changed through the admin console stays as it is.
 */
export async function ensureLiveConfig(client: Client, at = new Date()): Promise<{ added: string[] }> {
  const personas = await client.query<{ persona: string; id: string }>('select persona, id from insure.users where persona is not null');
  const idOf = new Map(personas.rows.map((r) => [r.persona, r.id]));
  const added: string[] = [];
  const day = 86_400_000;
  for (const e of configCatalogue()) {
    const live = await client.query('select 1 from insure.config_items where kind = $1 and key = $2 and state = $3', [e.kind, e.key, 'live']);
    if (live.rowCount) continue;
    const v = await client.query<{ v: number | null }>('select max(version) as v from insure.config_items where kind = $1 and key = $2', [e.kind, e.key]);
    const version = (v.rows[0]?.v ?? 0) + 1;
    const author = idOf.get(e.authorPersona) ?? 'system:seed';
    const approver = idOf.get(e.approverPersona) ?? 'system:seed-approver';
    // every live item has a named business owner, by area: renewals, grievances, otherwise claims
    const owner = idOf.get(ownerPersonaFor(e.kind, e.key)) ?? null;
    await client.query(
      `insert into insure.config_items(kind, key, version, state, body, reason, author, approver, business_owner_id, effective_from, created_at, approved_at, live_at)
       values ($1,$2,$3,'live',$4,$5,$6,$7,$10,$8,$9,$8,$8)`,
      [e.kind, e.key, version, JSON.stringify(e.body), e.reason, author, approver,
        new Date(at.getTime() - 30 * day).toISOString(), new Date(at.getTime() - 31 * day).toISOString(), owner]);
    added.push(`${e.kind}/${e.key}@v${version}`);
  }
  return { added };
}

/** The persona who answers for a configuration item, by area. */
export function ownerPersonaFor(kind: string, key: string): string {
  if (key === 'plan_catalogue' || key.startsWith('sales.')) return 'ops-underwriter';
  if (kind === 'offer' || kind === 'cadence' || key.startsWith('renewal')) return 'ops-renewal';
  if (kind === 'template' && key.startsWith('grievance.')) return 'ops-grievance';
  return 'ops-manager';
}

/**
 * Every demo user gets a mobile on their user row so one-time codes work at every front door: customers use the
 * number on their party record; partner, staff and admin users get a stable 98100xxxxx number by persona order.
 */
export async function ensureDemoMobiles(client: Client): Promise<number> {
  const customers = await client.query(
    `update insure.users u set mobile = p.mobile from insure.parties p
      where p.id = u.party_id and u.mobile is null and p.mobile is not null`);
  const others = await client.query(
    `with ranked as (
       select id, row_number() over (order by persona) as n from insure.users where kind <> 'customer' and persona is not null
     )
     update insure.users u set mobile = '98100' || lpad(r.n::text, 5, '0')
       from ranked r where r.id = u.id and u.mobile is null`);
  return (customers.rowCount ?? 0) + (others.rowCount ?? 0);
}

export function demoMobileFor(rank: number): string {
  return `98100${String(rank).padStart(5, '0')}`;
}
