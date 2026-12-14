// The automated decision makers the code actually uses, each with the exact reference it stores on records, and the
// pure matching that links them to the model register and to configuration owners. No server imports, so node:test
// can load it (tests/decision-refs.test.ts). The counts come from SQL in decision-makers.ts.
//
// Every reference below is the string the code writes: a system actor id (`systemActor('rule:STP@…')`), a `*_REF`
// constant in src/server/engines, or an engine name stored on a record. A test scans the source tree so this list
// cannot drift from the code without the test failing.

export type RefSource =
  | 'decisions' | 'audit' | 'fraud_alerts' | 'renewals' | 'renewal_nba' | 'assistant' | 'claim_lane' | 'assessments'
  | 'sales_quote' | 'sales_decision' | 'photo_fill';

export const REF_SOURCE_LABELS: Record<RefSource, string> = {
  decisions: 'Decisions',
  audit: 'Audit events',
  fraud_alerts: 'Fraud alerts',
  renewals: 'Renewals scored',
  renewal_nba: 'Renewal actions chosen',
  assistant: 'Assistant replies',
  claim_lane: 'Claims routed',
  assessments: 'Estimates and bills',
  sales_quote: 'New business quotes',
  sales_decision: 'New business decisions',
  photo_fill: 'Photos read',
};

export type DecisionMakerKind = 'rule' | 'model' | 'calc' | 'assistant';

export type ConfigLink = { kind: string; key: string };

export type DecisionMaker = {
  /** The reference exactly as the code stores it. For the language model the value after `model:` varies. */
  ref: string;
  kind: DecisionMakerKind;
  name: string;
  /** One plain sentence: what it decides or prepares. */
  decides: string;
  /** Where records carry the reference, the main place first. Empty when no record field carries it. */
  sources: RefSource[];
  /** Model register keys this maker corresponds to (the registry is keyed `model_key`). */
  registryKeys: string[];
  /** The live configuration item whose business owner answers for it, when it has no register entry. */
  config?: ConfigLink;
  /** A stored value that starts with this prefix also counts (the assistant's language model id varies). */
  matchPrefix?: string;
};

const CLAIMS: ConfigLink = { kind: 'threshold', key: 'claims' };
const RENEWALS: ConfigLink = { kind: 'threshold', key: 'renewals' };
const PLANS: ConfigLink = { kind: 'rule_set', key: 'plan_catalogue' };

