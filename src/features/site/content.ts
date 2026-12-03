// Static synthetic projection for the public marketing pages.
// No tenant data is read here; every figure is illustrative and labelled.

export const BRAND = 'Casefile';

export const nav = [
  { href: '/workflow', label: 'Workflow' },
  { href: '/roles', label: 'Roles' },
  { href: '/trust', label: 'Trust' },
] as const;

export const sampleCase = {
  reference: 'LC-1042',
  name: 'Tamarind Office Supply',
  product: 'Working capital',
  amount: '₹18,00,000',
  stage: 'Needs evidence',
  request: 'November inventory statement requested',
  notice: 'Illustrative case',
};

export type Step = {
  id: 'intake' | 'evidence' | 'review' | 'decision';
  index: string;
  actor: string;
  title: string;
  summary: string;
  artifact: string;
  transition: string;
  exception: string;
};

export const steps: Step[] = [
  {
    id: 'intake',
    index: '01',
    actor: 'Intake officer',
    title: 'Open the case',
    summary: 'A lending request becomes a structured file: applicant, amount, purpose and a checklist of the evidence it needs.',
    artifact: 'Draft LC-1042 · ₹18,00,000 working capital',
    transition: 'Submitted for review',
    exception: 'An incomplete draft stays private until every required field is valid.',
  },
  {
    id: 'evidence',
    index: '02',
    actor: 'Credit analyst',
    title: 'Resolve the evidence',
    summary: 'The analyst compares the supplied documents, requests a current version where one is stale, and keeps every revision in view.',
    artifact: 'October statement replaced · November version supplied',
    transition: 'Returned, then requeued',
    exception: 'The October version is never deleted — it stays in history beside its replacement.',
  },
  {
    id: 'review',
    index: '03',
    actor: 'Credit analyst',
    title: 'Record the recommendation',
    summary: 'With both documents verified, the analyst writes a recommendation that freezes exactly the evidence it was based on.',
    artifact: 'Recommend approval · 2 verified documents',
    transition: 'Sent for an independent decision',
    exception: 'Approval cannot be recommended until the current checklist is fully verified.',
  },
  {
    id: 'decision',
    index: '04',
    actor: 'Approver',
    title: 'Decide independently',
    summary: 'A second person reviews the frozen recommendation and records a decision, or returns the case for reassessment.',
    artifact: 'Simulated approval recorded · evidence snapshot attached',
    transition: 'Closed with a complete trail',
    exception: 'The analyst who recommended a case can never be the one who decides it.',
  },
];

export type Role = {
  id: string;
  name: string;
  icon: string;
  tagline: string;
  queue: string;
  context: string;
  outcome: string;
};

export const roles: Role[] = [
  {
    id: 'analyst',
    name: 'Credit analyst',
    icon: 'scale',
    tagline: 'Resolve outdated evidence · Submit recommendation',
    queue: 'Cases assigned for review',
    context: 'The current checklist, every document revision, and the verification state of each one.',
    outcome: 'A recommendation that names the exact evidence it relied on.',
  },
  {
    id: 'intake',
    name: 'Intake officer',
    icon: 'file',
    tagline: 'Open applications · Supply requested evidence',
    queue: 'Your drafts and cases needing evidence',
    context: 'What the request is for and which documents a reviewer has asked to see.',
    outcome: 'A complete file that is ready for a reviewer to claim.',
  },
  {
    id: 'approver',
    name: 'Approver',
    icon: 'stamp',
    tagline: 'Review recommendations · Record a decision',
    queue: 'Cases waiting for an independent decision',
    context: 'A frozen recommendation and the snapshot of evidence behind it.',
    outcome: 'A recorded decision, or a return for reassessment with a reason.',
  },
  {
    id: 'auditor',
    name: 'Auditor',
    icon: 'eye',
    tagline: 'Inspect activity · Follow the pipeline',
    queue: 'Workspace-wide reports and the audit trail',
    context: 'Who did what and when, without personal identifiers or document text.',
    outcome: 'Confidence that every stage change is accounted for.',
  },
];

export const controls = [
  {
    title: 'Role separation',
    body: 'The analyst who recommends a case is blocked from deciding it. Enforced in the database, not only the interface.',
    proof: 'Tested: same-person rejection for combined roles',
  },
  {
    title: 'Versioned evidence',
    body: 'Replacing a document keeps the earlier revision and its verification history. Decisions freeze exactly what they saw.',
    proof: 'Tested: October version retained after November replacement',
  },
  {
    title: 'Tenant isolation',
    body: 'Business tables are private. Every read and write passes an identity and membership check before any row is reached.',
    proof: 'Tested: cross-tenant denial and direct-table denial',
  },
  {
    title: 'Accountable trail',
    body: 'Every stage change writes one audit event in the same transaction, so the record and the action can never diverge.',
    proof: 'Tested: one persisted result under concurrent decisions',
  },
] as const;
