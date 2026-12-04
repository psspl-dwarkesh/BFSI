// Data assistant for the control console: a deterministic question matcher. No model and no network calls:
// keyword and pattern rules turn a typed question into one of a fixed set of read-only intents, with simple
// entity extraction (a role, a user kind, a config key, a person, a day window). Pure TypeScript with no
// server imports so node:test can exercise it directly (tests/admin-assistant.test.ts).
import { ROLE_LABELS, type Role } from '../core/types.ts';

// ------------------------------------------------------------------ areas and who may open them

export type AssistantArea = 'users' | 'rules' | 'thresholds' | 'templates' | 'models' | 'network' | 'audit' | 'health';

export const AREA_ORDER: readonly AssistantArea[] = ['users', 'rules', 'thresholds', 'templates', 'models', 'network', 'audit', 'health'];

/** Mirrors the requirePageRole() gate of each admin page. compliance_auditor reads every area. */
export const AREA_ROLES: Record<AssistantArea, readonly Role[]> = {
  users: ['user_admin', 'security_admin'],
  rules: ['rules_configurator'],
  thresholds: ['threshold_owner'],
  templates: ['template_admin'],
  models: ['model_owner'],
  network: ['network_admin'],
  audit: ['compliance_auditor', 'security_admin'],
  health: ['integration_admin', 'security_admin'],
};

export const AREA_LABELS: Record<AssistantArea, string> = {
  users: 'Users and access',
  rules: 'Rule sets',
  thresholds: 'Thresholds',
  templates: 'Templates',
  models: 'Models',
  network: 'Partner network',
  audit: 'Audit',
  health: 'System health',
};

export const AREA_HREF: Record<AssistantArea, string> = {
  users: '/admin/users',
  rules: '/admin/rules',
  thresholds: '/admin/thresholds',
  templates: '/admin/templates',
  models: '/admin/models',
  network: '/admin/network',
  audit: '/admin/audit',
  health: '/admin/health',
};

/** Areas a person with these roles may ask about, in display order. */
export function areasFor(roles: readonly string[]): AssistantArea[] {
  const all = roles.includes('compliance_auditor');
  return AREA_ORDER.filter((area) => all || AREA_ROLES[area].some((r) => roles.includes(r)));
}

// ------------------------------------------------------------------ intents

export type ConfigKind = 'rule_set' | 'threshold' | 'template';
export type UserKind = 'customer' | 'partner' | 'staff' | 'admin';
export type ModelStage = 'champion' | 'challenger' | 'shadow' | 'retired';
export type PartnerType = 'hospital' | 'garage' | 'surveyor' | 'investigator' | 'tpa' | 'agency';

export type Intent =
  | { name: 'help' }
  | { name: 'unknown' }
  | { name: 'users_by_kind'; kind: UserKind | null }
  | { name: 'users_by_role' }
  | { name: 'users_with_role'; role: Role }
  | { name: 'users_inactive' }
  | { name: 'users_multi_role' }
  | { name: 'user_lookup'; query: string }
  | { name: 'config_live'; kind: ConfigKind }
  | { name: 'config_pending'; kind: ConfigKind }
  | { name: 'config_history'; kind: ConfigKind; key: string | null }
  | { name: 'models_by_stage'; stage: ModelStage | null }
  | { name: 'models_drift' }
  | { name: 'partners_by_type'; type: PartnerType | null }
  | { name: 'partners_inactive' }
  | { name: 'audit_recent'; days: number | null }
  | { name: 'audit_by_person'; person: string; days: number | null }
  | { name: 'failed_signins'; days: number }
  | { name: 'health_summary' }
  | { name: 'kill_switches' }
  | { name: 'catastrophe' }
  | { name: 'queues' };

export type IntentName = Intent['name'];

export const CONFIG_AREA: Record<ConfigKind, AssistantArea> = { rule_set: 'rules', threshold: 'thresholds', template: 'templates' };
export const CONFIG_WORD: Record<ConfigKind, { one: string; many: string }> = {
  rule_set: { one: 'rule set', many: 'rule sets' },
  threshold: { one: 'threshold', many: 'thresholds' },
  template: { one: 'template', many: 'templates' },
};

