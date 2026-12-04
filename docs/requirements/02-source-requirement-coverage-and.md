[← 1. Executive summary](01-executive-summary.md) · [Index](../README.md) · [3. Market research: what exists today →](03-market-research-what-exists.md)

# 2. Source requirement coverage and gap analysis

All 25 use cases in the client's initial requirement are retained and expanded here; the review also found 24 gaps that this document closes. The source describes the happy path and the technology, but not who uses the system, what happens when things go wrong, or how money and data are protected.

## 2.1 Coverage map

Every source use case has an ID used throughout this document. "Specified in" points to the section that carries the detailed requirement.

| ID | Source use case | Specified in | What this document adds |
| --- | --- | --- | --- |
| CLM-01 | Digital First Notice of Loss | 6.1 | Guided, line-specific intake; assisted and offline channels; duplicate check; instant coverage preview |
| CLM-02 | Automated document intake | 6.2 | Per-document checklist, confidence scores, tamper checks, DigiLocker and hospital/garage direct upload |
| CLM-03 | Document validation | 6.3 | One consolidated query instead of repeated requests; deadline timers; cross-document consistency rules |
| CLM-04 | Policy and coverage validation | 6.4 | Waiting periods, sub-limits, deductibles, exclusions and co-pay computed and shown to the customer in plain words |
| CLM-05 | AI-based claim triage | 6.5 | Four explicit lanes with routing rules, skills-based assignment, and re-triage when facts change |
| CLM-06 | Straight-through claims | 6.6 | Eligibility rule set, amount caps, random audit sampling, kill switch, "approve-only" automation |
| CLM-07 | Fraud detection | 6.7 | Red-flag library, network analysis, investigation case management, feedback loop to the model |
| CLM-08 | Motor damage assessment | 6.8 | Guided photo/video capture, part-level estimate, garage estimate comparison, surveyor escalation, total-loss path |
| CLM-09 | Health claim adjudication | 6.9 | Cashless pre-authorisation, enhancement, discharge and reimbursement flows; line-item bill adjudication; medical officer review |
| CLM-10 | Automated settlement | 6.10 | Bank verification, maker-checker, payout controls, failed-payment handling, settlement letter with deduction reasons |
| CLM-11 | Claim-status assistant | 6.11 | Grounded answers only; hand-off to a human; same assistant in app, web and WhatsApp; staff copilot |
| CLM-12 | Claims analytics | 6.12 | KPI definitions, regulatory turnaround tracking, leakage and bottleneck views, role-specific dashboards |
| REN-01 | Renewal propensity scoring | 7.1 | Feature list, score bands, refresh cadence, uplift measurement against a control group |
| REN-02 | Automated renewal segmentation | 7.2 | Segment matrix (value × lapse risk) with a default treatment per cell |
| REN-03 | Personalised renewal communication | 7.3 | Cadence, consent and quiet hours, language, channel fallback, template governance |
| REN-04 | Next-best-action | 7.4 | Action catalogue, eligibility rules, offer guardrails, explanation shown to agents |
| REN-05 | Dynamic renewal quotation | 7.5 | Premium-change explanation, no-claim bonus, loading rules, quote validity and versioning |
| REN-06 | Pre-filled renewal journey | 7.6 | Change detection (members, vehicle, address), re-declaration, mid-journey save |
| REN-07 | One-click renewal | 7.7 | Payment options, auto-renew mandates, failure recovery, payment-to-issuance reconciliation |
| REN-08 | Agent prioritisation | 7.8 | Ranked worklist with reason and suggested script; disposition capture; lead locking |
| REN-09 | Automated follow-up | 7.9 | Behaviour triggers (opened, abandoned, payment failed), grace-period and lapse journeys |
| REN-10 | Cross-sell / upsell | 7.10 | Suitability rules, coverage-gap insight from claims, opt-out and frequency caps |
| REN-11 | Policy issuance | 7.11 | Instant schedule and tax certificate, e-Insurance Account push, endorsement at renewal |
| REN-12 | Renewal analytics | 7.12 | Funnel definitions, cohort retention, lapse reasons, campaign and agent performance |
| C2R-01 | Claims-to-Renewal intelligence | 8 | Signal catalogue, retention risk score, playbooks, service-recovery workflow, closed-loop measurement |

