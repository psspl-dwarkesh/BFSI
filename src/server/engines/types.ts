// Contracts for the pure decision engines (requirements §6.4–§6.8, §7.1–§7.5, §8, §10).
// Engines are deterministic functions: no I/O, no clock reads, no randomness unless a seed is passed in.
// Rules compute, models score, LLMs explain — no engine ever returns a rejection.

import type { ClaimType, Lane, Line } from '../core/types.ts';

export type Bilingual = { en: string; hi: string };
export type RuleOutcome = 'pass' | 'fail' | 'refer';

export type RuleResult = {
  ruleId: string;
  version: string;
  name: string;
  result: RuleOutcome;
  clause: string;
  /** Staff-facing explanation including the data used. */
  explanation: string;
  /** Customer-facing plain language (§6.4). */
  plain: Bilingual;
  data: Record<string, unknown>;
};

// ------------------------------------------------------------------ product rules (stored in insure.products.rules)
export type HealthProductRules = {
  kind: 'health';
  initialWaitingDays: number;               // 30
  specificDiseaseWaitingMonths: number;     // 24
  specificDiseases: string[];               // lower-case keywords: 'cataract', 'hernia', ...
  pedWaitingMonths: number;                 // 36 (cap per research notes)
  moratoriumMonths: number;                 // 60
  roomRentPercentPerDay: number;            // 1 (% of sum insured per day)
  icuPercentPerDay: number;                 // 2
  seniorCopayPercent: number;               // e.g. 20
  seniorCopayAge: number;                   // 61
  subLimits: Record<string, number>;        // keyword -> paise cap, e.g. { cataract: 4000000 }
  exclusions: string[];                     // keywords: 'cosmetic', 'obesity', ...
  graceDaysAnnual: number;                  // 30
  graceDaysMonthly: number;                 // 15
  nonPayableKeywords: string[];             // IRDAI List I style items: 'gloves', 'toiletries', ...
  preHospitalisationDays: number;           // 60
  postHospitalisationDays: number;          // 90
  packages: Record<string, { name: string; ratePaise: number; normalStayDays: number }>; // procedure code -> package
  losNorms: Record<string, number>;         // diagnosis keyword -> normal length of stay in days
};

export type MotorProductRules = {
  kind: 'motor';
  compulsoryDeductiblePaise: { upTo1500cc: number; above1500cc: number }; // ₹1,000 / ₹2,000
  totalLossPercentOfIdv: number;            // 75
  coveredPerils: string[];                  // 'accident', 'fire', 'theft', 'flood', 'cyclone', 'riot', 'landslide'
  exclusions: string[];                     // 'drunk_driving', 'no_licence', 'commercial_use', 'wear_and_tear', 'mechanical_breakdown'
  graceDays: number;                        // 0 for motor; NCB survives 90 days
  ncbRetentionDays: number;                 // 90
  surveyThresholdPaise: number;             // 5000000 (₹50,000)
};

export type ProductRules = HealthProductRules | MotorProductRules;

// ------------------------------------------------------------------ coverage (§6.4)
export type CoverageInput = {
  line: Line;
  claimType: ClaimType;
  asOf: string; // ISO date-time used for "today"
  policy: {
    policyNo: string;
    status: 'active' | 'grace' | 'lapsed' | 'cancelled' | 'expired' | 'renewed' | 'ported_out';
    periodStart: string;  // YYYY-MM-DD
    periodEnd: string;    // YYYY-MM-DD
    firstInception: string; // continuous cover since (portability credit included)
    premiumMode: 'annual' | 'half_yearly' | 'quarterly' | 'monthly';
    premiumReceived: boolean;
    sumInsuredPaise: number;
    cumulativeBonusPaise: number;
    addOns: string[];        // e.g. 'zero_depreciation', 'consumables', 'engine_protect', 'room_rent_waiver'
    deductiblePaise: number;
    copayPercent: number;
    wordingVersion: string;
    rules: ProductRules;
    vehicle?: { regNo: string; make: string; model: string; cc: number; use: 'private' | 'commercial'; manufactureYear: number; idvPaise: number };
    financier?: string | null;
  };
  member?: { name: string; relation: string; dob: string; coveredSince: string; preExisting: string[]; disclosedConditions: string[] };
  claim: {
    incidentAt: string;
    reportedAt: string;
    cause: string;                 // 'accident', 'theft', 'flood', 'illness', 'injury', 'planned_procedure', ...
    diagnosis?: string;            // free text, keywords matched case-insensitively
    procedureCode?: string;
    claimedPaise: number;
    vehicleRegNo?: string;         // as stated on the claim
    driverLicenceValid?: boolean;  // from the licence registry adapter
    vehicleUseAtLoss?: 'private' | 'commercial';
    otherPoliciesCovering?: number;
  };
  usedSumInsuredPaise: number;     // already paid out in this policy year
};

