// Read models for the control console data assistant (/admin/assistant). Every query is a read with bound
// parameters and a row cap; nothing here writes. The intent comes from the pure matcher in
// admin-assistant-intents.ts; this file checks the asker's areas again (service boundary) before reading.
import 'server-only';
import { formatDateTime } from '@/i18n/shared';
import type { Db } from '../db.ts';
import { ROLE_LABELS, type Role } from '../core/types.ts';
import { adminAuditEvents, adminHealth, adminModels, adminPartners, adminRules, adminTemplates, adminThresholds, type AdminRuleGroup } from './admin.ts';
import {
  AREA_HREF, AREA_LABELS, CONFIG_WORD, MAX_ROWS, deniedAnswer, fallbackAnswer, followUps, helpAnswer, intentArea, likePattern,
  type AnswerCell, type AssistantAnswer, type AssistantArea, type ConfigKind, type Intent,
} from './admin-assistant-intents.ts';

// ------------------------------------------------------------------ small formatting helpers

function when(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '-' : formatDateTime(d, 'en', 'short');
}

function sentence(s: string): string {
  const t = s.replace(/_/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function roleName(r: string): string {
  return ROLE_LABELS[r as Role] ?? sentence(r);
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

function capNote(total: number, shown: number): string {
  return total > shown ? ` Showing the first ${shown}.` : '';
}

const KIND_LABEL: Record<string, string> = { customer: 'Customers', partner: 'Partner users', staff: 'Staff', admin: 'Admins' };
const PARTNER_LABEL: Record<string, string> = { hospital: 'Hospitals', garage: 'Garages', surveyor: 'Surveyors', investigator: 'Investigators', tpa: 'TPAs', agency: 'Agencies' };

function link(area: AssistantArea): { href: string; label: string } {
  return { href: AREA_HREF[area], label: `Open ${AREA_LABELS[area].toLowerCase()}` };
}

// ------------------------------------------------------------------ entry point

/**
 * Answer one matched intent for a person who can open `areas`. Questions outside those areas are refused
 * here, before any query runs, whatever the caller already checked.
 */
export async function answerAdminQuestion(db: Db, nowIso: string, intent: Intent, areas: readonly AssistantArea[]): Promise<AssistantAnswer> {
  if (intent.name === 'help') return helpAnswer(areas);
  if (intent.name === 'unknown') return fallbackAnswer(areas);
  const area = intentArea(intent);
  if (!area || !areas.includes(area)) return deniedAnswer(area ?? 'audit', areas);

  const { extra, ...answer } = await answerFor(db, nowIso, intent);
  return {
    kind: 'answer',
    link: link(area),
    ...answer,
    suggestions: followUps(intent, areas, extra ?? []),
  };
}

type Draft = Omit<AssistantAnswer, 'suggestions'> & { extra?: string[] };

async function answerFor(db: Db, nowIso: string, intent: Intent): Promise<Draft> {
  switch (intent.name) {
    case 'users_by_kind': return usersByKind(db, intent.kind);
    case 'users_by_role': return usersByRole(db);
    case 'users_with_role': return usersWithRole(db, intent.role);
    case 'users_inactive': return usersInactive(db);
    case 'users_multi_role': return usersMultiRole(db);
    case 'user_lookup': return userLookup(db, intent.query);
    case 'config_live': return configLive(db, intent.kind);
    case 'config_pending': return configPending(db, intent.kind);
    case 'config_history': return configHistory(db, intent.kind, intent.key);
    case 'models_by_stage': return modelsByStage(db, intent.stage);
    case 'models_drift': return modelsDrift(db);
    case 'partners_by_type': return partnersByType(db, intent.type);
    case 'partners_inactive': return partnersInactive(db);
    case 'audit_recent': return auditRecent(db, nowIso, intent.days);
    case 'audit_by_person': return auditByPerson(db, nowIso, intent.person, intent.days);
    case 'failed_signins': return failedSignIns(db, nowIso, intent.days);
    case 'health_summary': return healthSummary(db, nowIso);
    case 'kill_switches': return killSwitches(db, nowIso);
    case 'catastrophe': return catastrophe(db, nowIso);
    case 'queues': return queues(db, nowIso);
    default: return { text: 'I could not answer that one.' };
  }
}

// ------------------------------------------------------------------ users and access

type UserListRow = { name: string; email: string; kind: string; title: string | null; active: boolean; mfa: boolean; roles: string[] | null };

const USER_COLUMNS = `u.display_name as name, u.email, u.kind, u.title, u.active, u.mfa_enrolled as mfa,
  (select array_agg(r.role order by r.role) from insure.role_assignments r where r.user_id = u.id and r.status = 'active') as roles`;

function userRows(rows: UserListRow[]): AnswerCell[][] {
  return rows.map((u) => [u.name, u.email, KIND_LABEL[u.kind] ?? sentence(u.kind), (u.roles ?? []).map(roleName).join(', ') || '-', u.active ? 'Active' : 'Inactive']);
}

const USER_HEAD = ['Name', 'Email', 'Kind', 'Roles', 'Status'];

async function usersByKind(db: Db, kind: string | null): Promise<Draft> {
  const counts = await db.query<{ kind: string; total: number; active: number }>(
    `select kind, count(*)::int as total, count(*) filter (where active)::int as active
       from insure.users group by kind
      order by array_position(array['admin','staff','partner','customer'], kind)`);
  const total = counts.reduce((n, c) => n + c.total, 0);
  const active = counts.reduce((n, c) => n + c.active, 0);
  const figures = counts.map((c) => ({ label: KIND_LABEL[c.kind] ?? sentence(c.kind), value: `${c.total} (${c.active} active)` }));
  if (!kind) {
    return {
      text: `There are ${plural(total, 'user account')}, ${active} of them active.`,
      figures,
      table: { columns: ['Kind', 'Accounts', 'Active', 'Inactive'], rows: counts.map((c) => [KIND_LABEL[c.kind] ?? sentence(c.kind), c.total, c.active, c.total - c.active]) },
      extra: ['How many staff users?'],
    };
  }
  const row = counts.find((c) => c.kind === kind);
  const rows = await db.query<UserListRow>(
    `select ${USER_COLUMNS} from insure.users u where u.kind = $1 order by u.active desc, u.display_name limit $2`, [kind, MAX_ROWS]);
  const label = (KIND_LABEL[kind] ?? sentence(kind)).toLowerCase();
  return {
    text: row
      ? `There are ${row.total} ${label} accounts, ${row.active} active.${capNote(row.total, rows.length)}`
      : `There are no ${label} accounts.`,
    figures,
    table: rows.length ? { columns: USER_HEAD, rows: userRows(rows) } : undefined,
  };
}

async function usersByRole(db: Db): Promise<Draft> {
  const [rows, pending] = await Promise.all([
    db.query<{ role: string; people: number }>(
      `select role, count(distinct user_id)::int as people from insure.role_assignments
        where status = 'active' group by role order by count(distinct user_id) desc, role limit $1`, [MAX_ROWS + 20]),
    db.maybe<{ n: number }>(`select count(*)::int as n from insure.role_assignments where status = 'pending_approval'`),
  ]);
  const shown = rows.slice(0, MAX_ROWS);
  const top = rows[0];
  return {
    text: rows.length
      ? `${plural(rows.length, 'role')} ${rows.length === 1 ? 'is' : 'are'} held right now. The most common is ${roleName(top.role)} with ${plural(top.people, 'person', 'people')}.${capNote(rows.length, shown.length)}`
      : 'No roles are assigned right now.',
    figures: [{ label: 'Grants awaiting approval', value: pending?.n ?? 0 }],
    table: shown.length ? { columns: ['Role', 'People'], rows: shown.map((r) => [roleName(r.role), r.people]) } : undefined,
    extra: top ? [`Who has the ${roleName(top.role).toLowerCase()} role?`] : [],
  };
}

async function usersWithRole(db: Db, role: Role): Promise<Draft> {
  const [rows, count] = await Promise.all([
    db.query<UserListRow>(
      `select ${USER_COLUMNS} from insure.users u
        where exists (select 1 from insure.role_assignments r where r.user_id = u.id and r.role = $1 and r.status = 'active')
        order by u.active desc, u.display_name limit $2`, [role, MAX_ROWS]),
    db.maybe<{ active: number; pending: number }>(
      `select count(distinct user_id) filter (where status = 'active')::int as active,
              count(*) filter (where status = 'pending_approval')::int as pending
         from insure.role_assignments where role = $1`, [role]),
  ]);
  const n = count?.active ?? 0;
  return {
    text: n
      ? `${plural(n, 'person', 'people')} ${n === 1 ? 'holds' : 'hold'} the ${roleName(role)} role.${count?.pending ? ` ${count.pending} more ${count.pending === 1 ? 'grant is' : 'grants are'} awaiting approval.` : ''}${capNote(n, rows.length)}`
      : `Nobody holds the ${roleName(role)} role right now.`,
    table: rows.length ? { columns: USER_HEAD, rows: userRows(rows) } : undefined,
  };
}

async function usersInactive(db: Db): Promise<Draft> {
  const [rows, count] = await Promise.all([
    db.query<UserListRow>(`select ${USER_COLUMNS} from insure.users u where not u.active order by u.display_name limit $1`, [MAX_ROWS]),
    db.maybe<{ n: number; total: number }>(`select count(*) filter (where not active)::int as n, count(*)::int as total from insure.users`),
  ]);
  const n = count?.n ?? 0;
  return {
    text: n
      ? `${plural(n, 'account')} of ${count?.total ?? 0} ${n === 1 ? 'is' : 'are'} inactive.${capNote(n, rows.length)}`
      : `Every one of the ${count?.total ?? 0} accounts is active.`,
    table: rows.length ? { columns: USER_HEAD, rows: userRows(rows) } : undefined,
  };
}

async function usersMultiRole(db: Db): Promise<Draft> {
  const rows = await db.query<{ name: string; kind: string; active: boolean; roles: string[]; n: number; total: number }>(
    `select u.display_name as name, u.kind, u.active, x.roles, x.n, count(*) over ()::int as total
       from insure.users u
       join (select user_id, array_agg(role order by role) as roles, count(*)::int as n
               from insure.role_assignments where status = 'active' group by user_id having count(*) > 1) x on x.user_id = u.id
      order by x.n desc, u.display_name limit $1`, [MAX_ROWS]);
  const total = rows[0]?.total ?? 0;
  return {
    text: total
      ? `${plural(total, 'person', 'people')} ${total === 1 ? 'holds' : 'hold'} more than one active role. Check these against segregation of duties.${capNote(total, rows.length)}`
      : 'Nobody holds more than one active role.',
    table: rows.length
      ? { columns: ['Name', 'Kind', 'Roles', 'Count', 'Status'], rows: rows.map((r) => [r.name, KIND_LABEL[r.kind] ?? sentence(r.kind), r.roles.map(roleName).join(', '), r.n, r.active ? 'Active' : 'Inactive']) }
      : undefined,
  };
}

async function userLookup(db: Db, query: string): Promise<Draft> {
  const pattern = likePattern(query.slice(0, 80));
  const rows = await db.query<UserListRow & { total: number }>(
    `select ${USER_COLUMNS}, count(*) over ()::int as total from insure.users u
      where u.email ilike $1 escape '\\' or u.display_name ilike $1 escape '\\'
      order by u.active desc, u.display_name limit $2`, [pattern, MAX_ROWS]);
  const total = rows[0]?.total ?? 0;
  return {
    text: total
      ? `${plural(total, 'account')} ${total === 1 ? 'matches' : 'match'} "${query}".${capNote(total, rows.length)}`
      : `No account name or email matches "${query}".`,
    table: rows.length ? { columns: USER_HEAD, rows: userRows(rows) } : undefined,
    figures: rows.length === 1 ? [{ label: 'Two-step sign-in', value: rows[0].mfa ? 'Enrolled' : 'Not enrolled' }, ...(rows[0].title ? [{ label: 'Title', value: rows[0].title }] : [])] : undefined,
    extra: rows.length === 1 ? [`Events by ${rows[0].name}`] : [],
  };
}

// ------------------------------------------------------------------ configuration: rule sets, thresholds, templates

type VersionRow = { key: string; version: number; state: string; reason: string; authorName: string | null; approverName: string | null; createdAt: string; liveAt: string | null; total: number };

function configVersions(db: Db, kind: ConfigKind, opts: { key?: string; states?: string[] }): Promise<VersionRow[]> {
  return db.query<VersionRow>(
    `select ci.key, ci.version, ci.state, ci.reason, au.display_name as "authorName", ap.display_name as "approverName",
            ci.created_at::text as "createdAt", ci.live_at::text as "liveAt", count(*) over ()::int as total
       from insure.config_items ci
       left join insure.users au on au.id::text = ci.author
       left join insure.users ap on ap.id::text = ci.approver
      where ci.kind = $1
        and ($2::text is null or ci.key = $2)
        and ($3::text[] is null or ci.state = any($3::text[]))
      order by ci.key, ci.version desc
      limit $4`, [kind, opts.key ?? null, opts.states ?? null, MAX_ROWS]);
}

function groupsFor(db: Db, kind: 'rule_set' | 'threshold'): Promise<AdminRuleGroup[]> {
  return kind === 'rule_set' ? adminRules(db) : adminThresholds(db);
}

async function configLive(db: Db, kind: ConfigKind): Promise<Draft> {
  const word = CONFIG_WORD[kind];
  if (kind === 'template') {
    const rows = await adminTemplates(db);
    const byCategory = new Map<string, number>();
    for (const r of rows) byCategory.set(r.category ?? 'other', (byCategory.get(r.category ?? 'other') ?? 0) + 1);
    const shown = rows.slice(0, MAX_ROWS);
    return {
      text: rows.length ? `${plural(rows.length, 'template')} ${rows.length === 1 ? 'is' : 'are'} live.${capNote(rows.length, shown.length)}` : 'No template is live.',
      figures: [...byCategory.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([label, value]) => ({ label: sentence(label), value })),
      table: shown.length ? { columns: ['Template', 'Version', 'Category', 'Channels', 'Live since'], rows: shown.map((t) => [t.key, `v${t.version}`, t.category ? sentence(t.category) : '-', t.channels.join(', ') || '-', when(t.liveAt)]) } : undefined,
    };
  }
  const groups = await groupsFor(db, kind);
  const live = groups.filter((g) => g.live);
  const without = groups.length - live.length;
  const shown = live.slice(0, MAX_ROWS);
  return {
    text: live.length
      ? `${plural(live.length, word.one, word.many)} ${live.length === 1 ? 'is' : 'are'} live${without ? `, and ${without} more ${without === 1 ? 'has' : 'have'} no live version` : ''}.${capNote(live.length, shown.length)}`
      : `No ${word.one} is live yet.`,
    table: shown.length ? { columns: [sentence(word.one), 'Live version', 'Versions', 'Approved by', 'Live since'], rows: shown.map((g) => [g.key, `v${g.live!.version}`, g.versions.length, g.live!.approverName ?? '-', when(g.live!.liveAt)]) } : undefined,
    extra: shown[0] ? [`History of ${word.one} ${shown[0].key}`] : [],
  };
}

const IN_FLIGHT = ['draft', 'tested', 'approved', 'scheduled'];

async function configPending(db: Db, kind: ConfigKind): Promise<Draft> {
  const word = CONFIG_WORD[kind];
  const rows = await configVersions(db, kind, { states: IN_FLIGHT });
  const total = rows[0]?.total ?? 0;
  const byState = new Map<string, number>();
  for (const r of rows) byState.set(r.state, (byState.get(r.state) ?? 0) + 1);
  return {
    text: total
      ? `${plural(total, `${word.one} version`)} ${total === 1 ? 'is' : 'are'} in flight (draft, tested, approved or scheduled) and not live yet.${capNote(total, rows.length)}`
      : `No ${word.one} change is in flight. Every version is live, retired or rejected.`,
    figures: total ? IN_FLIGHT.filter((s) => byState.has(s)).map((s) => ({ label: sentence(s), value: byState.get(s) ?? 0 })) : undefined,
    table: rows.length ? { columns: [sentence(word.one), 'Version', 'State', 'Author', 'Reason', 'Created'], rows: rows.map((r) => [r.key, `v${r.version}`, sentence(r.state), r.authorName ?? '-', r.reason || '-', when(r.createdAt)]) } : undefined,
    extra: rows[0] ? [`History of ${word.one} ${rows[0].key}`] : [],
  };
}

async function configHistory(db: Db, kind: ConfigKind, key: string | null): Promise<Draft> {
  const word = CONFIG_WORD[kind];
  const keys = await db.query<{ key: string; versions: number; live: number | null; latest: number; total: number }>(
    `select key, count(*)::int as versions, max(version) filter (where state = 'live')::int as live, max(version)::int as latest,
            count(*) over ()::int as total
       from insure.config_items where kind = $1 group by key order by key limit $2`, [kind, MAX_ROWS]);
  const keyChips = keys.slice(0, 3).map((k) => `History of ${word.one} ${k.key}`);
  if (!key) {
    const total = keys[0]?.total ?? 0;
    return {
      text: total
        ? `There ${total === 1 ? 'is' : 'are'} ${plural(total, word.one, word.many)} on record. Ask for the history of one by name, for example "History of ${word.one} ${keys[0].key}".${capNote(total, keys.length)}`
        : `There are no ${word.many} on record yet.`,
      table: keys.length ? { columns: [sentence(word.one), 'Versions', 'Live version', 'Latest version'], rows: keys.map((k) => [k.key, k.versions, k.live ? `v${k.live}` : '-', `v${k.latest}`]) } : undefined,
      extra: keyChips,
    };
  }
  const rows = await configVersions(db, kind, { key });
  if (!rows.length) {
    return {
      text: `There is no ${word.one} called "${key}".${keys.length ? ` ${sentence(word.many)} on record include ${keys.slice(0, 5).map((k) => k.key).join(', ')}.` : ''}`,
      extra: keyChips,
    };
  }
  const live = rows.find((r) => r.state === 'live');
  return {
    text: `${sentence(word.one)} ${key} has ${plural(rows[0].total, 'version')}. ${live ? `Version ${live.version} is live since ${when(live.liveAt)}.` : 'None is live.'}${capNote(rows[0].total, rows.length)}`,
    table: { columns: ['Version', 'State', 'Author', 'Approver', 'Reason', 'Created', 'Live at'], rows: rows.map((r) => [`v${r.version}`, sentence(r.state), r.authorName ?? '-', r.approverName ?? '-', r.reason || '-', when(r.createdAt), when(r.liveAt)]) },
    extra: keyChips.filter((c) => !c.endsWith(` ${key}`)).slice(0, 1),
  };
}

// ------------------------------------------------------------------ models

function latestPsi(drift: Array<{ month?: string; psi?: number }> | null): { psi: number; month: string | null } | null {
  const readings = (Array.isArray(drift) ? drift : []).filter((d) => typeof d?.psi === 'number');
  if (!readings.length) return null;
  const last = readings[readings.length - 1];
  return { psi: Number(last.psi), month: last.month ?? null };
}

const STAGES = ['champion', 'challenger', 'shadow', 'retired'];

async function modelsByStage(db: Db, stage: string | null): Promise<Draft> {
  const models = await adminModels(db);
  const figures = STAGES.map((s) => ({ label: sentence(s), value: models.filter((m) => m.stage === s).length })).filter((f) => f.value > 0);
  const list = stage ? models.filter((m) => m.stage === stage) : models;
  const shown = list.slice(0, MAX_ROWS);
  return {
    text: stage
      ? (list.length ? `${plural(list.length, `${stage} model`)} on the register.${capNote(list.length, shown.length)}` : `No model is at the ${stage} stage.`)
      : (models.length ? `${plural(models.length, 'model version')} on the register across ${plural(new Set(models.map((m) => m.modelKey)).size, 'model')}.${capNote(models.length, shown.length)}` : 'The model register is empty.'),
    figures: figures.length ? figures : undefined,
    table: shown.length
      ? { columns: ['Model', 'Version', 'Stage', 'Risk tier', 'Owner', 'Latest PSI'], rows: shown.map((m) => { const d = latestPsi(m.drift); return [m.modelKey, m.version, sentence(m.stage), sentence(m.riskTier), m.ownerName ?? '-', d ? d.psi.toFixed(3) : '-']; }) }
      : undefined,
  };
}

async function modelsDrift(db: Db): Promise<Draft> {
  const models = await adminModels(db);
  const ranked = models
    .map((m) => ({ m, d: latestPsi(m.drift) }))
    .filter((x): x is { m: typeof x.m; d: { psi: number; month: string | null } } => x.d !== null)
    .sort((a, b) => b.d.psi - a.d.psi);
  if (!ranked.length) return { text: `None of the ${plural(models.length, 'model version')} on the register has a drift reading yet.` };
  const top = ranked[0];
  const band = top.d.psi >= 0.25 ? 'significant drift, review the model' : top.d.psi >= 0.1 ? 'moderate drift, keep watching' : 'stable';
  return {
    text: `${top.m.modelKey} ${top.m.version} has the highest drift: a population stability index of ${top.d.psi.toFixed(3)}${top.d.month ? ` in ${top.d.month}` : ''}, which reads as ${band}.`,
    table: { columns: ['Model', 'Version', 'Stage', 'Latest PSI', 'Month'], rows: ranked.slice(0, MAX_ROWS).map(({ m, d }) => [m.modelKey, m.version, sentence(m.stage), d.psi.toFixed(3), d.month ?? '-']) },
    figures: [{ label: 'Models with readings', value: ranked.length }, { label: 'At or above 0.25', value: ranked.filter((x) => x.d.psi >= 0.25).length }],
  };
}

// ------------------------------------------------------------------ partner network

async function partnersByType(db: Db, type: string | null): Promise<Draft> {
  const partners = await adminPartners(db);
  const types = [...new Set(partners.map((p) => p.type))];
  const figures = types.map((t) => ({ label: PARTNER_LABEL[t] ?? sentence(t), value: partners.filter((p) => p.type === t).length }));
  if (!type) {
    return {
      text: partners.length ? `The network has ${plural(partners.length, 'partner')} across ${plural(types.length, 'type')}.` : 'The partner network is empty.',
      figures,
      table: types.length ? {
        columns: ['Type', 'Partners', 'Active', 'Cashless live'],
        rows: types.map((t) => { const of = partners.filter((p) => p.type === t); return [PARTNER_LABEL[t] ?? sentence(t), of.length, of.filter((p) => p.empanelmentStatus === 'active').length, of.filter((p) => p.cashlessStatus === 'live').length]; }),
      } : undefined,
      extra: types[0] ? [`${PARTNER_LABEL[types[0]] ?? sentence(types[0])} in the network`] : [],
    };
  }
  const list = partners.filter((p) => p.type === type);
  const shown = list.slice(0, MAX_ROWS);
  const label = (PARTNER_LABEL[type] ?? sentence(type)).toLowerCase();
  return {
    text: list.length ? `There ${list.length === 1 ? 'is' : 'are'} ${list.length} ${list.length === 1 ? label.replace(/s$/, '').replace(/ie$/, 'y') : label} in the network.${capNote(list.length, shown.length)}` : `There are no ${label} in the network.`,
    figures,
    table: shown.length ? { columns: ['Partner', 'Name', 'City', 'Empanelment', 'Cashless', 'Risk score'], rows: shown.map((p) => [p.partnerNo, p.name, p.city, sentence(p.empanelmentStatus), sentence(p.cashlessStatus), p.riskScore]) } : undefined,
  };
}

async function partnersInactive(db: Db): Promise<Draft> {
  const partners = await adminPartners(db);
  const list = partners.filter((p) => p.empanelmentStatus !== 'active' || p.cashlessStatus === 'suspended');
  const shown = list.slice(0, MAX_ROWS);
  return {
    text: list.length
      ? `${plural(list.length, 'partner')} of ${partners.length} ${list.length === 1 ? 'is' : 'are'} not fully active: empanelment not active, or cashless suspended.${capNote(list.length, shown.length)}`
      : `All ${plural(partners.length, 'partner')} are active, and none has cashless suspended.`,
    figures: [
      { label: 'Empanelment not active', value: partners.filter((p) => p.empanelmentStatus !== 'active').length },
      { label: 'Cashless suspended', value: partners.filter((p) => p.cashlessStatus === 'suspended').length },
    ],
    table: shown.length ? { columns: ['Partner', 'Name', 'Type', 'City', 'Empanelment', 'Cashless'], rows: shown.map((p) => [p.partnerNo, p.name, sentence(p.type), p.city, sentence(p.empanelmentStatus), sentence(p.cashlessStatus)]) } : undefined,
  };
}

// ------------------------------------------------------------------ audit

type AuditListRow = { at: string; actorLabel: string | null; actor: string; action: string; recordType: string; recordRef: string | null; total?: number };

function auditRows(rows: AuditListRow[]): AnswerCell[][] {
  return rows.map((r) => [when(r.at), r.actorLabel ?? r.actor, r.action, r.recordRef ? `${sentence(r.recordType)} ${r.recordRef}` : sentence(r.recordType)]);
}

const AUDIT_HEAD = ['When', 'Who', 'Action', 'Record'];
const AUDIT_SHOWN = 15;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Fill in names for events recorded with a bare user id and no label. */
async function nameActors<T extends AuditListRow>(db: Db, rows: T[]): Promise<T[]> {
  const ids = [...new Set(rows.filter((r) => !r.actorLabel && UUID.test(r.actor)).map((r) => r.actor))];
  if (!ids.length) return rows;
  const names = await db.query<{ id: string; name: string }>('select id::text as id, display_name as name from insure.users where id = any($1::uuid[])', [ids]);
  const byId = new Map(names.map((n) => [n.id, n.name]));
  return rows.map((r) => (!r.actorLabel && byId.has(r.actor) ? { ...r, actorLabel: byId.get(r.actor) ?? null } : r));
}

function lastDays(days: number): string {
  return days === 1 ? 'the last day' : `the last ${days} days`;
}

async function auditRecent(db: Db, nowIso: string, days: number | null): Promise<Draft> {
  if (days === null) {
    const rows = await nameActors(db, await adminAuditEvents(db, AUDIT_SHOWN));
    const top = topActor(rows);
    return {
      text: rows.length ? `Here are the latest ${plural(rows.length, 'recorded action')}, newest first.` : 'Nothing has been recorded in the audit log yet.',
      table: rows.length ? { columns: AUDIT_HEAD, rows: auditRows(rows) } : undefined,
      extra: top ? [`Events by ${top}`] : [],
    };
  }
  const rows = await nameActors(db, await db.query<AuditListRow>(
    `select at::text as at, actor_label as "actorLabel", actor, action, record_type as "recordType", record_ref as "recordRef",
            count(*) over ()::int as total
       from insure.audit_events
      where at >= $1::timestamptz - make_interval(days => $2::int)
      order by audit_events.id desc limit $3`, [nowIso, days, AUDIT_SHOWN]));
  const total = rows[0]?.total ?? 0;
  const top = topActor(rows);
  return {
    text: total ? `${plural(total, 'action')} recorded in ${lastDays(days)}.${capNote(total, rows.length)}` : `Nothing was recorded in ${lastDays(days)}.`,
    table: rows.length ? { columns: AUDIT_HEAD, rows: auditRows(rows) } : undefined,
    extra: top ? [`Events by ${top}`] : [],
  };
}

function topActor(rows: AuditListRow[]): string | null {
  const counts = new Map<string, number>();
  for (const r of rows) if (r.actorLabel && !r.actor.startsWith('system:') && !r.actor.startsWith('rule:') && !r.actor.startsWith('model:')) counts.set(r.actorLabel, (counts.get(r.actorLabel) ?? 0) + 1);
  const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  return best && /^[\p{L}\p{N} .@_'+-]{2,80}$/u.test(best[0]) ? best[0] : null;
}

async function auditByPerson(db: Db, nowIso: string, person: string, days: number | null): Promise<Draft> {
  const pattern = likePattern(person.slice(0, 80));
  const rows = await nameActors(db, await db.query<AuditListRow>(
    `select a.at::text as at, a.actor_label as "actorLabel", a.actor, a.action, a.record_type as "recordType", a.record_ref as "recordRef",
            count(*) over ()::int as total
       from insure.audit_events a
      where (a.actor_label ilike $1 escape '\\'
             or a.actor in (select u.id::text from insure.users u where u.display_name ilike $1 escape '\\' or u.email ilike $1 escape '\\'))
        and ($2::int is null or a.at >= $3::timestamptz - make_interval(days => $2::int))
      order by a.id desc limit $4`, [pattern, days, nowIso, MAX_ROWS]));
  const total = rows[0]?.total ?? 0;
  const span = days ? ` in ${lastDays(days)}` : '';
  const names = [...new Set(rows.map((r) => r.actorLabel).filter((n): n is string => Boolean(n)))];
  return {
    text: total
      ? `${plural(total, 'action')} recorded${span} for people matching "${person}"${names.length > 1 ? ` (${names.slice(0, 3).join(', ')})` : names[0] ? ` (${names[0]})` : ''}.${capNote(total, rows.length)}`
      : `No recorded actions${span} match "${person}".`,
    table: rows.length ? { columns: AUDIT_HEAD, rows: auditRows(rows) } : undefined,
    extra: days ? [] : [`Events by ${person} in the last 7 days`],
  };
}

const FAILED_SIGN_IN = `(action = 'auth.password_failed' or (action = 'otp.failed' and detail->>'purpose' = 'login'))`;

async function failedSignIns(db: Db, nowIso: string, days: number): Promise<Draft> {
  const [summary, rows] = await Promise.all([
    db.maybe<{ total: number; password: number; code: number; prior: number }>(
      `select count(*) filter (where at >= $1::timestamptz - make_interval(days => $2::int))::int as total,
              count(*) filter (where action = 'auth.password_failed' and at >= $1::timestamptz - make_interval(days => $2::int))::int as password,
              count(*) filter (where action = 'otp.failed' and at >= $1::timestamptz - make_interval(days => $2::int))::int as code,
              count(*) filter (where at < $1::timestamptz - make_interval(days => $2::int)
                                 and at >= $1::timestamptz - make_interval(days => $2::int * 2))::int as prior
         from insure.audit_events
        where ${FAILED_SIGN_IN} and at >= $1::timestamptz - make_interval(days => $2::int * 2)`, [nowIso, days]),
    db.query<{ at: string; action: string; via: string | null }>(
      `select at::text as at, action, coalesce(detail->>'via', detail->>'purpose') as via
         from insure.audit_events
        where ${FAILED_SIGN_IN} and at >= $1::timestamptz - make_interval(days => $2::int)
        order by audit_events.id desc limit $3`, [nowIso, days, MAX_ROWS]),
  ]);
  const total = summary?.total ?? 0;
  const prior = summary?.prior ?? 0;
  return {
    text: total
      ? `${plural(total, 'failed sign-in')} in ${lastDays(days)}, against ${prior} in the ${days} days before.${capNote(total, rows.length)}`
      : `No failed sign-ins in ${lastDays(days)}.`,
    figures: [
      { label: 'Wrong ID or password', value: summary?.password ?? 0 },
      { label: 'Wrong one-time code', value: summary?.code ?? 0 },
      { label: `Previous ${days} days`, value: prior },
    ],
    table: rows.length ? { columns: ['When', 'Kind', 'Signed in with'], rows: rows.map((r) => [when(r.at), r.action === 'auth.password_failed' ? 'Wrong ID or password' : 'Wrong one-time code', r.via ? sentence(r.via) : '-']) } : undefined,
    extra: days === 30 ? [] : ['Failed sign-ins in the last 30 days'],
  };
}

// ------------------------------------------------------------------ system health

async function healthSummary(db: Db, nowIso: string): Promise<Draft> {
  const h = await adminHealth(db, nowIso);
  const paused = h.killSwitches.filter((k) => k.active);
  const cats = h.catastrophes.filter((c) => c.active);
  const open = h.queues.reduce((n, q) => n + q.open, 0);
  const working = h.queues.reduce((n, q) => n + q.inProgress, 0);
  const parts = [
    paused.length ? `${plural(paused.length, 'decision point')} paused by kill switch` : 'no kill switch is engaged',
    cats.length ? `${plural(cats.length, 'catastrophe event')} active` : 'catastrophe mode is off',
    `${open} open and ${working} in-progress tasks across ${plural(h.queues.length, 'queue')}`,
  ];
  return {
    text: `Right now ${parts.join(', ')}.`,
    figures: [
      { label: 'Kill switches engaged', value: `${paused.length} of ${h.killSwitches.length}` },
      { label: 'Catastrophe events active', value: cats.length },
      { label: 'Open queue tasks', value: open },
      { label: 'Domain events, last 7 days', value: h.domainEventsRecent },
    ],
  };
}

async function killSwitches(db: Db, nowIso: string): Promise<Draft> {
  const h = await adminHealth(db, nowIso);
  const paused = h.killSwitches.filter((k) => k.active);
  return {
    text: h.killSwitches.length
      ? (paused.length ? `${plural(paused.length, 'decision point')} of ${h.killSwitches.length} ${paused.length === 1 ? 'is' : 'are'} paused: ${paused.map((k) => sentence(k.decisionPoint)).join(', ')}.` : `No kill switch is engaged. All ${plural(h.killSwitches.length, 'decision point')} run normally.`)
      : 'No kill switches are configured.',
    table: h.killSwitches.length ? { columns: ['Decision point', 'Scope', 'State', 'Reason', 'Changed'], rows: h.killSwitches.slice(0, MAX_ROWS).map((k) => [sentence(k.decisionPoint), k.scope, k.active ? 'Paused' : 'Running', k.reason ?? '-', when(k.changedAt)]) } : undefined,
  };
}

async function catastrophe(db: Db, nowIso: string): Promise<Draft> {
  const h = await adminHealth(db, nowIso);
  const active = h.catastrophes.filter((c) => c.active);
  const setting = h.settings.find((s) => s.key === 'catastrophe_mode');
  const settingOn = setting ? setting.value === true || (typeof setting.value === 'object' && setting.value !== null && (setting.value as { active?: unknown }).active === true) : false;
  const shown = h.catastrophes.slice(0, MAX_ROWS);
  return {
    text: active.length
      ? `Catastrophe mode is on for ${plural(active.length, 'event')}: ${active.map((c) => `${c.name} (${c.regions.join(', ') || 'all regions'})`).join('; ')}.`
      : settingOn ? 'Catastrophe mode is switched on in settings, but no catastrophe event is active.' : 'Catastrophe mode is off. No catastrophe event is active.',
    figures: [{ label: 'Active events', value: active.length }, { label: 'Events on record', value: h.catastrophes.length }],
    table: shown.length ? { columns: ['Code', 'Event', 'Regions', 'State', 'Declared', 'Ends'], rows: shown.map((c) => [c.code, c.name, c.regions.join(', ') || '-', c.active ? 'Active' : 'Ended', when(c.declaredAt), when(c.endsAt)]) } : undefined,
  };
}

async function queues(db: Db, nowIso: string): Promise<Draft> {
  const h = await adminHealth(db, nowIso);
  const rows = [...h.queues].sort((a, b) => (b.open + b.inProgress) - (a.open + a.inProgress));
  const busiest = rows[0];
  return {
    text: rows.length
      ? `${plural(rows.length, 'queue')} ${rows.length === 1 ? 'has' : 'have'} work waiting. The deepest is ${roleName(busiest.queueRole)} with ${busiest.open} open and ${busiest.inProgress} in progress.`
      : 'Every queue is empty.',
    table: rows.length ? { columns: ['Queue', 'Open', 'In progress', 'Total'], rows: rows.slice(0, MAX_ROWS).map((q) => [roleName(q.queueRole), q.open, q.inProgress, q.open + q.inProgress]) } : undefined,
  };
}

