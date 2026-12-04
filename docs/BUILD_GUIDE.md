# Build guide: from requirements to a working portal

This guide turns the 24 requirement sections in [`requirements/`](requirements/) into a build plan: architecture, repository layout, data model, state machines, APIs, events, sprint order and the rules every pull request must respect. Section numbers like "§6.3" point to the requirement files.

There are two tracks:

- **Demo track (8 sprints):** a convincing, clickable, data-filled product across all four portals, with external systems mocked. Use it to win the client and to validate the design.
- **Production track (phases 1–4 of §16):** the same codebase hardened with real integrations, workflow engine, event stream, security controls and compliance evidence.

Build the demo so that it *becomes* production: same domain model, same state machines, same permission checks. Only the adapters behind integrations change.

---

## 1. Who reads what

| Role on the team | Read first | Then |
| --- | --- | --- |
| Product owner / BA | §1, §2, §4, §14, §17 | §6–§8 use cases, §16 roadmap |
| UX / UI designer | §18 pages, §21 design system, §20 role views | §19 journeys, §15 case study |
| Backend developer | §9 records and statuses, §5.3–5.4 access and authority | §6–§8, §10, §11, §23 |
| Frontend developer | §18, §21, §20 | §19, §5.2 role catalogue |
| Data / ML engineer | §10 governance, §6.5, §6.7, §7.1, §8 | §3.5 research on model limits |
| Security / DevOps | §12, §13, §5.3 | §22 admin, §23.2 platform |
| QA | §9.3–9.4 state machines, §12.1 regulatory clocks | §19 journeys as end-to-end test scripts |

---

## 2. Architecture at a glance

```mermaid
flowchart TB
  subgraph Frontends["Four front doors (one design system, four accents)"]
    CU[Customer app + web<br/>accent teal]
    PA[Partner portal<br/>accent steel blue]
    OP[Operations workbench<br/>accent slate]
    AD[Control console<br/>accent purple]
  end
  subgraph BFF["Experience APIs (one per front door)"]
    B1[customer-api]
    B2[partner-api]
    B3[ops-api]
    B4[admin-api]
  end
  subgraph Core["Domain services"]
    CL[claims]
    RN[renewals]
    DOC[documents + extraction]
    COV[coverage + calculation engine]
    FR[fraud + risk scoring]
    PAY[payments + ledger]
    C2R[claims-to-renewal intelligence]
    COM[communications + consent]
    IAM[identity + policy decision point]
    CFG[rules / thresholds / templates registry]
    AUD[audit trail]
  end
  subgraph Infra["Platform"]
    WF[(Workflow engine<br/>Temporal)]
    EV[(Event stream<br/>Kafka)]
    DB[(PostgreSQL)]
    OBJ[(Object store<br/>with object lock)]
    SRCH[(OpenSearch)]
  end
  subgraph Ext["External rails (mocked in demo)"]
    CORE[Core policy system]
    PG[Payment gateway / payouts]
    KYC[CKYC / DigiLocker / e-KYC]
    NHCX[NHCX / TPA]
    VAH[VAHAN]
    IIB[IIB fraud feeds]
    MSG[WhatsApp / SMS / email]
    OCR[Document AI]
    LLM[Claude API]
  end
  CU --> B1
  PA --> B2
  OP --> B3
  AD --> B4
  B1 & B2 & B3 & B4 --> IAM
  B1 & B2 & B3 & B4 --> Core
  Core --> WF
  Core --> EV
  Core --> DB
  DOC --> OBJ
  EV --> AUD
  EV --> C2R
  Core --> Ext
```

Key decisions (details in §23):

- **One platform, four front doors** (§5.1). Separate apps and APIs per audience; shared domain services and records.
- **Every state change is an event** (§23.4). Portals update live from the stream; the audit trail and analytics are projections of it.
- **Money is a ledger, not a field** (§9.1). Reserves, approved amounts and payments are posted transactions.
- **Rules compute, models score, LLMs explain** (§10). No model or LLM ever produces a rejection.

---

## 3. Repository layout (monorepo)