export type CoverageOutput = {
  rulesVersion: string;
  results: RuleResult[];
  overall: RuleOutcome;            // refer if any refer, fail if any fail (a fail is only a recommendation)
  availableSumInsuredPaise: number;
  summary: { covered: Bilingual[]; notCovered: Bilingual[]; expectedOutOfPocketPaise: number; notes: Bilingual[] };
};

// ------------------------------------------------------------------ calculation (§6.9 bill adjudication, §6.8 motor)
export type ReasonCode = {
  code: string;
  kind: 'contractual' | 'discretionary';
  label: string;
  clause: string;
  plain: Bilingual;
};

export type HealthBillLine = {
  lineNo: number;
  category: 'room' | 'icu' | 'nursing' | 'surgeon' | 'anaesthetist' | 'ot' | 'medicines' | 'consumables' | 'investigations'
    | 'implants' | 'package' | 'non_medical' | 'consultation' | 'other';
  description: string;
  days?: number;
  quantity: number;
  claimedPaise: number;
  confidence?: number;  // extraction confidence 0..1
};

export type AdjudicatedLine = {
  lineNo: number;
  category: string;
  description: string;
  quantity: number;
  claimedPaise: number;
  payablePaise: number;
  reasonCode: string | null;
  clause: string | null;
  explanation: Bilingual | null;
  reviewState: 'auto' | 'flagged';
  confidence?: number;
  comparePaise?: number;
  material?: string;
  action?: string;
};

export type HealthCalcInput = {
  lines: HealthBillLine[];
  rules: HealthProductRules;
  sumInsuredPaise: number;
  availableSumInsuredPaise: number;
  roomCategory: string;               // 'general' | 'twin_sharing' | 'single_private' | 'deluxe' | 'icu'
  actualRoomRentPerDayPaise: number;  // from the bill
  copayPercent: number;               // policy co-pay plus senior co-pay already resolved by caller
  deductiblePaise: number;
  addOns: string[];                   // 'room_rent_waiver', 'consumables'
  diagnosis: string;
  confidenceThreshold: number;        // amount fields below this are flagged for the processor
};

export type CalcOutput = {
  lines: AdjudicatedLine[];
  totals: { claimedPaise: number; payablePaise: number; deductionPaise: number; customerSharePaise: number };
  adjustments: Array<{ code: string; label: string; amountPaise: number; clause: string; plain: Bilingual }>; // co-pay, deductible, SI cap
  netPayablePaise: number;
  flaggedCount: number;
  notes: string[];
};

export type MotorEstimateLine = {
  lineNo: number;
  category: 'part' | 'labour' | 'paint';
  description: string;
  material?: 'metal' | 'plastic' | 'rubber' | 'fibreglass' | 'glass' | 'tyre' | 'battery';
  action?: 'repair' | 'replace';
  quantity: number;
  claimedPaise: number;
};

export type MotorCalcInput = {
  lines: MotorEstimateLine[];
  rules: MotorProductRules;
  vehicleAgeMonths: number;
  cc: number;
  idvPaise: number;
  addOns: string[];               // 'zero_depreciation', 'consumables'
  voluntaryDeductiblePaise: number;
  salvagePaise?: number;
};

export type MotorCalcOutput = CalcOutput & {
  totalLossSuggested: boolean;
  repairToIdvPercent: number;
};

export type EstimateComparison = {
  lines: Array<{ lineNo: number; description: string; garagePaise: number; aiPaise: number | null; variancePaise: number; variancePercent: number | null; outside: boolean }>;
  garageTotalPaise: number;
  aiTotalPaise: number;
  variancePercent: number;
  withinTolerance: boolean;
  tolerancePercent: number;
  notes: string[];
};

export type DamageCaptureInput = {
  make: string;
  model: string;
  city: string;
  panels: Array<{ panel: string; severity: 'minor' | 'moderate' | 'severe' }>;
  vehicleAgeMonths: number;
};

/** The guided estimate: the marked parts priced from a table. It carries no confidence because nothing is read or inferred. */
export type DamageEstimate = {
  modelRef: string;  // 'calc:guided-damage@2026.12'
  lines: MotorEstimateLine[];
  totalPaise: number;
  advisory: true;
};

