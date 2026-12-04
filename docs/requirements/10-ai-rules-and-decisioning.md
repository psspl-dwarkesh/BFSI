[← 9. Core records and how create, read, update and delete work](09-core-records-and-how.md) · [Index](../README.md) · [11. Integrations →](11-integrations.md)

# 10. AI, rules and decisioning governance

One principle governs every automated decision: **automation may say yes, assist on maybe, and never say no.** Rules and calculation engines decide amounts; machine-learning models score and rank; language models extract, summarise and explain. Every automated decision is logged, explainable and reversible by a person.

## 10.1 Decision inventory

| Decision | Engine | Automation allowed | Human role |
| --- | --- | --- | --- |
| Coverage pass/fail/refer | Rules (versioned with policy wording) | Pass and refer | Processor resolves refers; a fail is only a recommendation |
| Payable amount | Deterministic calculation (tariffs, sub-limits, depreciation, deductibles) | Yes, always shown line by line | Processor confirms flagged lines |
| Document extraction | OCR / document AI with per-field confidence | Accept above threshold | Verify medium confidence; key in low confidence |
| Triage lane | ML score plus rules | Yes (lane choice, never outcome) | Manager can move lanes with reason |
| STP approval | Rules gate over all signals | Yes, within caps (6.6) | Random-sample audit |
| Fraud score | ML, anomaly, network models | Flag only | Investigator decides; outcome feeds back |
| Damage estimate | Computer vision | Advisory estimate | Assessor or surveyor owns the figure of record |
| Rejection or reduction | — | Never automated | Processor recommends, manager reviews, committee decides |
| Renewal propensity / retention risk | ML | Yes (score and reasons) | Specialists act on playbooks |
| Offer selection | Rules guardrails + model ranking | Yes, within filed limits | Specialist applies; exceptions approved |
| Customer and staff assistant | LLM grounded in claim data and policy wording | Answers and drafts only | Humans approve anything outbound; no verdicts |

## 10.2 Governance requirements

- **Model inventory.** Every model has an owner, purpose, version, training-data description, validation report and approval record before production use.
- **Thresholds are configuration.** Confidence cut-offs, STP caps, fraud bands and triage boundaries are set in the control console with four-eyes approval and an effective date, never hard-coded.
- **Shadow mode first.** New models and rule sets run silently against live traffic; their would-be decisions are compared with human decisions before activation.
- **Champion-challenger.** A challenger model can run on a sample; promotion requires documented performance review.
- **Monitoring.** Dashboards track STP rate, override rate, appeal and overturn rate per model version, extraction accuracy, fraud false-positive rate, and input drift. Alert thresholds page the model owner.
- **Fairness.** Protected attributes (religion, caste, gender where not actuarially filed) are excluded as model inputs; outcome parity across age bands, regions and genders is tested quarterly and reported to compliance.
- **Explainability.** Every score shown to staff carries its top reasons in plain words. Every automated approval stores the rule or model version and inputs used, reproducible on demand.
- **Human accountability for adverse outcomes.** A rejection or reduction letter names its human decision-maker. Reviewers see the AI recommendation, its evidence and its confidence, and must record their own rationale — a design that counters rubber-stamping.
- **LLM guardrails.** Assistants answer only from retrieved claim records and approved wording, with identity checks before personal data, PII redaction in logs, prompt-injection filtering, refusal of coverage verdicts, and a hallucination evaluation suite run on every model update.
- **Kill switches.** Each automated decision point can be suspended independently, instantly, by a claims manager, falling back to manual queues.
- **Audit.** Decision logs are retained for the regulatory period and are queryable by model, customer, period and outcome — ready for the AI governance expectations now forming (IRDAI AI working group, 2026; EU AI Act treats claims-adjacent risk scoring as high-risk).

## 10.3 The admin and configuration layer (closing gap 20)

The control console manages, without code releases: products and document checklists; coverage and medical rules; triage, STP and fraud thresholds; authority limits; communication templates and cadences; offer guardrails and budgets; partner rate cards; user roles; feature flags per channel; and holiday/catastrophe calendars. Every change is drafted, approved by a second person, effective-dated, and reversible.

---

[← 9. Core records and how create, read, update and delete work](09-core-records-and-how.md) · [Index](../README.md) · [11. Integrations →](11-integrations.md)