```text
insurance-portal/
├── apps/
│   ├── customer-web/          # Next.js — pages C1–C18 (§18.1)
│   ├── customer-mobile/       # React Native — same pages, camera, passkeys
│   ├── partner-web/           # Next.js — pages P1–P11 (§18.2)
│   ├── ops-workbench/         # Next.js — pages O1–O12 (§18.3)
│   └── control-console/       # Next.js — pages A1–A8 (§18.4)
├── services/
│   ├── customer-api/          # BFF per front door
│   ├── partner-api/
│   ├── ops-api/
│   ├── admin-api/
│   ├── claims/                # claim aggregate + state machine (§9.3)
│   ├── renewals/              # renewal aggregate + state machine (§9.4)
│   ├── documents/             # upload, virus scan, extraction gateway (§6.2)
│   ├── coverage/              # coverage sheet + calculation engine (§6.4, §6.9)
│   ├── fraud/                 # scoring layers, alerts, cases (§6.7)
│   ├── payments/              # ledger, payouts, mandates (§6.10, §7.7, §12.3)
│   ├── c2r/                   # signals + playbooks (§8)
│   ├── comms/                 # templates, consent ledger, channels (§7.3, §7.9)
│   ├── identity/              # auth, roles, attributes, policy checks (§5.3)
│   ├── config-registry/       # rules, thresholds, templates, versions (§10.3, §22)
│   ├── audit/                 # write-once audit projection (§9.1)
│   └── ml/                    # Python: propensity, triage, fraud, damage (§10.1)
├── packages/
│   ├── design-tokens/         # from design/design-tokens.css (§21)
│   ├── ui/                    # shared components: promise clock, deduction row …
│   ├── domain-types/          # shared TS types + Zod schemas
│   ├── api-contracts/         # OpenAPI specs per BFF
│   └── adapters/              # interfaces + mock implementations of every rail (§11)
├── seed/                      # demo data pack (§18.5)
├── infra/                     # Terraform, Helm charts, CI pipelines
└── docs/                      # this folder
```

For the demo track it is fine to collapse services into one modular NestJS backend with the same module boundaries; split them out in production.

---

## 4. Domain model

All money is stored as **integer paise** with currency, never floats. Every table carries `id` (UUID), a human-readable number where relevant, `created_at/by/channel`, `updated_at/by`, `version` (optimistic locking, §9.1 "two people editing are warned") and `tenant_id` (white-label, §21.5).

| Entity | Key fields | Notes |
| --- | --- | --- |
| `Party` | type (person/org), name, DOB, contact (masked), KYC status, language, consent refs | Synced from core; customers edit contacts with verification |
| `Policy` | policy_no, product, line (health/motor/…), period, sum insured, NCB/bonus, insured members or vehicle, status | Read-only mirror of core system |
| `Claim` | claim_no, policy_id, line, type (cashless/reimbursement/OD/TP), status, lane, incident date/place, assigned_to, SLA clocks | Aggregate root; status per §9.3 |
| `ClaimDocument` | claim_id, doc_type, version, file_ref, sha256, scan result, extraction JSON with per-field confidence, state (received/readable/verified) | Never overwritten; new version |
| `Query` | claim_id, items[], raised_by, sent_at, answered_at, status | One consolidated query per round (§6.3) |
| `CoverageSheet` | claim_id, version, rules[] (rule_id, result pass/fail/refer, clause_ref, explanation) | Re-run creates a new version |
| `Assessment` | claim_id, author_role, type (AI estimate/garage/surveyor/MO), line_items[], total | Versioned; supplementary estimates |
| `LedgerEntry` | claim_id or policy_id, account (reserve/payable/paid/recovery), amount_paise, reason, posted_by | Append-only |
| `Decision` | claim_id, outcome, amount, reasons[], decided_by (person or rule/model + version), authority_level | Immutable; appeals create new decisions |
| `Payment` | payment_no, payee_id, amount, rail, instruction_id (idempotency), status from bank | Reissue = new payment |
| `PayeeAccount` | owner, bank, masked account, name-match result, verified_at, cooling_off_until, status | Change needs verification + second approval |
| `FraudAlert` / `Investigation` | claim_id, score, top_reasons[], disposition, outcome | Disposition mandatory |
| `RenewalOpportunity` | policy_id, due_date, status (§9.4), propensity, segment, risk_class (red/amber/green), owner | Created 90 days before expiry |
| `Quote` | renewal_id, version, premium breakdown, changes vs last year, add-ons, expires_at | Explainer for C11 |
| `Mandate` | party_id, rail (UPI AutoPay/e-NACH/ASBA), limit, next_debit, status | Pre-debit notice 24h |
| `Consent` | party_id, purpose, channel, granted/withdrawn, timestamp, source | Append-only ledger |
| `Communication` | template_id+version, channel, recipient, sent_at, delivery status | Immutable after send |
| `Grievance` | complaint_no, category, linked record, 14-day clock, status, root cause | §6.13 / C14 / O11 |
| `Task` | type, record ref, assignee, due_at, priority, status | Drives every queue (O1, P1) |
| `Partner` | type (hospital/garage/surveyor/investigator/agent), empanelment, rate card, scorecard, status | Network admin A6 |
| `User` / `RoleAssignment` | user, roles[], attributes (line, region, authority limit), MFA, devices | Quarterly access review (A1) |
| `ConfigItem` | kind (rule/threshold/template/checklist/offer/model), key, version, state (draft/tested/approved/scheduled/live/retired), effective_from, approver | §22.2 lifecycle |
| `AuditEvent` | actor, action, record ref, before/after hash, reason, ip/device, timestamp | Write-once (object lock) |

