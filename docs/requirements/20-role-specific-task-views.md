[← 19. Cross-portal journeys: who sees what, when](19-cross-portal-journeys-who.md) · [Index](../README.md) · [21. Design system, brand and the feel of security →](21-design-system-brand-and.md)

# 20. Role-specific task views: a day in each seat

Section 5 says what each role may do; this section says what the product puts in front of them each morning. Every role opens to a worklist ranked by deadline risk, never a blank search box, and every role's screen answers three questions: what must I do now, what is about to breach, and how am I doing.

| Role | Opens to | Core daily tasks in the portal | Numbers on their screen |
| --- | --- | --- | --- |
| Policyholder | Home dashboard (C2) | Track claim, answer the one query, renew, manage mandate | Promise clock, expected out-of-pocket, renewal countdown |
| Agent / POSP | Ranked renewal book (P7) | Call top-10 at-risk renewals, log outcomes, assist one claim filing, send payment links | Premium at stake, conversion this month, untouched-lead ageing |
| Hospital desk | Pre-auth queue (P2) | Submit pre-auths, answer queries, upload discharge bills, reconcile yesterday's payments | 1-hour/3-hour countdowns, pending queries, unpaid approved claims |
| Garage | Job cards (P5) | Enter estimates, raise supplementaries, upload delivery proof, submit invoices | Estimate variance vs AI, approval waits, payment pipeline |
| Surveyor | Assignment list (P9) | Accept with conflict check, schedule inspections, file reports before the 15-day mark | Days left per report, assessed vs claimed history |
| Contact-centre agent | Caller 360 (O2 read + assisted actions) | Register claims for callers, re-send links, update contacts after verification, log call reasons | First-call resolution, calls deflected by assistant |
| Claims processor | My queue (O1) | Clear confidence-flagged fields, build deductions with clauses, send the one consolidated query, recommend decisions within L1 | Items by SLA colour, query rate, audit errors |
| Medical officer | Pre-auth countdown queue (O7) | Decide non-standard pre-auths and enhancements, review medical-necessity flags | Minutes to breach, decisions per day, overturn rate |
| Motor assessor | Variance queue (O3) | Review estimate deltas outside tolerance, approve repairs or declare total loss | Variance distribution, supplementary rate per garage |
| Fraud investigator | Alert triage (O6) | Disposition every alert, run network graph, manage field tasks, close cases with outcome labels | Hit rate, false-positive rate, case ageing |
| Claims manager | Bottleneck board (O12) | Approve above-limit items, reassign stuck work, review override log, sample STP audits, pull the kill switch if needed | SLA heat map, STP rate, team workload, appeals overturned |
| Finance officer | Payment operations (O8) | Release batches, work failed payments, clear reconciliation breaks, chase recoveries | Unreconciled value, suspense ageing, interest paid for delay |
| Retention specialist | Red-list (O9) | Same-day calls to red-class customers, fix the service issue first, apply guardrailed offers, log outcomes | Saves vs control, time-to-first-contact, offer cost |
| Renewal operations | Campaign monitor (O10) | Fix quote/issuance exceptions, tune cadences, watch funnel drops | Funnel conversion by segment, channel response |
| Grievance officer | Complaint queue (O11) | Investigate, resolve within 14 days, tag root causes, prepare ombudsman notes | Days left per case, repeat-complaint rate |
| Underwriter | Referral queue | Decide loadings, sum-insured increases, break-in approvals | Referral ageing, acceptance mix |
| Rules configurator | Rules studio (A2/A3) | Draft rule changes, run shadow tests, submit for second approval, schedule effective dates | Shadow vs live decision diffs |
| Model owner | Model registry (A5) | Review drift and fairness reports, promote challengers, investigate override spikes | Accuracy, drift alerts, overturn by model version |
| Compliance / audit | Audit explorer (A7) | Sample decisions, verify committee minutes exist for rejections, run who-saw-what reviews, export regulator returns | Breach counts, FMR-1 readiness, access-review backlog |
| System admin | User admin (A1) + ops health (A8) | Provision joiners, run quarterly access certification, watch integration health, respond to incidents | Orphan accounts, failed jobs, incident clock |

**Design rule:** a role's first screen is its job. If a user must navigate to find work, the workbench has failed; if a screen shows data the role's job does not need, the permission model has failed.

---

[← 19. Cross-portal journeys: who sees what, when](19-cross-portal-journeys-who.md) · [Index](../README.md) · [21. Design system, brand and the feel of security →](21-design-system-brand-and.md)
