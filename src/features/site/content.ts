// Static marketing scaffolding for the public pages: section narrative, role summaries and controls.
// No tenant data is read here. The sample case shown on these pages comes from the database via
// casefile_public_site (see features/site/read.ts); it is not duplicated here.

export const BRAND = 'Casefile';

export const nav = [
  { href: '/workflow', label: 'Workflow' },
  { href: '/roles', label: 'Roles' },
  { href: '/trust', label: 'Trust' },
] as const;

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
    summary: 'An intake officer turns a lending request into a structured file: applicant, amount, purpose, and the documents it needs.',
    artifact: 'Draft LC-1042, ₹18,00,000 working capital',
    transition: 'Submitted for review',
    exception: 'An incomplete draft stays private until every required field is filled in.',
  },
  {
    id: 'evidence',
    index: '02',
    actor: 'Credit analyst',
    title: 'Review the evidence',
    summary: 'The analyst checks the supplied documents and asks for a current version when one is out of date. Every revision stays on file.',
    artifact: 'October statement replaced by the November version',
    transition: 'Returned, then back in the queue',
    exception: 'The October version is kept. It stays in history next to its replacement.',
  },
  {
    id: 'review',
    index: '03',
    actor: 'Credit analyst',
    title: 'Record the recommendation',
    summary: 'Once both documents are verified, the analyst writes a recommendation and locks in the exact evidence it is based on.',
    artifact: 'Recommend approval, 2 verified documents',
    transition: 'Sent for an independent decision',
    exception: 'A recommendation to approve needs the current checklist fully verified first.',
  },
  {
    id: 'decision',
    index: '04',
    actor: 'Approver',
    title: 'Decide independently',
    summary: 'A second person reviews the locked recommendation and records a decision, or sends the case back for reassessment.',
    artifact: 'Simulated approval recorded with the evidence snapshot',
    transition: 'Closed with a full history',
    exception: 'The analyst who recommended a case cannot be the one who decides it.',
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
    tagline: 'Review documents and recommend',
    queue: 'Cases assigned to you for review',
    context: 'The current checklist, every document revision, and whether each one is verified.',
    outcome: 'A recommendation that lists the exact evidence behind it.',
  },
  {
    id: 'intake',
    name: 'Intake officer',
    icon: 'file',
    tagline: 'Open applications and supply evidence',
    queue: 'Your drafts and cases that need evidence',
    context: 'What the request is for, and which documents a reviewer has asked to see.',
    outcome: 'A complete file, ready for a reviewer to pick up.',
  },
  {
    id: 'approver',
    name: 'Approver',
    icon: 'stamp',
    tagline: 'Review recommendations and record a decision',
    queue: 'Cases waiting for an independent decision',
    context: 'The locked recommendation and the evidence snapshot behind it.',
    outcome: 'A recorded decision, or a return for reassessment with a reason.',
  },
  {
    id: 'auditor',
    name: 'Auditor',
    icon: 'eye',
    tagline: 'Inspect activity and reports',
    queue: 'Workspace reports and the full audit trail',
    context: 'Who did what and when, without personal details or document text.',
    outcome: 'A clear account of every stage change.',
  },
];

export const controls = [
  {
    title: 'Role separation',
    body: 'The analyst who recommends a case cannot decide it. The rule is enforced in the database, not just the interface.',
    proof: 'Tested: the same person is blocked from approving their own recommendation',
  },
  {
    title: 'Versioned evidence',
    body: 'Replacing a document keeps the earlier version and its verification history. A decision records the exact versions it used.',
    proof: 'Tested: the October version is kept after the November replacement',
  },
  {
    title: 'Tenant isolation',
    body: 'Business tables are private. Every read and write checks identity and membership before any row is returned.',
    proof: 'Tested: cross-tenant and direct-table access are denied',
  },
  {
    title: 'Accountable trail',
    body: 'Every stage change writes one audit event in the same transaction, so the record and the action stay in step.',
    proof: 'Tested: one result is kept under concurrent decisions',
  },
] as const;
