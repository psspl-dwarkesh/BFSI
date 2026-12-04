[← 15. Case study: one customer, both journeys](15-case-study-one-customer.md) · [Index](../README.md) · [17. Assumptions and open questions for the client →](17-assumptions-and-open-questions.md)

# 16. Roadmap, MVP and success metrics

## 16.1 Phases

| Phase | Scope | Exit criteria |
| --- | --- | --- |
| 1. Foundation (MVP) | Customer claim intimation and tracking (health cashless + motor own-damage), document intake with extraction, coverage sheet, operations workbench with queues and authority limits, hospital and garage portals (submit and track), payments with maker-checker, renewal reminders with pre-filled journey and payment, audit and RBAC | All new claims of the two lines flow through the portal; one query per claim median; regulatory TATs tracked automatically |
| 2. Automation | Triage lanes, STP for the first candidates (6.6), fraud scoring layer 1–2, motor photo estimates, cashless auto-adjudication of tariff packages, assistant for status, propensity scoring and segmented campaigns, agent worklists | STP live with sampling audit; cashless median under 30 minutes; renewal funnel measured end to end |
| 3. Intelligence | Claims-to-renewal playbooks with control groups, network fraud analytics, next-best-action, auto-renew mandates, staff copilot, surveyor and investigator apps, public service dashboard | Measured retention uplift vs control; fraud hit-rate and false-positive reporting; dashboard published |
| 4. Extension | Third-party motor case tracking, group-policy HR portal, catastrophe mode drills, portability journeys, marketplace/exchange integrations as they mature | Per client priorities |

Each phase ships to a pilot region or product first, with the kill switches live from day one.

## 16.2 Success metrics (baseline at kickoff, target at each phase gate)

| Goal | Metric | Direction of proof |
| --- | --- | --- |
| Faster claims | Median intimation-to-decision and to-payment by line; % within regulatory TAT; discharge-approval distribution | Match Digit's published distribution, then beat it |
| Less effort | % claims with zero queries; % straight-through; staff minutes per claim | Query rate halves by phase 2 |
| Trust | Complaints per 1,000 claims; appeal overturn rate; post-claim satisfaction; % settlements with disputed deductions | Complaints fall while deduction visibility rises |
| Leakage | Audit-detected leakage; fraud savings net of false-positive cost | Report both, never savings alone |
| Retention | Renewal rate by count and premium vs control group; claimant vs non-claimant renewal gap | The gap narrows — the portal's defining number |
| Digital adoption | % claims intimated digitally; % renewals completed without human assistance; assistant containment with satisfaction | Rises without forcing: assisted channels stay |

## 16.3 Delivery guardrails

- Shadow mode before every automation step; thresholds raised gradually.
- A metrics baseline is captured before phase 1 go-live — the business case (gap 22) is proven against it, not asserted.
- Change management is budgeted explicitly: adjuster training, hospital-desk onboarding, agent enablement. Industry evidence says scaling fails on adoption, not models.

---

[← 15. Case study: one customer, both journeys](15-case-study-one-customer.md) · [Index](../README.md) · [17. Assumptions and open questions for the client →](17-assumptions-and-open-questions.md)