// ------------------------------------------------------------------ triage (§6.5)
export type TriageInput = {
  line: Line;
  claimType: ClaimType;
  claimedPaise: number;
  coverageOverall: RuleOutcome;
  minDocConfidence: number | null;
  fraudScore: number;
  fraudBand: 'low' | 'medium' | 'high';
  hardRedFlag: boolean;
  priorClaims12m: number;
  injury: boolean;
  thirdParty: boolean;
  totalLossSuspected: boolean;
  multiplePolicies: boolean;
  legalNotice: boolean;
  catastrophe: boolean;
  thresholds: { fastMaxPaise: number; standardMaxPaise: number; confidenceThreshold: number };
};

export type TriageOutput = {
  lane: Lane;
  reasons: string[]; // plain words, top reasons first
  ruleRef: string;   // 'rule:TRIAGE@<version>'
};

// ------------------------------------------------------------------ fraud (§6.7)
export type FraudInput = {
  line: Line;
  claimType: ClaimType;
  incidentAt: string;
  reportedAt: string;
  policyStart: string;
  policyEnd: string;
  firstInception: string;
  claimedPaise: number;
  approvalLimitL1Paise: number;
  lengthOfStayDays?: number;
  normalStayDays?: number;
  garageCostRatioVsPeers?: number;       // 1.0 = peer average
  forensicFlags: string[];               // from document checks: 'edited_total', 'font_mismatch', 'metadata_altered', 'synthetic_image'
  duplicatePhotoMatches: Array<{ claimNo: string; documentId: string }>;
  sharedAttributes: Array<{ kind: 'bank_account' | 'phone' | 'device' | 'address' | 'doctor' | 'witness'; otherClaims: number }>;
  providerRiskScore: number;             // 0..100
  registryHits: string[];                // industry registry (IIB) hits
  priorClaims12m: number;
  payeeChangedDaysAgo?: number | null;
  lateIntimationDays: number;
};

export type FraudReason = { code: string; layer: 'rules' | 'anomaly' | 'network' | 'forensics' | 'external'; text: string; weight: number };

export type FraudOutput = {
  score: number;  // 0..100
  band: 'low' | 'medium' | 'high';
  hardRedFlag: boolean;
  layers: FraudReason['layer'][];
  reasons: FraudReason[]; // sorted by weight desc
  modelRef: string;       // 'model:fraud-score@2.3'
};

// ------------------------------------------------------------------ STP gate (§6.6)
export type StpInput = {
  amountPaise: number;
  capPaise: number;
  coverageOverall: RuleOutcome;
  mandatoryDocsPresent: boolean;
  minDocConfidence: number | null;
  confidenceThreshold: number;
  authenticityFlags: number;
  fraudBand: 'low' | 'medium' | 'high';
  watchlistHit: boolean;
  payeeVerified: boolean;
  payeeInCoolingOff: boolean;
  openGrievance: boolean;
  openInvestigation: boolean;
  legalNotice: boolean;
  killSwitchActive: boolean;
  dailyCapRemainingPaise: number;
  providerDailyCapRemainingPaise: number | null;
  providerExcluded: boolean;
  samplingRatePercent: number;
  sampleSeed: string; // e.g. claim number; deterministic sampling
};

export type StpOutput = {
  eligible: boolean;
  failed: Array<{ code: string; text: string }>;
  passed: string[];
  sampleForAudit: boolean;
  ruleRef: string;
};

// ------------------------------------------------------------------ renewals (§7)
export type PropensityInput = {
  tenureYears: number;
  pastRenewals: number;
  premiumPaise: number;
  premiumChangePercent: number;
  paymentFailures12m: number;
  lateRenewals: number;
  claimsInTerm: number;
  claimExperience: 'none' | 'good' | 'slow' | 'reduced' | 'rejected' | 'open';
  serviceContacts30d: number;
  openComplaints: number;
  complaints12m: number;
  reminderResponseRate: number; // 0..1
  digitalActive: boolean;
  hasAgent: boolean;
  otherPolicies: number;
  hasMandate: boolean;
  productHasHistory: boolean;
};

export type PropensityOutput = {
  propensity: number; // 0..1 probability of renewing
  band: 'likely' | 'uncertain' | 'at_risk' | 'very_high_risk';
  topReasons: Bilingual[]; // three plain-language reasons
  modelRef: string;        // 'model:renewal-propensity@3.1' or 'rule:propensity-fallback@1'
};