### Claim state machine (§9.3)

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Registered
  Registered --> DocumentsPending
  Registered --> UnderValidation
  DocumentsPending --> UnderValidation
  DocumentsPending --> ClosedAwaitingDocuments
  UnderValidation --> UnderAssessment
  UnderValidation --> DocumentsPending
  UnderValidation --> Approved: fast lane
  UnderAssessment --> Approved
  UnderAssessment --> PartlyApproved
  UnderAssessment --> RejectionRecommended
  UnderAssessment --> UnderInvestigation
  UnderInvestigation --> UnderAssessment
  RejectionRecommended --> Rejected: committee
  RejectionRecommended --> UnderAssessment
  Approved --> PaymentInProgress
  PartlyApproved --> PaymentInProgress
  PaymentInProgress --> Paid
  PaymentInProgress --> PaymentFailed
  PaymentFailed --> PaymentInProgress
  Paid --> Closed
  Rejected --> UnderAppeal
  Rejected --> Closed
  UnderAppeal --> Approved
  UnderAppeal --> PartlyApproved
  UnderAppeal --> Rejected
  Closed --> Reopened
  ClosedAwaitingDocuments --> Reopened
  Withdrawn --> Reopened
  Reopened --> UnderValidation
```

### Renewal state machine (§9.4)

```mermaid
stateDiagram-v2
  [*] --> Upcoming: T-90 days
  Upcoming --> Notified
  Notified --> QuoteViewed
  Notified --> InProgress
  Notified --> Grace
  QuoteViewed --> InProgress
  InProgress --> Referred
  InProgress --> PaymentPending
  Referred --> InProgress
  Referred --> Declined
  PaymentPending --> Paid
  PaymentPending --> PaymentFailed
  PaymentFailed --> PaymentPending
  Paid --> Issued
  Grace --> InProgress
  Grace --> Lapsed
  Lapsed --> ReinstatementInProgress
  Lapsed --> Lost
  ReinstatementInProgress --> Paid
  ReinstatementInProgress --> Lost
