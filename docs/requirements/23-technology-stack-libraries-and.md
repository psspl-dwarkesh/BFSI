[← 22. The admin user and control console, in depth](22-the-admin-user-and.md) · [Index](../README.md) · [24. Sources and method →](24-sources-and-method.md)

# 23. Technology stack, libraries and build concepts

A reference stack, chosen for team availability in India, managed-service maturity and fit to the requirements above. Each row names a primary pick and a credible alternative; the architecture does not depend on any single vendor. Treat picks as defaults to confirm against the client's estate and group standards.

## 23.1 Frontend

| Concern | Pick | Alternative | Why |
| --- | --- | --- | --- |
| Web framework | React + TypeScript on Next.js | Angular | One skill set across all four front doors; server rendering for the customer web's low-end-device performance |
| Component base | shadcn/ui + Radix primitives themed by the section 21 tokens | Ant Design (strong tables for the workbench) | Token-first theming gives the four-accent system and white-labelling cheaply |
| State/data | TanStack Query + lightweight store (Zustand) | Redux Toolkit | Server-cache model fits an event-updated UI |
| Real-time | WebSocket/SSE client over the event stream | Polling fallback | The section 19 "ripple" effect |
| Forms/validation | React Hook Form + Zod schemas shared with the API | — | One validation source for C4's adaptive wizard |
| Tables/grids | TanStack Table (+ AG Grid where editing is heavy, O3) | — | Line-item adjudication needs spreadsheet-grade editing |
| Charts | Apache ECharts | Recharts | Dashboards 6.12/7.12 at volume |
| i18n | i18next with ICU messages; Noto fonts | — | Regional languages incl. plural/number rules |
| Mobile app | React Native (shared TS, native camera/biometrics modules) | Flutter | Guided capture, passkeys, offline drafts |
| Camera/upload | Native capture + on-device compression; resumable uploads (tus protocol) | — | 6.2's low-bandwidth and provenance needs |
| Accessibility | Radix semantics + axe-core in CI; screen-reader test scripts | — | Section 13 and the 2025 Supreme Court directions |

## 23.2 Backend and platform