export const DECISION_MAKERS: readonly DecisionMaker[] = [
  { ref: 'rule:STP@2026.11', kind: 'rule', name: 'Straight-through approval', decides: 'Approves a small, clean claim without a person.', sources: ['decisions', 'audit'], registryKeys: [], config: CLAIMS },
  { ref: 'rule:PREAUTH@2026.11', kind: 'rule', name: 'Pre-authorisation rules', decides: 'Authorises a standard cashless admission or discharge within the agreed package.', sources: ['decisions', 'audit'], registryKeys: [], config: CLAIMS },
  { ref: 'rule:MOTOR-AUTH@2026.11', kind: 'rule', name: 'Motor repair authorisation', decides: 'Authorises a garage estimate that is within tolerance of the guided estimate.', sources: ['decisions', 'audit'], registryKeys: [], config: CLAIMS },
  { ref: 'rule:MOTOR-CASH@2026.11', kind: 'rule', name: 'Motor cash settlement', decides: 'Approves the cash settlement a customer accepted.', sources: ['decisions'], registryKeys: [], config: CLAIMS },
  { ref: 'rule:VALIDATION@2026.11', kind: 'rule', name: 'Claim validation', decides: 'Checks a new claim and moves it to assessment or asks for documents.', sources: ['audit'], registryKeys: [], config: CLAIMS },
  { ref: 'rule:ASSIGN@2026.12', kind: 'rule', name: 'Claim assignment', decides: 'Gives a new claim to a processor on its line and region: first the people named by the claims manager\'s live assignment rule for that kind of claim, otherwise the least busy on the team. When nobody fits, it leaves the claim for the claims manager. Each assignment stores the rule set version it used.', sources: [], registryKeys: [], config: CLAIMS },
  { ref: 'rule:TRIAGE@2026.11', kind: 'rule', name: 'Claim triage', decides: 'Chooses the lane a claim follows (fast, standard, complex, suspicious).', sources: ['claim_lane'], registryKeys: [], config: CLAIMS },
  { ref: 'rule:QUERY@2026.11', kind: 'rule', name: 'Query rules', decides: 'Raises and chases document queries on a claim.', sources: ['audit'], registryKeys: [], config: CLAIMS },
  { ref: 'rule:BILL-LINES@2026.12', kind: 'rule', name: 'Bill line adjudication', decides: 'Applies the policy terms to each line of a hospital bill.', sources: ['audit', 'assessments'], registryKeys: [], config: CLAIMS },
  { ref: 'calc:health-bill@2026.11', kind: 'calc', name: 'Health bill calculation', decides: 'Works out what is payable on a hospital bill.', sources: ['assessments'], registryKeys: [], config: CLAIMS },
  { ref: 'calc:motor-od@2026.11', kind: 'calc', name: 'Motor own-damage calculation', decides: 'Works out what is payable on a garage estimate.', sources: ['assessments'], registryKeys: [], config: CLAIMS },
  { ref: 'calc:guided-damage@2026.12', kind: 'calc', name: 'Guided damage estimate', decides: 'Prepares the reference estimate a garage estimate is compared with.', sources: ['assessments', 'audit'], registryKeys: [], config: CLAIMS },
  { ref: 'model:fraud-score@2.3', kind: 'model', name: 'Fraud score', decides: 'Scores a claim for fraud risk. A person always reviews a raised alert.', sources: ['fraud_alerts'], registryKeys: ['fraud-model', 'fraud-score'] },
  { ref: 'model:renewal-propensity@3.1', kind: 'model', name: 'Renewal propensity', decides: 'Scores how likely a customer is to renew.', sources: ['renewals'], registryKeys: ['renewal-propensity'] },
  { ref: 'rule:propensity-fallback@1', kind: 'rule', name: 'Propensity fallback', decides: 'Scores renewal propensity from plain rules when the model cannot.', sources: ['renewals'], registryKeys: [], config: RENEWALS },
  { ref: 'rule:renewal-nba@1', kind: 'rule', name: 'Next best action', decides: 'Chooses the next outreach step for a renewal.', sources: ['renewal_nba'], registryKeys: [], config: RENEWALS },
  { ref: 'rule:renewal-quote@1', kind: 'rule', name: 'Renewal quote', decides: 'Prices a renewal quote and flags it for underwriting.', sources: [], registryKeys: [], config: RENEWALS },
  { ref: 'rule:new-business-quote@2026.12', kind: 'rule', name: 'New business quote', decides: 'Prices a quote for a policy a new customer applies for.', sources: ['sales_quote'], registryKeys: [], config: PLANS },
  { ref: 'rule:new-business-acceptance@2026.12', kind: 'rule', name: 'New business acceptance', decides: 'Accepts a clean application or refers it to an underwriter. It never declines.', sources: ['sales_decision'], registryKeys: [], config: PLANS },
  { ref: 'rule:photo-fill-health@2026.12', kind: 'rule', name: 'Health photo fill', decides: 'Reads a hospital bill and discharge summary so the customer can check and fill a new claim.', sources: ['photo_fill'], registryKeys: [], config: CLAIMS },
  { ref: 'model:photo-damage-panels@2026.12', kind: 'model', name: 'Damage panel suggestion', decides: 'Suggests which panels a motor photo shows as damaged, for the customer to confirm. It never sets an amount.', sources: ['photo_fill'], registryKeys: [], config: CLAIMS },
  { ref: 'rule:c2r-playbook@1', kind: 'rule', name: 'Claims-to-renewal playbook', decides: 'Turns claim experience into a retention class and playbook.', sources: [], registryKeys: [], config: RENEWALS },
  { ref: 'rule:RENEWAL@2026.12', kind: 'rule', name: 'Renewal rules', decides: 'Runs renewal journeys, reminders and policy issue.', sources: ['audit'], registryKeys: [], config: RENEWALS },
  { ref: 'rules:assistant@2026.12', kind: 'assistant', name: 'Assistant answers', decides: 'Answers customer questions from the record. It never decides a claim.', sources: ['assistant'], registryKeys: [] },
  { ref: 'model:(language model)', kind: 'assistant', name: 'Assistant language model', decides: 'Rewrites an answer in plain language. It never produces an amount or a decision.', sources: ['assistant'], registryKeys: [], matchPrefix: 'model:' },
];

// ================================================================ plain names

const COVER_RULES: Record<string, string> = { 'COV-H': 'Health cover rules', 'COV-M': 'Motor cover rules' };
/** Policy wordings, stored as 'HF-2026.1' (product code, then version). */
const WORDINGS: Record<string, string> = { HF: 'Health Flex policy wording', MS: 'Motor Secure policy wording' };

/**
 * A stored reference in words, for screens: 'rule:PREAUTH@2026.11' reads "Pre-authorisation rules, version 2026.11"
 * and 'COV-H@2026.11' reads "Health cover rules, version 2026.11"; a wording such as 'HF-2026.1' reads "Health Flex policy
 * wording, version 2026.1". An unknown reference is shown as stored.
 */
