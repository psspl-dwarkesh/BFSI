# Gap analysis: Casefile codebase vs the insurance portal requirements

Date: 4 December 2026. Compares the repository at commit `568847f` against the requirement pack in this folder ([README](README.md), [BUILD_GUIDE](BUILD_GUIDE.md), sections [1–24](requirements/), [research notes](research-notes/)).

## 1. What exists today

The repository holds **Casefile**, a lending-intake demo. Its docs are archived in [archive/casefile](archive/casefile/).

| Area | What works today | Reusable for the insurance portal? |
| --- | --- | --- |
| Framework | Next.js 16.5 App Router, React 19.3, TypeScript strict, Zod, ESLint | Yes, kept |
| Hosting | Vercel project, GitHub CI, hosted-migration workflow | Yes, kept |
| Database | Hosted Supabase Postgres 17, checked migration runner with checksums, embedded-Postgres tests | Runner and test harness kept. The `casefile` schema is retired and left untouched in the hosted DB |
| Identity | Supabase Auth email + password, HTTP-only SSR cookies, proxy session refresh | Kept for identity. Roles and attributes move to the new `insure` schema |
| Domain | Lending case intake: draft → submit → claim → evidence → assessment → decision. Five roles: intake, analyst, approver, auditor, admin | **No.** Nothing in the lending domain maps to claims, renewals, partners or payments |
| UI | Emerald/slate tokens, marketing site, workspace shell, CSV exports, audit list | Patterns only. Replaced by the section 21 tokens (navy plus four portal accents, light and dark) |
| Security | Security headers, CSP, idempotency receipts, optimistic versions, append-only case events | Patterns kept and extended: hash-chained audit, maker-checker, masking with logged reveal |

## 2. Gap by requirement area

Every row was a **gap** at the start, because no insurance behaviour existed. The last column says where the build closes it. [IMPLEMENTATION-STATUS](IMPLEMENTATION-STATUS.md) reports what actually shipped.

