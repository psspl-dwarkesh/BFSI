// Read models for the Control Console (admin portal) inner pages A1–A8. Every function here is read-only:
// lists, counts and version histories for server components that call them through read() after
// requirePageRole('admin', …). Nothing here mutates. Admin pages are not claim-scoped; each query reaches
// broadly across the platform but only for data the control console presents.
import 'server-only';
import type { Db } from '../db.ts';
import { withKnownPoints, type KillSwitchView } from '../domain/kill-switches.ts';
import type { Role, StatusTone } from '../core/types.ts';

// ------------------------------------------------------------------ tone helpers (pure)

/** config_items.state → chip tone: live is good, in-flight states are info, rejected is critical, the rest neutral. */
export function configStateTone(state: string): StatusTone {
  switch (state) {
    case 'live': return 'good';
    case 'tested': case 'approved': case 'scheduled': return 'info';
    case 'rejected': return 'critical';
    default: return 'neutral'; // draft, retired
  }
}

/** partners.empanelment_status → chip tone. */
export function empanelmentTone(status: string): StatusTone {
  switch (status) {
    case 'active': return 'good';
    case 'pipeline': return 'info';
    case 'suspended': return 'warning';
    case 'delisted': return 'critical';
    default: return 'neutral';
  }
}

/** partners.cashless_status → chip tone. */
export function cashlessTone(status: string): StatusTone {
  switch (status) {
    case 'live': return 'good';
    case 'suspended': return 'warning';
    default: return 'neutral'; // not_applicable
  }
}

/** models.stage → chip tone. */
export function modelStageTone(stage: string): StatusTone {
  switch (stage) {
    case 'champion': return 'good';
    case 'challenger': return 'info';
    case 'shadow': return 'warning';
    default: return 'neutral'; // retired
  }
}

/** A risk tier/score bucket → chip tone (low is good, high is critical). */
export function riskTierTone(tier: string): StatusTone {
  switch (tier) {
    case 'low': return 'good';
    case 'medium': return 'info';
    case 'high': return 'critical';
    default: return 'neutral';
  }
}

// ------------------------------------------------------------------ A1: users & roles

export type AdminUserRow = {
  id: string;
  displayName: string;
  title: string | null;
  email: string;
  kind: string;
  roles: Role[] | null;
  lines: string[];
  regions: string[];
  authorityLimitPaise: number;
  active: boolean;
};

/** Who the list shows: the team (staff, partners and console accounts, the default), policyholders, or everyone. */
export type AdminUserShow = 'team' | 'customers' | 'all';

export type AdminUsersPage = {
  users: AdminUserRow[];
  /** How many match the filter; the list holds at most `limit` of them. */
  matching: number;
  limit: number;
  reviewQueue: { total: number; pending: number; overdue: number };
};

export async function adminUsersPage(db: Db, nowIso: string, filter: { q?: string; show?: AdminUserShow; limit?: number } = {}): Promise<AdminUsersPage> {
  const show = filter.show ?? 'team';
  const limit = Math.min(Math.max(filter.limit ?? 100, 1), 500);
  const q = (filter.q ?? '').trim().slice(0, 80);
  const kinds = show === 'customers' ? ['customer'] : show === 'team' ? ['admin', 'staff', 'partner'] : ['admin', 'staff', 'partner', 'customer'];
  const where = `u.kind = any($1::text[]) and ($2 = '' or u.display_name ilike '%' || $2 || '%' or u.email ilike '%' || $2 || '%' or coalesce(u.title, '') ilike '%' || $2 || '%')`;
  const [users, matching, reviewQueue] = await Promise.all([
    db.query<AdminUserRow>(
      `select u.id, u.display_name as "displayName", u.title, u.email, u.kind,
              (select array_agg(r.role order by r.role) from insure.role_assignments r
                where r.user_id = u.id and r.status = 'active') as roles,
              u.lines, u.regions, u.authority_limit_paise as "authorityLimitPaise", u.active
         from insure.users u
        where ${where}
        order by u.active desc, array_position(array['admin','staff','partner','customer'], u.kind), u.display_name
        limit $3`, [kinds, q, limit]),
    db.one<{ n: number }>(`select count(*)::int as n from insure.users u where ${where}`, [kinds, q]),
    db.maybe<{ total: number; pending: number; overdue: number }>(
      `select count(*)::int as total,
              count(*) filter (where decision is null)::int as pending,
              count(*) filter (where decision is null and due_at < $1::timestamptz)::int as overdue
         from insure.access_reviews`, [nowIso]),
  ]);
  return { users, matching: matching.n, limit, reviewQueue: reviewQueue ?? { total: 0, pending: 0, overdue: 0 } };
}