| Concern | Pick | Alternative | Why |
| --- | --- | --- | --- |
| Services | Java Spring Boot (money paths) + Node.js NestJS (experience APIs) | All-Java | Spring's maturity for transactional money code; Node speed for BFFs |
| API style | REST + OpenAPI per front door (BFF pattern); internal gRPC | GraphQL for the workbench | Partner APIs need plain, versioned REST (11) |
| Workflow engine | Temporal (long-running claim sagas, timers, retries) | Camunda 8 (where BPMN visibility for business is wanted) | 90-day renewals and 15-day survey clocks are durable timers, not cron |
| Rules engine | GoRules/ZEN or Drools, rules authored as decision tables in A2 | OPA for access policy specifically | Versioned, testable, business-editable rules (10.3) |
| Authorisation | Cerbos or OPA sidecar evaluating role + attributes per request | Casbin | The RBAC+ABAC model of 5.3 as policy-as-code |
| Identity | Keycloak (staff/partner SSO, OIDC, FIDO2) + customer auth service | Auth0/Okta | Passkeys, step-up, device binding (12.2) |
| Events | Kafka (outbox pattern from each service) | NATS | The one event stream of 19.5; feeds analytics and C2R signals |
| Datastores | PostgreSQL (system of engagement), S3-compatible object store with Object Lock for documents/audit WORM, Redis cache, OpenSearch for search/logs | — | 9.1's never-overwrite and 12.2's tamper-evident logs |
| Money integrity | Double-entry ledger tables + event sourcing on financial transactions; idempotency keys end-to-end | A ledger service | 6.10 and 12.3 |
| Documents/OCR | Azure AI Document Intelligence (client's stated direction) behind an extraction-gateway abstraction; per-field confidence contract | Google Document AI / AWS Textract | 3.5's benchmark caution — the gateway lets engines be swapped and A/B'd |
| Virus/CDR | ClamAV + content-disarm for office/PDF | Commercial CDR | 12.2 file-upload controls |
| ML platform | Python, XGBoost/LightGBM + scikit-learn; MLflow registry; Feast feature store; FastAPI serving; Evidently drift monitoring | SageMaker/Vertex managed | 10.1's scoring models with 10.2's monitoring |
| Fraud graph | Neo4j or TigerGraph for network analytics | PostgreSQL + pgRouting at small scale | 6.7 layer 3 |
| GenAI assistant | Claude API (claude-sonnet-5-5 for the assistant/copilot; claude-haiku-5-5 for classification), RAG over policy wording + claim record via pgvector; guardrail layer (PII redaction, injection filters, grounding checks, refusal rules) | Self-hosted model where data residency demands | 6.11 and 10.2's LLM guardrails; models via an India-region endpoint |
| Observability | OpenTelemetry → Grafana/Tempo/Loki + Prometheus; business SLAs as first-class metrics | Datadog | 13's tracing and the SLA engine share instrumentation |
| Infra | Kubernetes on an India-region, MeitY-empanelled cloud; IaC with Terraform; blue-green deploys; secrets in Vault/KMS+HSM | — | 12.1 residency, 13 DR |

## 23.3 Integration picks (India rails)

| Rail | Pick | Notes |
| --- | --- | --- |
| Payments in | RBI-authorised aggregator (Razorpay / Cashfree / PayU): hosted fields, UPI, UPI AutoPay mandates, Bima-ASBA one-time mandate | Portal stays out of PCI card scope (12.3) |
| Payouts | Bank/aggregator payout APIs with beneficiary name validation + test-credit verification (Cashfree Payouts, bank H2H) | Idempotent instruction IDs; webhook status |
| KYC/identity | CKYC fetch, Aadhaar e-KYC/offline XML, video-KYC vendor (HyperVerge/Signzy class), DigiLocker pull/push | Accessibility alternatives per the 2025 SC directions |
| Health rail | NHCX/FHIR gateway (HL7 FHIR R4 claim profiles) + ABHA linking, with portal/email fallback during transition | 11's dual-rail rule |
| Vehicle | VAHAN/Sarathi lookups via authorised providers | RC, financier interest, licence validity |
| Registry/fraud | IIB feeds (claims history, blacklists) per the 2025 fraud framework | Batch + alert ingestion |
| Messaging | WhatsApp Business Platform via a BSP (Gupshup/Karix class), DLT-registered SMS (MSG91/Kaleyra class), email (SES/SendGrid), 1600-series voice via cloud telephony (Exotel/Ozonetel class) | Consent ledger decides channel; templates from A4 |
| e-Policy | Insurance repository/e-Insurance Account push; signed PDFs (PKI, eSign) | QR-verifiable policy documents (counters the forged-policy problem in 4.1) |

## 23.4 Concepts the build must respect

- **Event-driven core:** every state change is an event on the stream (outbox pattern, exactly-once consumers); portals subscribe, analytics consumes, the audit trail is a projection — the same facts everywhere (19.5).
- **Saga over distributed transaction:** claim settlement (approve → verify payee → instruct → confirm → close) is a Temporal saga with compensation steps; no two-phase commits across core, bank and ledger.
- **CQRS where it pays:** write models guard invariants (authority, status transitions); read models serve the 360 screens and dashboards without locking the writers.
- **Versioned everything:** rules, thresholds, templates, models and policy wordings are immutable versions; a decision stores the version IDs that produced it (22.2).
- **Contract-first APIs:** OpenAPI specs are the deliverable partner integrators get; consumer-driven contract tests keep TPA/hospital integrations honest.
- **Privacy by construction:** personal fields are tagged in schemas; masking, retention and export controls derive from tags, not per-screen code (5.3, 12.1).
- **Testability of money:** golden-file tests for the calculation engine (every tariff, sub-limit, depreciation case); replay harness that re-runs historical claims against a draft rule set (22.2's diff report).
- **Demo mode as a first-class environment:** seeded data pack (18.5), mock adapters for every external rail with realistic latencies and failure toggles, and a time-travel control to move clocks — the demo shows SLA breaches and escalations without waiting an hour.

## 23.5 Build-vs-buy line

Buy (or reuse): identity, payments, OCR, messaging, video-KYC, virus scanning, observability. Build: the claim/renewal workflow, coverage sheet and calculation engines, adjudication UI, partner portals, C2R intelligence, control console — they are the product. Evaluate: fraud scoring (vendor models from section 3 accelerate cold start; keep the feedback loop and thresholds in-house so the capability compounds).

---

[← 22. The admin user and control console, in depth](22-the-admin-user-and.md) · [Index](../README.md) · [24. Sources and method →](24-sources-and-method.md)