export function refLabel(ref: string): string {
  const wording = /^([A-Z]+)-(\d[\d.]*)$/.exec(ref);
  if (wording && WORDINGS[wording[1]]) return `${WORDINGS[wording[1]]}, version ${wording[2]}`;
  const parsed = parseRef(ref);
  const maker = DECISION_MAKERS.find((m) => m.ref === ref)
    ?? DECISION_MAKERS.find((m) => { const p = parseRef(m.ref); return p.prefix === parsed.prefix && p.stem === parsed.stem; });
  const name = maker?.name ?? COVER_RULES[parsed.stem];
  if (!name) return ref;
  return parsed.version ? `${name}, version ${parsed.version}` : name;
}

// ================================================================ matching

export type ParsedRef = { prefix: string | null; stem: string; version: string | null };

/** 'rule:STP@2026.11' to prefix 'rule', stem 'STP', version '2026.11'. 'fraud-model@v3' has no prefix. */
export function parseRef(ref: string): ParsedRef {
  const at = ref.lastIndexOf('@');
  const head = at >= 0 ? ref.slice(0, at) : ref;
  const version = at >= 0 ? ref.slice(at + 1) : null;
  const colon = head.indexOf(':');
  return colon >= 0 ? { prefix: head.slice(0, colon), stem: head.slice(colon + 1), version } : { prefix: null, stem: head, version };
}

export type RefCount = { source: RefSource; ref: string; records: number; lastAt: string | null };

/**
 * Does a stored value belong to this maker? An exact match; the maker's prefix for the language model; or, for a model,
 * an older reference with the same register key (records written before the code reference changed).
 */
export function belongsTo(maker: DecisionMaker, source: RefSource, stored: string): boolean {
  if (!maker.sources.includes(source)) return false;
  if (stored === maker.ref) return true;
  if (maker.matchPrefix) return stored.startsWith(maker.matchPrefix) && !DECISION_MAKERS.some((m) => m !== maker && m.ref === stored);
  return maker.registryKeys.includes(parseRef(stored).stem);
}

export type RegistryKey = { modelKey: string; version: string };

/**
 * Register entries that correspond to a reference: those whose key is one of the maker's register keys, or whose
 * `key@version` is the stored value itself (the older records store `fraud-model@v3`). The champion comes first.
 */
export function registryMatches<T extends RegistryKey & { stage?: string }>(maker: DecisionMaker, stored: readonly string[], registry: readonly T[]): T[] {
  const storedKeys = new Set(stored.map((s) => parseRef(s)).filter((p) => p.version).map((p) => `${p.stem}@${p.version}`));
  const hits = registry.filter((r) => maker.registryKeys.includes(r.modelKey) || storedKeys.has(`${r.modelKey}@${r.version}`));
  return [...hits].sort((a, b) => Number(b.stage === 'champion') - Number(a.stage === 'champion'));
}

export type MakerSummary = {
  maker: DecisionMaker;
  /** Counts of records carrying the reference, per place they are stored. */
  counts: RefCount[];
  /** The count in the maker's main place, or null when no record field carries the reference. */
  headline: number | null;
  lastAt: string | null;
  /** Other stored values of the same maker: older references, or the language model's own id. */
  variants: RefCount[];
};

export type UnmatchedRef = RefCount & { registry: boolean };

/** Splits stored counts into one summary per code reference plus stored values that match no code reference. */
export function summariseRefs(rows: readonly RefCount[]): { makers: MakerSummary[]; unmatched: RefCount[] } {
  const used = new Set<RefCount>();
  const makers = DECISION_MAKERS.map((maker): MakerSummary => {
    const counts = rows.filter((r) => belongsTo(maker, r.source, r.ref));
    counts.forEach((c) => used.add(c));
    const main = maker.sources[0];
    const headline = main ? counts.filter((c) => c.source === main).reduce((n, c) => n + c.records, 0) : null;
    const lastAt = counts.map((c) => c.lastAt).filter((v): v is string => Boolean(v)).sort().at(-1) ?? null;
    const variants = counts.filter((c) => c.ref !== maker.ref);
    return { maker, counts, headline, lastAt, variants };
  });
  // A stored value that no maker claims, such as an older seeded model reference, is still a reference worth showing.
  const unmatched = rows.filter((r) => !used.has(r) && /^(rule|rules|model|calc):|^[a-z][a-z0-9-]*@/.test(r.ref));
  return { makers, unmatched };
}

/** Which count a table cell shows for a maker with no records: the reason in plain words. */
export function noRecordsText(maker: DecisionMaker): string {
  return maker.sources.length === 0 ? 'No record field stores this reference yet' : 'No records in the last 90 days';
}