## 2.2 Gaps found in the source requirement

| # | Gap | Why it matters | Closed in |
| --- | --- | --- | --- |
| 1 | No user roles or permission model. Only "customer", "operations", "assessor" and "agent" are mentioned. | Screens, approvals and data access cannot be designed without knowing who does what. | 5 |
| 2 | Partners are missing: hospitals, TPAs, garages, surveyors and investigators. | They supply most claim documents and cause most delays. | 5, 6 |
| 3 | Lines of business are not scoped. Cashless versus reimbursement and own-damage versus third-party follow different paths. | One generic claim flow will fit none of them. | 6.8, 6.9 |
| 4 | Only the happy path is described. Rejection, partial settlement, appeal, reopening and withdrawal are absent. | Most complaints and regulatory exposure sit in these paths. | 6.13, 9 |
| 5 | No missing-document loop design. | "Follow up for missing documents" is the largest cause of delay in the current state. | 6.3 |
| 6 | No financial controls: reserves, authority limits, maker-checker, recoveries. | The system pays out money. Without limits it is an open cheque book. | 6.10, 12 |
| 7 | No security requirements. | Health and financial data plus payouts make this a prime fraud and breach target. | 12 |
| 8 | No regulatory requirements: turnaround times, consent, grievance, record keeping. | Non-compliance carries penalties and can block go-live. | 12, 13 |
| 9 | AI is named but not governed: thresholds, human review, explanations, overrides, monitoring. | An unexplained automated denial is a legal and reputational risk. | 10 |
| 10 | No data model, status model or audit rules. | Developers need entities, states and who may change them. | 9 |
| 11 | No exception handling: low OCR confidence, payment failure, bank mismatch, system outage. | Automation fails on real documents every day; the fallback must be designed. | 6, 7, 13 |
| 12 | Integrations are generic ("core insurance APIs"). | Effort and risk sit in the specific systems: policy admin, payments, TPA, registries. | 11 |
| 13 | Renewal edge cases absent: grace period, lapse, reinstatement, break-in inspection, portability, no-claim bonus. | These decide whether a late customer is saved or lost. | 7.9, 7.13 |
| 14 | No auto-renew or mandate handling. | "One-click" still needs a click; a mandate needs none. | 7.7 |
| 15 | No premium-change explanation. | Unexplained price rises are a leading reason customers leave at renewal. | 7.5 |
| 16 | No consent, language or channel-preference handling. | Reminders without consent breach telecom and privacy rules; English-only excludes many users. | 7.3, 12 |
| 17 | No assisted journeys: elderly users, nominees, death claims, branch or call-centre help. | A portal that only works for confident smartphone users pushes the rest back to paper. | 5, 6.1 |
| 18 | No grievance or escalation path. | Regulators require one; it is also the earliest churn signal. | 6.13, 8 |
| 19 | No network or vendor management: empanelment, rate cards, performance. | Garage and hospital pricing drives claim cost and fraud. | 6.14 |
| 20 | No admin or configuration layer. | Rules, thresholds and templates change monthly; they cannot need a code release. | 5, 10 |
| 21 | No non-functional requirements: scale, uptime, surge after a flood or cyclone, accessibility. | Claim volume spikes exactly when customers are most distressed. | 13 |
| 22 | Business impact is stated but not measured. No baseline or target. | Success cannot be proven or paid for. | 16 |
| 23 | Claims-to-renewal is one example, not a feature. | The differentiating idea has no signals, actions or measurement defined. | 8 |
| 24 | No rollout, migration or coexistence plan with existing systems. | Open claims and in-flight renewals must carry over on day one. | 16 |

---

[← 1. Executive summary](01-executive-summary.md) · [Index](../README.md) · [3. Market research: what exists today →](03-market-research-what-exists.md)