export type SegmentInput = {
  premiumPaise: number;
  policiesHeld: number;
  band: PropensityOutput['band'];
  firstRenewal: boolean;
  senior: boolean;
  claimThisYear: boolean;
  openComplaint: boolean;
  lapsed: boolean;
  group: boolean;
  highValueThresholdPaise: number;
};

export type SegmentOutput = {
  valueTier: 'high' | 'low';
  riskTier: 'low' | 'high';
  cell: 'high_value_low_risk' | 'high_value_high_risk' | 'low_value_low_risk' | 'low_value_high_risk';
  treatment: string;
  overlays: string[];
};

export type NbaAction = 'standard_reminder' | 'change_channel' | 'auto_renew_invite' | 'instalment_plan' | 'cover_adjustment'
  | 'loyalty_benefit' | 'agent_call' | 'retention_call' | 'service_recovery_first';

export type NbaInput = {
  band: PropensityOutput['band'];
  valueTier: 'high' | 'low';
  hasMandate: boolean;
  reliablePayer: boolean;
  premiumIncreasePercent: number;
  activeAgent: boolean;
  poorClaimExperience: boolean;
  openClaim: boolean;
  openComplaint: boolean;
  recentRejection: boolean;
  remindersUnopened: number;
  offerBudgetRemainingPaise: number;
  contactsThisWeek: number;
  weeklyContactCap: number;
};

export type NbaOutput = {
  action: NbaAction;
  reason: string;
  alternatives: NbaAction[];
  guardrailNotes: string[];
};

export type QuoteInput = {
  line: Line;
  asOf: string;
  lastYear: {
    basePremiumPaise: number;
    addOns: Record<string, number>; // code -> premium paise
    ncbPercent: number;              // motor
    loadingPercent: number;
    discountPaise: number;
    sumInsuredPaise: number;
    deductiblePaise: number;
    taxRatePercent: number;
    idvPaise?: number;
  };
  memberAges?: { lastYear: number[]; thisYear: number[] }; // health
  claimsInTerm: number;
  ownDamageClaimInTerm: boolean;
  vehicleAgeYears?: number;
  tariffRevisionPercent: number;
  seniorCapPercent: number;  // 10
  isIndividualHealth: boolean;
  options: {
    sumInsuredPaise?: number;
    deductiblePaise?: number;
    addOns?: string[];
    tenureYears?: 1 | 2 | 3;
    frequency?: 'annual' | 'half_yearly' | 'quarterly' | 'monthly';
  };
  addOnCatalogue: Record<string, { label: Bilingual; ratePercent: number }>;
};

export type QuoteLine = {
  code: string;
  label: Bilingual;
  lastYearPaise: number;
  thisYearPaise: number;
  deltaPaise: number;
  explanation: Bilingual;
};

export type QuoteOutput = {
  lines: QuoteLine[];
  premiumPaise: number;
  taxPaise: number;
  totalPaise: number;
  lastYearTotalPaise: number;
  changePercent: number;
  ncbPercent?: number;
  idvPaise?: number;
  seniorCap: { applies: boolean; increasePercent: number; capPercent: number; breached: boolean };
  referralRequired: boolean;
  referralReasons: string[];
  alternatives: Array<{ kind: 'higher_deductible' | 'instalments' | 'drop_addon' | 'bonus_protect'; label: Bilingual; totalPaise: number; detail: Bilingual }>;
  instalmentPaise?: number;
};

// ------------------------------------------------------------------ claims-to-renewal (§8)
export type C2RSignal = { code: string; effect: 'strong_increase' | 'increase' | 'neutral' | 'decrease'; weight: number; at: string; detail?: string };

export type C2RInput = {
  signals: C2RSignal[];
  daysToExpiry: number;
  claimOpen: boolean;
  claimRejectedOrReduced: boolean;
  repeatedContacts: boolean;
  slowOrManyQueries: boolean;
  premiumRisingAfterClaim: boolean;
  openComplaint: boolean;
  fastCleanClaim: boolean;
  noClaimsOnTime: boolean;
};

export type C2ROutput = {
  riskClass: 'red' | 'amber' | 'green';
  playbook: string;          // e.g. 'RED_UNRESOLVED_CLAIM'
  reasons: string[];
  actions: string[];         // human-readable actions the playbook takes
  suppressGenericReminders: boolean;
  pauseSalesMessages: boolean;
  needsSpecialistSameDay: boolean;
  riskDelta: number;         // added to lapse risk
};