/** The area whose records answer this intent; null for help and unknown (no data read). */
export function intentArea(intent: Intent): AssistantArea | null {
  switch (intent.name) {
    case 'help':
    case 'unknown':
      return null;
    case 'users_by_kind':
    case 'users_by_role':
    case 'users_with_role':
    case 'users_inactive':
    case 'users_multi_role':
    case 'user_lookup':
      return 'users';
    case 'config_live':
    case 'config_pending':
    case 'config_history':
      return CONFIG_AREA[intent.kind];
    case 'models_by_stage':
    case 'models_drift':
      return 'models';
    case 'partners_by_type':
    case 'partners_inactive':
      return 'network';
    case 'audit_recent':
    case 'audit_by_person':
    case 'failed_signins':
      return 'audit';
    case 'health_summary':
    case 'kill_switches':
    case 'catastrophe':
    case 'queues':
      return 'health';
  }
}

// ------------------------------------------------------------------ the typed answer the client renders

export type AnswerCell = string | number;

export type AssistantAnswer = {
  text: string;
  table?: { columns: string[]; rows: AnswerCell[][] };
  figures?: Array<{ label: string; value: string | number }>;
  link?: { href: string; label: string };
  suggestions: string[];
  /** denied: outside the asker's areas. fallback: the question was not understood. */
  kind?: 'answer' | 'denied' | 'fallback' | 'help';
};

/** Rows returned to the chat are capped here; answers say when more exist. */
export const MAX_ROWS = 20;

// ------------------------------------------------------------------ entity extraction (pure)

const ROLE_ALIASES: Array<[string, Role]> = (() => {
  const out: Array<[string, Role]> = [];
  for (const [role, label] of Object.entries(ROLE_LABELS) as Array<[Role, string]>) {
    out.push([role.replace(/_/g, ' '), role]);
    out.push([label.toLowerCase().replace(/&/g, 'and'), role]);
    for (const part of label.toLowerCase().split(/\s*\/\s*/)) if (part !== label.toLowerCase()) out.push([part.trim(), role]);
  }
  const extra: Array<[string, Role]> = [
    ['auditor', 'compliance_auditor'], ['compliance', 'compliance_auditor'], ['security admin', 'security_admin'],
    ['user admin', 'user_admin'], ['template admin', 'template_admin'], ['network admin', 'network_admin'],
    ['siu', 'fraud_investigator'], ['rules admin', 'rules_configurator'], ['posp', 'agent'],
  ];
  out.push(...extra);
  // Longest first so "senior processor" wins over "processor"-like fragments.
  return out.filter(([alias]) => alias.length >= 3).sort((a, b) => b[0].length - a[0].length);
})();

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** A role named in the question ("rules configurator", "security administrators", "SIU"), or null. */
export function extractRole(q: string): Role | null {
  const text = normalise(q).replace(/&/g, 'and');
  for (const [alias, role] of ROLE_ALIASES) {
    if (new RegExp(`\\b${escapeRegExp(alias)}s?\\b`).test(text)) return role;
  }
  return null;
}

/** A day window: "today" 1, "this week" 7, "last 30 days" 30, "past 2 weeks" 14. Clamped to 1..90. */
export function extractDays(q: string): number | null {
  const text = normalise(q);
  const m = text.match(/\b(\d{1,3})\s*(days?|weeks?|months?)\b/);
  if (m) {
    const n = Number(m[1]) * (m[2].startsWith('week') ? 7 : m[2].startsWith('month') ? 30 : 1);
    return Math.min(90, Math.max(1, n));
  }
  if (/\btoday\b/.test(text)) return 1;
  if (/\byesterday\b/.test(text)) return 2;
  if (/\b(this|past|last) week\b/.test(text)) return 7;
  if (/\b(this|past|last) month\b/.test(text)) return 30;
  return null;
}

const KEY_STOP = new Set([
  'the', 'a', 'an', 'all', 'each', 'every', 'this', 'that', 'my', 'our', 'any', 'set', 'sets', 'rule', 'rules', 'threshold',
  'thresholds', 'template', 'templates', 'history', 'versions', 'version', 'changes', 'last', 'recent', 'live',
]);