// ------------------------------------------------------------------ A1: access reviews

export type AdminAccessReviewRow = {
  id: string;
  campaign: string;
  userName: string;
  userKind: string;
  role: Role;
  reviewerId: string | null;
  reviewerName: string | null;
  dueAt: string;
  decision: 'confirm' | 'revoke' | null;
  decidedAt: string | null;
  note: string | null;
};

export function adminAccessReviews(db: Db): Promise<AdminAccessReviewRow[]> {
  return db.query<AdminAccessReviewRow>(
    `select ar.id, ar.campaign, u.display_name as "userName", u.kind as "userKind", ar.role,
            ar.reviewer_id::text as "reviewerId", rv.display_name as "reviewerName", ar.due_at::text as "dueAt", ar.decision,
            ar.decided_at::text as "decidedAt", ar.note
       from insure.access_reviews ar
       join insure.users u on u.id = ar.user_id
       left join insure.users rv on rv.id = ar.reviewer_id
      order by (ar.decision is not null), ar.due_at`);
}

// ------------------------------------------------------------------ config version rows (shared by A2/A3/A4)

export type AdminConfigVersion = {
  id: string;
  kind: string;
  key: string;
  version: number;
  state: string;
  reason: string;
  body: Record<string, unknown>;
  author: string;
  authorName: string | null;
  approver: string | null;
  approverName: string | null;
  /** The named person who answers for what this rule does (distinct from the author and the approver). */
  businessOwnerId: string | null;
  businessOwnerName: string | null;
  createdAt: string;
  approvedAt: string | null;
  liveAt: string | null;
};

async function configVersions(db: Db, kind: string): Promise<AdminConfigVersion[]> {
  return db.query<AdminConfigVersion>(
    `select ci.id, ci.kind, ci.key, ci.version, ci.state, ci.reason, ci.body,
            ci.author, au.display_name as "authorName", ci.approver, ap.display_name as "approverName",
            ci.business_owner_id::text as "businessOwnerId", bo.display_name as "businessOwnerName",
            ci.created_at::text as "createdAt", ci.approved_at::text as "approvedAt", ci.live_at::text as "liveAt"
       from insure.config_items ci
       left join insure.users au on au.id::text = ci.author
       left join insure.users ap on ap.id::text = ci.approver
       left join insure.users bo on bo.id = ci.business_owner_id
      where ci.kind = $1
      order by ci.key, ci.version desc`, [kind]);
}

// ------------------------------------------------------------------ A2: rules studio

export type AdminRuleGroup = { key: string; live: AdminConfigVersion | null; versions: AdminConfigVersion[] };

export async function adminRules(db: Db): Promise<AdminRuleGroup[]> {
  const rows = await configVersions(db, 'rule_set');
  return groupByKey(rows);
}

// ------------------------------------------------------------------ A3: thresholds

export async function adminThresholds(db: Db): Promise<AdminRuleGroup[]> {
  const rows = await configVersions(db, 'threshold');
  return groupByKey(rows);
}

function groupByKey(rows: AdminConfigVersion[]): AdminRuleGroup[] {
  const map = new Map<string, AdminConfigVersion[]>();
  for (const r of rows) {
    const list = map.get(r.key) ?? [];
    list.push(r);
    map.set(r.key, list);
  }
  return [...map.entries()].map(([key, versions]) => ({
    key,
    live: versions.find((v) => v.state === 'live') ?? null,
    versions,
  }));
}

// ------------------------------------------------------------------ A4: templates

export type AdminTemplateRow = {
  id: string;
  key: string;
  version: number;
  state: string;
  category: string | null;
  channels: string[];
  compliance: string | null;
  reason: string;
  liveAt: string | null;
  businessOwnerId: string | null;
  businessOwnerName: string | null;
};