```

Implement each state machine **once**, in its domain service, as a transition table that also names the permission and authority level each transition needs. Frontends never set a status directly; they call a command (`approveClaim`, `raiseQuery`) and the service checks the table.

---

## 5. Roles and permission seed

Role codes for the identity service (from §5.2). Attributes on every user: `lines[]`, `regions[]`, `authority_limit_paise`, `partner_id` (partners), `conflict_list[]`.

| Front door | Role codes |
| --- | --- |
| Customer | `policyholder`, `member_delegate`, `nominee`, `corporate_hr` |
| Partner | `agent`, `hospital_desk`, `tpa`, `garage`, `surveyor`, `investigator` |
| Operations | `contact_centre`, `claims_processor`, `senior_processor`, `medical_officer`, `motor_assessor`, `fraud_investigator`, `claims_manager`, `review_committee`, `finance_officer`, `renewal_ops`, `retention_specialist`, `underwriter`, `grievance_officer` |
| Control | `rules_configurator`, `threshold_owner`, `template_admin`, `network_admin`, `model_owner`, `integration_admin`, `security_admin`, `user_admin`, `compliance_auditor` |

Policy checks every request must pass (§5.3): role allows the action → record attributes match the user's (line, region, assignment) → not on the user's conflict list → amount within authority (§5.4) → maker ≠ checker for money, payee, rule and rejection actions → medical fields only for need-to-know roles → masked fields revealed only with a logged reason.

Write these as policy-as-code (Cerbos or OPA) with unit tests per role — one test file per row of the §5.2 "must not be able to" column.

---

## 6. API surface (per front door)

Contract-first: write the OpenAPI spec in `packages/api-contracts/` before the handler. Every mutating call takes an `Idempotency-Key` header.

**customer-api**: `POST /auth/otp`, `POST /auth/passkey` · `GET /policies`, `GET /policies/{id}` · `POST /claims` (draft), `PATCH /claims/{id}` (draft only), `POST /claims/{id}/submit` · `GET /claims/{id}/timeline` · `POST /claims/{id}/documents` (resumable upload) · `GET /claims/{id}/coverage-sheet`, `GET /claims/{id}/settlement` · `POST /claims/{id}/settlement/lines/{lineId}/dispute` · `GET /renewals`, `GET /renewals/{id}/quote`, `POST /renewals/{id}/pay` · `GET/POST /mandates` · `GET/POST /payee-accounts` · `GET/POST /grievances` · `GET/PATCH /consents` · `POST /assistant/messages` · `GET /network?type=hospital&near=` · `GET /notifications`.

**partner-api**: `GET /work` (assigned only) · `POST /preauth`, `POST /preauth/{id}/enhancement`, `POST /preauth/{id}/discharge` · `POST /estimates`, `POST /estimates/{id}/supplementary` · `POST /surveys/{id}/accept` (with conflict declaration), `POST /surveys/{id}/report` · `GET /agent/book`, `GET /agent/renewal-worklist`, `POST /agent/outcomes` · `GET /payments` · `POST /queries/{id}/reply`.

**ops-api**: `GET /queue` · `GET /claims/{id}/360` · `POST /claims/{id}/queries` · `POST /claims/{id}/recommendation` · `POST /claims/{id}/approve` (authority-checked) · `POST /claims/{id}/reject-recommendation` · `POST /approvals/{id}/decide` · `GET/POST /fraud/alerts/{id}/disposition` · `POST /payments/batches/{id}/release` · `GET /retention/customers?class=red` · `GET/POST /grievances/{id}` · `GET /dashboards/{name}`.

**admin-api**: `CRUD /users`, `/roles`, `/access-reviews` · `CRUD /config/{kind}` with `POST /config/{id}/test` (replay diff), `/approve`, `/schedule`, `/rollback` · `GET /models`, `POST /models/{id}/kill-switch` · `GET /audit/search` · `POST /ops/catastrophe-mode`.

---

## 7. Event catalogue (minimum set)

`claim.registered`, `claim.document.received`, `claim.document.extracted`, `claim.query.raised`, `claim.query.answered`, `claim.coverage.evaluated`, `claim.triaged`, `claim.fraud.scored`, `claim.assessment.submitted`, `claim.decision.made`, `claim.payment.instructed`, `claim.payment.confirmed`, `claim.payment.failed`, `claim.closed`, `claim.reopened`, `preauth.requested`, `preauth.decided`, `renewal.created`, `renewal.notified`, `renewal.quote.viewed`, `renewal.paid`, `renewal.issued`, `renewal.lapsed`, `mandate.debit.notified`, `mandate.debit.result`, `payee.changed`, `payee.verified`, `grievance.raised`, `grievance.closed`, `c2r.risk.changed`, `config.published`, `model.kill_switch.toggled`, `access.break_glass`.

Each event carries `event_id`, `occurred_at`, `actor` (user or `rule:<id>@<version>` / `model:<id>@<version>`), `record_ref`, `payload`. Consumers are idempotent on `event_id`.

---

## 8. Demo track: sprint plan

Two-week sprints. "D" pages are the demo-critical set from §18.

| Sprint | Goal | Pages / capabilities | Done when |
| --- | --- | --- | --- |
| 0 | Foundations | Monorepo, CI, design tokens + core UI kit (status chip, promise clock, timeline, deduction row, masked field), auth with seeded users per role, audit event writer, mock adapter framework, seed loader | Each of the 4 apps logs in as a seeded persona and shows an empty themed shell |
| 1 | Customer claim intake | C1, C2, C3, C4, C5, C6 · claim state machine · document upload with mock extraction | Priya (§15) files a health claim end to end and sees the timeline update |
| 2 | Ops processing | O1, O2, O3, O4 · coverage sheet engine (rule tables) · query composer · authority checks | A processor adjudicates the claim, raises one consolidated query, customer answers in C6 |
| 3 | Decisions & money | C7, C8, O5, O8 (stub) · ledger · maker-checker · mock payouts with payee verification + cooling-off | Approval above limit routes to manager; payment confirms; settlement sheet shows itemised deductions |
| 4 | Partners | P1–P6 · cashless pre-auth with live 1-hour clock · garage estimate vs mock AI estimate | Journey §19.1 and §19.2 run across customer, partner and ops screens with live updates |
| 5 | Renewals | C10, C11, C12, P7, P8 · renewal state machine · quote explainer · mock UPI AutoPay mandate | Journey §19.3: agent worklist → customer renews in one click → policy issued |
| 6 | Intelligence & fraud | O6, O9, triage lanes, mock fraud scores with reasons, C2R signals + red/amber/green playbooks, C13 assistant (Claude API, grounded) | Journey §19.4 runs; a red-class claimant appears in the retention workspace with the reason |
| 7 | Admin & polish | A1, A2, A3, A7, O12 · config lifecycle with replay diff · time-travel control · onboarding tours · global search · Hindi + one regional language | Full demo script (§15 + §19) runs in 20 minutes with no dead ends; every clock is live |

Demo-mode essentials (§23.4):

- **Seed pack** per §18.5: 6 customers, 2 hospitals, 2 garages, 1 agent with 30 renewals, 1 surveyor, 12 claims across every status, 3 fraud alerts, 1 catastrophe event, 90 days of notifications. Dates are seeded **relative to now**.
- **Mock adapters** for every rail in §23.3 with realistic latency and a failure toggle (e.g. "bank returns payment", "OCR low confidence").
- **Time-travel control** in A8 to advance clocks so SLA breaches and escalations can be shown on demand.
- **Persona switcher** (demo only, disabled in production builds) to jump between customer, hospital, processor and admin views.

---

## 9. Production track: phases

Follow §16.1. What changes from the demo:

| Area | Demo | Production |
| --- | --- | --- |
| Workflow | In-process timers | Temporal workflows for claim sagas, renewal T-90 cadence, regulatory clocks |
| Events | In-memory bus | Kafka with outbox pattern |
| Integrations | Mock adapters | Real adapters behind the same interfaces (§11, §23.3) |
| Identity | Seeded users | Keycloak/SSO, FIDO2 for staff, passkeys/OTP for customers, device binding |
| Authorisation | Code checks | Cerbos/OPA policy service, quarterly access certification |
| Documents | Mock extraction | Document AI behind extraction gateway, ClamAV + CDR, object lock |
| Models | Fixed scores | MLflow registry, shadow mode, champion-challenger, drift and fairness monitoring, kill switches (§10.2) |
| Security | Basic | §12 in full: WAF, rate limits, secrets in Vault/HSM, VAPT, SOC monitoring, 6-hour incident reporting runbook |
| Compliance | Labels | Regulatory clock engine re-verified against primary IRDAI circulars (§12.1, §24 caveat) |

---

## 10. Non-negotiable rules for every pull request

1. **Automation never rejects or reduces a claim.** Code paths that set `Rejected` or create a deduction must require a human actor with the right authority (§5.4, §10).
2. **No status writes outside the state machine.** No `UPDATE claims SET status = …` anywhere else.
3. **No editing money.** Amounts change only by posting ledger entries.
4. **Maker ≠ checker** for payments, payee changes, rule/threshold changes and rejections — enforced server-side, tested.
5. **Every decision records why:** rule or model ID + version, inputs, and the person if any.
6. **Every personal-data read of medical, ID or bank fields is logged**; masked by default.
7. **Partners see only assigned records**, and lose access after closure + N days.
8. **No card data in the portal** — hosted payment fields only (§12.3).
9. **LLM output is advisory and grounded** — never the source of an amount or a decision; prompt-injection and PII filters on every call (§10.2).
10. **Accessibility AA and two languages** on every customer page before it counts as done.

---

## 11. Testing strategy

- **Golden-file tests** for the calculation engine: every sub-limit, co-pay, depreciation, deductible and room-rent proportionate case with expected payable and deduction lines.
- **State-machine tests:** every allowed transition succeeds with the right role; every disallowed one fails.
- **Policy tests:** one per "must not be able to" in §5.2.
- **Journey tests (Playwright):** §19.1–§19.4 as multi-browser scripts — customer, partner and ops sessions acting on the same claim.
- **Replay harness:** run historical (or seeded) claims through a draft rule set and diff outcomes before publishing (§22.2).
- **Regulatory clock tests:** time-travel to each deadline in §12.1 and assert escalation, notification and interest calculation.
- **Security:** OWASP ASVS L2 checklist, API Top 10 tests, LLM Top 10 red-team prompts, dependency and container scanning in CI.

---

## 12. Before you start coding: settle these with the client

The ten open questions in [§17](requirements/17-assumptions-and-open-questions.md) — especially lines of business at launch, TPA vs in-house adjudication, the core system's integration surface, the delegation-of-authority matrix, and baselines for the success metrics in §16.2. The demo track can start on assumptions; production cannot.

Also re-verify every regulatory deadline in §12.1 against the primary IRDAI, RBI and DPDP texts before coding them into the clock engine — the research could only reach secondary summaries (see §24).