/** A config key ("renewal_addons", "claims", "claim.registered") named after "history of" and similar. */
export function extractConfigKey(q: string): string | null {
  const text = normalise(q);
  const kindWords = '(?:rule[- ]?sets?|rules?|thresholds?|templates?)';
  const key = '["\'`]?([a-z0-9][a-z0-9_.:-]{1,63})';
  const patterns = [
    new RegExp(`\\b(?:history|versions?|timeline|changes?|changelog)\\s+(?:of|for|to|on)\\s+(?:the\\s+)?(?:${kindWords}\\s+)?${key}`),
    new RegExp(`\\b${kindWords}\\s+${key}["'\`]?\\s+(?:history|versions?|timeline|changelog)\\b`),
    // "renewal_addons rule set history": only a dotted or underscored key here, so plain words are never taken.
    new RegExp(`\\b([a-z0-9]+[_.:-][a-z0-9_.:-]+)["'\`]?\\s+${kindWords}\\s+(?:history|versions?|timeline|changelog)\\b`),
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (!m) continue;
    const candidate = m[1].replace(/[.:_-]+$/, '');
    if (candidate.length >= 2 && !KEY_STOP.has(candidate)) return candidate;
  }
  return null;
}

const PERSON_OK = /^[\p{L}\p{N} .@_'+-]{2,80}$/u;
const PERSON_STOP = new Set(['me', 'role', 'roles', 'kind', 'type', 'day', 'date', 'area', 'person', 'user', 'users', 'people', 'everyone', 'all', 'system', 'today', 'week', 'month']);

function cleanPerson(raw: string): string | null {
  let s = raw
    .replace(/\b(?:in|over|during|for)\s+the\s+(?:last|past)\s+\d{1,3}\s*(?:days?|weeks?|months?)\b.*$/, '')
    .replace(/\b(?:in|over|during)?\s*(?:the\s+)?(?:last|past)\s+\d{1,3}\s*(?:days?|weeks?|months?)\b.*$/, '')
    .replace(/\b(?:today|yesterday|this week|this month|last week|last month|recently)\b.*$/, '')
    .replace(/["'`]/g, (c) => (c === "'" ? c : ''))
    .replace(/[?!.,;:]+$/g, '')
    .replace(/^(?:the\s+)?(?:user|person|admin|staff member|account)\s+(?:named\s+|called\s+)?/, '')
    .replace(/^(?:named|called)\s+/, '')
    .trim();
  s = s.replace(/'s$/, '').trim();
  if (!s || PERSON_STOP.has(s) || !PERSON_OK.test(s)) return null;
  return s;
}

/** The person in "events by priya", "what did rahul do", "audit for ops@abhaya.in". */
export function extractPerson(q: string): string | null {
  const text = normalise(q);
  const patterns = [
    /\bwhat (?:did|has) (.+?) (?:do|done|change|changed|touch|touched)\b/,
    /\b(?:events?|actions?|activity|changes?|entries|audit(?: trail| log| events?)?|trail|log)\s+(?:by|from|for|of)\s+(.+)$/,
    /\b(?:done|made|performed|recorded)\s+by\s+(.+)$/,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) {
      const person = cleanPerson(m[1]);
      if (person) return person;
    }
  }
  return null;
}

/** The name or email in "find user priya", "who is rahul sharma", "look up ops@abhaya.in". */
export function extractLookup(q: string): string | null {
  const text = normalise(q);
  const email = text.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/);
  if (email) return email[0];
  const patterns = [
    /\b(?:find|look ?up|search(?: for)?)\s+(?:the\s+)?(?:user|person|account|staff member)?\s*(?:named|called)?\s*(.+)$/,
    /\bwho is\s+(.+)$/,
    /\b(?:user|account|person)\s+(?:named|called)\s+(.+)$/,
    /\b(?:details|roles|access)\s+(?:of|for)\s+(?:user\s+)?(.+)$/,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) {
      const value = cleanPerson(m[1]);
      if (value && !/\b(users?|people|accounts?|inactive|roles?|partners?|models?|rules?|templates?|thresholds?)\b/.test(value)) return value;
    }
  }
  return null;
}

export function extractUserKind(q: string): UserKind | null {
  const text = normalise(q);
  if (/\bcustomers?\b|\bpolicyholders?\b/.test(text)) return 'customer';
  if (/\bpartners?\b/.test(text)) return 'partner';
  if (/\bstaff\b|\bemployees?\b|\bops\b|\boperations\b/.test(text)) return 'staff';
  if (/\badmins?\b|\badministrators?\b|\bcontrol console\b/.test(text)) return 'admin';
  return null;
}

export function extractModelStage(q: string): ModelStage | null {
  const m = normalise(q).match(/\b(champion|challenger|shadow|retired)s?\b/);
  return m ? (m[1] as ModelStage) : null;
}

export function extractPartnerType(q: string): PartnerType | null {
  const text = normalise(q);
  if (/\bhospitals?\b/.test(text)) return 'hospital';
  if (/\bgarages?\b|\bworkshops?\b/.test(text)) return 'garage';
  if (/\bsurveyors?\b/.test(text)) return 'surveyor';
  if (/\binvestigators?\b/.test(text)) return 'investigator';
  if (/\btpas?\b/.test(text)) return 'tpa';
  if (/\bagenc(?:y|ies)\b/.test(text)) return 'agency';
  return null;
}

export function normalise(q: string): string {
  return q
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

// ------------------------------------------------------------------ the matcher

const RE = {
  help: /^(?:help|hi|hello|hey|start|menu|\?+)\b|\bwhat (?:can|do) (?:you|i)\b|\bwhat can i ask\b|\bhow (?:do i|does this) (?:use|work)\b|\bcapabilit|\bcommands?\b|\bexamples?\b/,
  failWord: /\b(?:fail(?:ed|ures?|ing|s)?|unsuccessful|wrong|bad|invalid|rejected|incorrect)\b/,
  signInWord: /\b(?:sign[- ]?ins?|log[- ]?ins?|logons?|passwords?|otps?|codes?|auth\w*|attempts?)\b/,
  roleContext: /\b(?:roles?|who has|who holds|who are|holders?|assigned|users? with|people with|users? who|accounts? with|list (?:the |all )?)\b/,
  userWord: /\b(?:users?|people|persons?|accounts?|staff|admins?|administrators?|customers?|policyholders?|employees|members?|logins?|roles?|who)\b/,
  historyWord: /\b(?:history|timeline|changelog|change log|past versions|all versions|versions? of)\b/,
  pendingWord: /\b(?:pending|in[- ]flight|drafts?|tested|approved|awaiting|waiting|scheduled|unapproved|not live|proposed|changes?|open)\b/,
  ruleWord: /\brule[- ]?sets?\b|\brules?\b/,
  thresholdWord: /\bthresholds?\b|\blimits?\b/,
  templateWord: /\btemplates?\b/,
  driftWord: /\bdrift\w*\b|\bpsi\b|\bstability\b/,
  modelWord: /\bmodels?\b|\bchampions?\b|\bchallengers?\b/,
  killWord: /\bkill[- ]?switch(?:es)?\b|\bpaused decisions?\b|\bdecision points?\b/,
  catWord: /\bcatastroph\w*\b|\bcat mode\b|\bdisasters?\b|\bfloods?\b|\bcyclones?\b/,
  queueWord: /\bqueues?\b|\bbacklogs?\b|\bworkloads?\b|\bopen tasks?\b/,
  healthWord: /\bhealth\b|\bsystem status\b|\bstatus of the system\b|\bintegrations?\b|\boutbox\b|\bdomain events?\b|\buptime\b/,
  partnerWord: /\bpartners?\b|\bnetwork\b|\bempanel\w*\b|\bhospitals?\b|\bgarages?\b|\bworkshops?\b|\bsurveyors?\b|\binvestigators?\b|\btpas?\b|\bagenc(?:y|ies)\b/,
  partnerUserWord: /\b(?:users?|accounts?|people|logins?)\b/,
  partnerInactive: /\b(?:inactive|suspended|delisted|pipeline|not active|blocked|paused|off ?boarded)\b/,
  auditWord: /\b(?:audit\w*|events?|activity|actions?|happened|logs?|trail|did|done)\b/,
  inactiveWord: /\b(?:inactive|deactivated|disabled|dormant|not active|switched off|locked)\b/,
  multiRole: /\b(?:more than one|multiple|several|two or more|2 or more|2\+|many|over one)\s+roles?\b|\broles? each\b/,
  byRole: /\bby role\b|\bper role\b|\brole (?:mix|breakdown|counts?|split)\b|\b(?:which|what|all) roles\b|\broles\b/,
} as const;

const PARTNER_TYPE_ROLES: ReadonlySet<Role> = new Set<Role>(['garage', 'surveyor', 'tpa', 'investigator']);

function configKindOf(text: string): ConfigKind | null {
  if (RE.templateWord.test(text)) return 'template';
  if (RE.thresholdWord.test(text)) return 'threshold';
  if (RE.ruleWord.test(text)) return 'rule_set';
  return null;
}

/** Turn a typed question into one fixed, read-only intent. Deterministic: same text, same intent. */
export function matchIntent(question: string): Intent {
  const text = normalise(question);
  if (!text) return { name: 'unknown' };

  if (RE.help.test(text)) return { name: 'help' };

  // Failed sign-ins before generic audit: "failed logins in the last 3 days".
  if (RE.failWord.test(text) && RE.signInWord.test(text)) return { name: 'failed_signins', days: extractDays(text) ?? 7 };

  // A named role with a people context: "who has the rules configurator role", "list security administrators".
  // Roles that share a name with a partner type ("garage", "surveyor") need an explicit people word.
  const role = extractRole(text);
  const roleIsPartnerType = role !== null && PARTNER_TYPE_ROLES.has(role) && !/\broles?\b/.test(text) && !RE.partnerUserWord.test(text);
  if (role && !roleIsPartnerType && (RE.roleContext.test(text) || RE.partnerUserWord.test(text))) return { name: 'users_with_role', role };

  // Configuration: rule sets, thresholds, templates.
  const kind = configKindOf(text);
  const key = extractConfigKey(text);
  if (kind || (key && RE.historyWord.test(text))) {
    const k = kind ?? 'rule_set';
    if (RE.historyWord.test(text) || key) return { name: 'config_history', kind: k, key };
    if (RE.pendingWord.test(text)) return { name: 'config_pending', kind: k };
    return { name: 'config_live', kind: k };
  }

  // Models.
  if (RE.driftWord.test(text)) return { name: 'models_drift' };
  if (RE.modelWord.test(text) || (extractModelStage(text) && !RE.partnerWord.test(text))) return { name: 'models_by_stage', stage: extractModelStage(text) };

  // System health.
  if (RE.killWord.test(text)) return { name: 'kill_switches' };
  if (RE.catWord.test(text)) return { name: 'catastrophe' };
  if (RE.queueWord.test(text)) return { name: 'queues' };
  if (RE.healthWord.test(text)) return { name: 'health_summary' };

  // Partner network (unless the question is about partner user accounts).
  if (RE.partnerWord.test(text) && !RE.partnerUserWord.test(text)) {
    if (RE.partnerInactive.test(text)) return { name: 'partners_inactive' };
    return { name: 'partners_by_type', type: extractPartnerType(text) };
  }

  // Audit.
  if (RE.auditWord.test(text)) {
    const person = extractPerson(text);
    if (person) return { name: 'audit_by_person', person, days: extractDays(text) };
    if (!RE.userWord.test(text) || /\baudit/.test(text)) return { name: 'audit_recent', days: extractDays(text) };
  }

  // Users and access.
  const lookup = extractLookup(text);
  if (RE.userWord.test(text) || RE.inactiveWord.test(text) || lookup) {
    if (RE.inactiveWord.test(text)) return { name: 'users_inactive' };
    if (RE.multiRole.test(text)) return { name: 'users_multi_role' };
    if (role) return { name: 'users_with_role', role };
    if (lookup) return { name: 'user_lookup', query: lookup };
    if (RE.byRole.test(text)) return { name: 'users_by_role' };
    return { name: 'users_by_kind', kind: extractUserKind(text) };
  }

  return { name: 'unknown' };
}

// ------------------------------------------------------------------ starter questions and follow-up chips

/** Starter questions per area. Each one is phrased so matchIntent() maps it to that area. */
export const STARTERS: Record<AssistantArea, readonly string[]> = {
  users: ['How many users are there?', 'Users by role', 'Which users are inactive?', 'Who has more than one role?'],
  rules: ['Which rule sets are live?', 'Rule set versions in flight', 'Rule set history'],
  thresholds: ['Which thresholds are live?', 'Pending threshold changes', 'Threshold history'],
  templates: ['Which templates are live?', 'Pending template changes', 'Template history'],
  models: ['Models by stage', 'Which model has the highest drift?', 'Champion models'],
  network: ['Partners by type', 'Inactive or suspended partners', 'Hospitals in the network'],
  audit: ['Recent audit events', 'Failed sign-ins in the last 7 days', 'Audit events today'],
  health: ['System health summary', 'Are any kill switches paused?', 'Is catastrophe mode on?', 'Queue depths'],
};

export function startersFor(areas: readonly AssistantArea[]): Array<{ area: AssistantArea; label: string; questions: string[] }> {
  return areas.map((area) => ({ area, label: AREA_LABELS[area], questions: [...STARTERS[area]] }));
}

/** One starter per visible area: the help answer and the opening chips. */
export function helpSuggestions(areas: readonly AssistantArea[]): string[] {
  return areas.map((area) => STARTERS[area][0]);
}

/** Up to `n` starters taken round-robin across the visible areas, so a one-area role still gets several chips. */
export function openers(areas: readonly AssistantArea[], n = 4): string[] {
  const out: string[] = [];
  const depth = Math.max(0, ...areas.map((a) => STARTERS[a].length));
  for (let i = 0; i < depth && out.length < n; i++) {
    for (const a of areas) {
      const q = STARTERS[a][i];
      if (q && out.length < n) out.push(q);
    }
  }
  return out;
}

function intentKey(intent: Intent): string {
  return JSON.stringify(intent);
}

/**
 * 2 to 4 follow-up chips: answer-specific extras first, then other questions from the same area, then one
 * opener from another area the asker can see. Never a chip for an area outside `areas`.
 */
export function followUps(intent: Intent, areas: readonly AssistantArea[], extra: readonly string[] = []): string[] {
  const area = intentArea(intent);
  const current = intentKey(intent);
  const out: string[] = [];
  const add = (q: string) => {
    if (out.length >= 4 || out.includes(q)) return;
    const qa = intentArea(matchIntent(q));
    if (qa && !areas.includes(qa)) return;
    out.push(q);
  };
  for (const q of extra) add(q);
  if (area && areas.includes(area)) {
    for (const q of STARTERS[area]) if (intentKey(matchIntent(q)) !== current) add(q);
  }
  // One opener from another area, more only while there are fewer than two chips.
  let fromOthers = 0;
  for (const a of areas) {
    if (a === area) continue;
    if (out.length >= 4 || (fromOthers >= 1 && out.length >= 2)) break;
    const before = out.length;
    add(STARTERS[a][0]);
    if (out.length > before) fromOthers++;
  }
  return out;
}

/** Polite refusal for a question outside the asker's areas, with chips only for areas they can open. */
export function deniedAnswer(area: AssistantArea, areas: readonly AssistantArea[]): AssistantAnswer {
  const roles = [...new Set([...AREA_ROLES[area], 'compliance_auditor' as const])].map((r) => ROLE_LABELS[r]).join(', ');
  return {
    kind: 'denied',
    text: areas.length
      ? `Your role cannot see the ${AREA_LABELS[area].toLowerCase()} area, so I have not looked it up. It is open to: ${roles}. Here is what you can ask about instead.`
      : `Your role cannot see the ${AREA_LABELS[area].toLowerCase()} area. It is open to: ${roles}. Your roles do not open any data area of the control console yet.`,
    suggestions: openers(areas),
  };
}

export function helpAnswer(areas: readonly AssistantArea[]): AssistantAnswer {
  if (!areas.length) {
    return { kind: 'help', text: 'Your roles do not open any data area of the control console yet, so there is nothing I can look up for you. Ask a user administrator to review your access.', suggestions: [] };
  }
  return {
    kind: 'help',
    text: `I answer questions from live records in the areas your role can open: ${areas.map((a) => AREA_LABELS[a].toLowerCase()).join(', ')}. Nothing is changed. Tap a question below or type your own.`,
    table: { columns: ['Area', 'Try asking'], rows: areas.map((a) => [AREA_LABELS[a], STARTERS[a].slice(0, 2).join(' / ')]) },
    suggestions: openers(areas, Math.max(4, areas.length)),
  };
}

export function fallbackAnswer(areas: readonly AssistantArea[]): AssistantAnswer {
  return {
    kind: 'fallback',
    text: areas.length
      ? 'I did not catch that one. I answer set questions about the records your role can open. Try one of these, or type "help" to see everything I can look up.'
      : 'I did not catch that one, and your roles do not open any data area of the control console yet.',
    suggestions: openers(areas),
  };
}

/** Escape a user-typed fragment for a SQL LIKE / ILIKE pattern used with `escape '\'`. */
export function likePattern(fragment: string): string {
  return `%${fragment.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}