export async function adminTemplates(db: Db): Promise<AdminTemplateRow[]> {
  const rows = await db.query<AdminConfigVersion>(
    `select ci.id, ci.kind, ci.key, ci.version, ci.state, ci.reason, ci.body,
            ci.author, null as "authorName", ci.approver, null as "approverName",
            ci.business_owner_id::text as "businessOwnerId", bo.display_name as "businessOwnerName",
            ci.created_at::text as "createdAt", ci.approved_at::text as "approvedAt", ci.live_at::text as "liveAt"
       from insure.config_items ci
       left join insure.users bo on bo.id = ci.business_owner_id
      where ci.kind = 'template' and ci.state = 'live'
      order by ci.key`);
  return rows.map((r) => {
    const body = r.body as { category?: string; channels?: string[]; compliance?: string };
    return {
      id: r.id, key: r.key, version: r.version, state: r.state,
      category: body.category ?? null,
      channels: Array.isArray(body.channels) ? body.channels : [],
      compliance: body.compliance ?? null,
      reason: r.reason, liveAt: r.liveAt,
      businessOwnerId: r.businessOwnerId, businessOwnerName: r.businessOwnerName,
    };
  });
}

// ------------------------------------------------------------------ A5: model registry

export type AdminModelRow = {
  id: string;
  modelKey: string;
  version: string;
  purpose: string;
  stage: string;
  riskTier: string;
  ownerId: string | null;
  ownerName: string | null;
  /** The latest endorsement of a promotion, by someone other than the owner (see promoteModel). */
  endorsedBy: string | null;
  endorsedAt: string | null;
  /** The named business owner, who answers for what the model decides. The model owner above runs it. */
  businessOwnerName: string | null;
  metrics: Record<string, number>;
  drift: Array<{ month?: string; psi?: number }>;
  decisionLogging: boolean;
  validationReport: string | null;
  registeredAt: string;
  promotedAt: string | null;
};

export function adminModels(db: Db): Promise<AdminModelRow[]> {
  return db.query<AdminModelRow>(
    `select m.id, m.model_key as "modelKey", m.version, m.purpose, m.stage, m.risk_tier as "riskTier",
            m.owner_id::text as "ownerId", u.display_name as "ownerName", en.actor_label as "endorsedBy", en.at::text as "endorsedAt",
            bo.display_name as "businessOwnerName", m.metrics, m.drift, m.decision_logging as "decisionLogging",
            m.validation_report as "validationReport", m.registered_at::text as "registeredAt",
            m.promoted_at::text as "promotedAt"
       from insure.models m
       left join insure.users u on u.id = m.owner_id
       left join insure.users bo on bo.id = m.business_owner_id
       left join lateral (
         select e.actor_label, e.at from insure.audit_events e
          where e.action = 'model.promotion_endorsed' and e.record_ref = m.model_key || '@' || m.version and e.actor <> coalesce(m.owner_id::text, '')
          order by e.at desc limit 1
       ) en on true
      order by m.model_key, array_position(array['champion','challenger','shadow','retired'], m.stage), m.version`);
}

// ------------------------------------------------------------------ A6: partner network

export type AdminPartnerRow = {
  id: string;
  partnerNo: string;
  name: string;
  type: string;
  city: string;
  region: string;
  empanelmentStatus: string;
  cashlessStatus: string;
  riskScore: number;
  rateCardVersion: number | null;
  rateCardState: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  /** Services offered and any map location change waiting for approval (see domain/network.ts). */
  details: Record<string, unknown>;
};

export function adminPartners(db: Db): Promise<AdminPartnerRow[]> {
  return db.query<AdminPartnerRow>(
    `select p.id, p.partner_no as "partnerNo", p.name, p.type, p.city, p.region,
            p.empanelment_status as "empanelmentStatus", p.cashless_status as "cashlessStatus", p.risk_score as "riskScore",
            rc.version as "rateCardVersion", rc.state as "rateCardState",
            p.address, p.lat::float8 as lat, p.lng::float8 as lng, p.details
       from insure.partners p
       left join lateral (
         select version, state from insure.partner_rate_cards rc
          where rc.partner_id = p.id order by version desc limit 1
       ) rc on true
      order by array_position(array['hospital','garage','surveyor','investigator','tpa','agency'], p.type), p.name`);
}

// ------------------------------------------------------------------ A7: audit explorer

import type { AdminAuditRow } from './audit-chain.ts';
export type { AdminAuditRow } from './audit-chain.ts';