| Requirement | Section | Gap at start | Build target |
| --- | --- | --- | --- |
| Four front doors with separate accents | 5.1, 21 | One lending workspace | `/c` customer, `/p` partner, `/ops` workbench, `/admin` console, each with its own `data-portal` theme |
| 30 role codes with attributes (line, region, authority, partner, conflicts) | 5.2–5.4, BUILD §5 | 5 lending roles | `insure.users` plus `role_assignments`, ABAC policy module, one test per "must not" |
| Claim intake (FNOL), emergency, catastrophe, assisted, third party, duplicates, late intimation | 6.1 | None | C4 wizard, `/report` public form, duplicate linking, catastrophe tag |
| Document intake with per-field confidence, versioning, hash receipt | 6.2 | Text-only evidence revisions | Binary upload (compressed on device), SHA-256 receipt, mock extraction with per-field confidence, scan |
| One consolidated query, pause clock, second-query approval, close awaiting documents | 6.3 | Single "request replacement" | Query rounds, thread, supervisor gate, scheduler reminders on days 1, 3 and 7 |
| Coverage sheet (pass/fail/refer + clause) | 6.4 | None | Versioned rule engine for health and motor |
| Triage lanes, STP, kill switches, shadow mode | 6.5–6.6, 10 | None | Rules-plus-score triage, STP gate with caps, sampling and kill switches |
| Fraud layers, alerts, investigations | 6.7 | None | Five-layer scoring, alert disposition, investigation cases, provider risk |
| Motor assessment, garage estimate comparison, supplementary, total loss | 6.8 | None | AI estimate (mock), line variance, tolerance auto-authorise, depreciation tables |
| Health cashless (1h/3h clocks), enhancement, discharge, reimbursement | 6.9 | None | Pre-auth desk, medical officer queue, line-level bill adjudication with room-rent proportionate deduction |
| Settlement, payee verification, maker-checker, ledger, delay interest, reconciliation | 6.10, 12.3 | None | Append-only paise ledger, payee name match plus cooling-off, payment batches, failure queue, interest |
| Assistant (grounded) and staff copilot | 6.11, 10.2 | None | Grounded assistant with hand-off. Claude API when a key is configured, otherwise a deterministic grounded responder |
| Claims analytics and bottleneck view | 6.12 | Lending stage report | O12 dashboards and a public service dashboard |
| Rejection via committee, partial, appeal, dispute, grievance, reopen, withdraw | 6.13 | Approve or decline only | Recommendation → manager review → three-member committee decision with minutes; per-line dispute; grievance ladder |
| Network and partner management | 6.14 | None | A6 empanelment, rate cards, suspension with customer notices |
| Renewal: propensity, segments, cadence, NBA, quote explainer, pre-filled journey, one-click, mandates, agent worklist, follow-ups, cross-sell, issuance, grace/lapse/reinstatement/porting | 7 | None | Renewal state machine, quote versions with line-by-line explainer and senior cap, mock UPI AutoPay mandate with 24h pre-debit notice, agent ranking |
| Claims-to-renewal intelligence | 8 | None | Signal catalogue, red/amber/green playbooks, retention workspace, control group |
| Records, CRUD rules, state machines | 9 | Three-stage case | Transition tables enforced by DB triggers. No direct status writes. Void instead of delete |
| AI governance, model registry, thresholds as config | 10, 22 | None | Config lifecycle draft → tested → approved → scheduled → live → retired, with replay diff and four-eyes |
| Integrations | 11, 23.3 | None | Adapter interfaces with mock implementations and failure toggles |
| Security and regulatory clocks | 12 | Basic headers | SLA engine with escalation, masking and reveal log, break-glass, hash-chained audit |
| Non-functional: languages, accessibility, offline draft | 13 | English only | English and Hindi on customer pages, save-and-resume drafts, keyboard workbench |
| Page inventory C1–C18, P1–P11, O1–O12, A1–A8 | 18 | 0 of 49 | All 49 pages behind real navigation |
| Demo data pack, time travel, persona switcher | 18.5, BUILD §8 | 4 lending cases | Seed relative to now, A8 time travel, persona switcher in demo mode only |

## 3. Research-note details that refine the sections

These came from the research notes and are built into the rules and seed data. Every figure is a placeholder to re-verify against the primary circulars (section 24).

- Health grace is 15 days for monthly premiums and 30 days otherwise. Moratorium starts after 60 months. The pre-existing disease wait is at most 3 years. Free-look is 30 days, with a refund within 7 days.
- Health repudiation needs a three-member Claims Review Committee. Members and minutes are stored.
- A motor survey is mandatory only above ₹50,000. The 24-hour surveyor clock applies only then.
- Delay interest is bank rate + 2%, accruing from the intimation date.
- Grievances follow acknowledge → information request within 7 days → final letter within 14 days → auto-close after 56 days. The ladder runs GRO → Bima Bharosa → Ombudsman (ceiling ₹50 lakh).
- E-mandates for premiums allow auto-debit up to ₹1,00,000 without an extra factor. Pre-debit notice is due at least 24 hours ahead.
- GST is 0% on individual health from 22 Sep 2025, 18% on group health and motor.
- Motor rules: NCB slabs 20/25/35/45/50%; parts depreciation by material and vehicle age; compulsory deductible.
- Health room-rent limits: room 1% and ICU 2% of sum insured per day.
- Portability: the old insurer sends data within 72 hours; the new insurer must decide within 5 days.

## 4. Decisions taken for the demo track

- **One Next.js app** with the BUILD_GUIDE module boundaries as folders (`src/server/domain/*`). BUILD_GUIDE §3 allows this for the demo track.
- **Postgres is the event stream**: `insure.domain_events` is the outbox. Portals poll it (the section 23.1 polling fallback), so a change in one portal appears in the others.
- **Mock adapters** stand behind every external rail (payments, payouts, OCR, KYC, VAHAN, IIB, messaging, LLM). Failure toggles are in A8.
- **Synthetic data only.** The demo insurer is fictional and every screen carries a sample label.