export function adminAuditEvents(db: Db, limit = 100): Promise<AdminAuditRow[]> {
  return db.query<AdminAuditRow>(
    // Newest first: positioned events (seq) in chain order, then the older events by id. Order by the numeric
    // columns, table-qualified: a bare `order by id` binds to the `id::text` alias and sorts lexicographically.
    // The recompute uses the chain trigger's formula with the time as UTC text, so the session time zone is irrelevant.
    `select a.id::text as id, a.at::text as at, a.actor, a.actor_label as "actorLabel", a.action,
            a.record_type as "recordType", a.record_ref as "recordRef", a.reason,
            a.prev_hash as "prevHash", a.hash, a.seq::text as seq,
            a.hash = encode(sha256(convert_to(coalesce(a.prev_hash, 'genesis') || '|' || ((a.at at time zone 'UTC')::text || '+00') || '|' || a.actor || '|'
              || a.action || '|' || a.record_type || '|' || coalesce(a.record_ref, '') || '|' || coalesce(a.reason, '') || '|' || a.detail::text, 'UTF8')), 'hex') as "hashValid",
            (a.prev_hash is null and not exists (select 1 from insure.audit_events e where e.id < a.id))
              or exists (select 1 from insure.audit_events p where p.hash = a.prev_hash and p.id <> a.id) as linked
       from insure.audit_events a
      order by a.seq desc nulls last, a.id desc
      limit $1`, [limit]);
}


// ------------------------------------------------------------------ A8: ops health

export type AdminHealth = {
  settings: Array<{ key: string; value: unknown; updatedAt: string | null }>;
  killSwitches: KillSwitchView[];
  catastrophes: Array<{ id: string; code: string; name: string; regions: string[]; active: boolean; declaredAt: string; endsAt: string | null }>;
  queues: Array<{ queueRole: string; open: number; inProgress: number }>;
};

export async function adminHealth(db: Db): Promise<AdminHealth> {
  const [settings, killSwitches, catastrophes, queues] = await Promise.all([
    db.query<{ key: string; value: unknown; updatedAt: string | null }>(
      `select key, value, updated_at::text as "updatedAt" from insure.settings
        order by array_position(array['demo_mode','clock_offset_seconds','failure_toggles','catastrophe_mode','seeded_at','last_tick'], key) nulls last, key`),
    db.query<{ decisionPoint: string; scope: string; active: boolean; reason: string | null; changedAt: string | null }>(
      `select decision_point as "decisionPoint", scope, active, reason, changed_at::text as "changedAt"
         from insure.kill_switches order by decision_point, scope`),
    db.query<{ id: string; code: string; name: string; regions: string[]; active: boolean; declaredAt: string; endsAt: string | null }>(
      `select id, code, name, regions, active, declared_at::text as "declaredAt", ends_at::text as "endsAt"
         from insure.catastrophe_events order by active desc, declared_at desc`),
    db.query<{ queueRole: string; open: number; inProgress: number }>(
      `select queue_role as "queueRole",
              count(*) filter (where status = 'open')::int as open,
              count(*) filter (where status = 'in_progress')::int as "inProgress"
         from insure.tasks where queue_role is not null and status in ('open','in_progress')
        group by queue_role order by queue_role`),
  ]);
  return {
    settings, killSwitches: withKnownPoints(killSwitches), catastrophes, queues,
  };
}

// ------------------------------------------------------------------ A4: one template, for the edit form

export type AdminTemplateEdit = {
  key: string;
  /** What the form starts from: the person's own draft if they have one, otherwise the live version. */
  base: { id: string; version: number; state: string; reason: string; body: { en: { subject: string; body: string }; hi: { subject: string; body: string } } & Record<string, unknown> };
  myDraftId: string | null;
  /** A version someone else (or this person, past the draft stage) is already moving through the lifecycle. */
  inFlightVersion: number | null;
};

export async function adminTemplateForEdit(db: Db, key: string, me: string): Promise<AdminTemplateEdit | null> {
  const rows = await db.query<{ id: string; version: number; state: string; reason: string; author: string; body: AdminTemplateEdit['base']['body'] }>(
    `select id, version, state, reason, author, body from insure.config_items
      where kind = 'template' and key = $1 and state in ('live','draft','tested','approved','scheduled')
      order by version desc`, [key]);
  const myDraft = rows.find((r) => r.state === 'draft' && r.author === me) ?? null;
  const live = rows.find((r) => r.state === 'live') ?? null;
  const base = myDraft ?? live;
  if (!base) return null;
  const other = rows.find((r) => r !== myDraft && r.state !== 'live') ?? null;
  return {
    key,
    base: { id: base.id, version: base.version, state: base.state, reason: base.reason, body: base.body },
    myDraftId: myDraft?.id ?? null,
    inFlightVersion: other?.version ?? null,
  };
}
