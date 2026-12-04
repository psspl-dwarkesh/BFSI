[← 18. Page-by-page portal blueprint (demo scope)](18-page-by-page-portal.md) · [Index](../README.md) · [20. Role-specific task views: a day in each seat →](20-role-specific-task-views.md)

# 19. Cross-portal journeys: who sees what, when

The product's feel of "one system" comes from every actor watching the same record change in real time. These sequences are the demo scripts: run each with four browser windows open (customer, partner, operations, admin) and the audience sees one event ripple across all of them.

## 19.1 Cashless health claim (emergency)

| Step | Actor → portal | Action | What everyone else sees, instantly |
| --- | --- | --- | --- |
| 1 | Customer → C4 emergency mode | Taps Emergency, shares location, shows e-card at desk | Ops: intimation appears in intake queue with "emergency" tag |
| 2 | Hospital desk → P2 | Submits pre-authorisation with codes and estimate | Customer C5: "pre-auth requested, decision due in 1:00:00" countdown starts; Ops O7: request lands in medical queue with 45-min escalation timer |
| 3 | System | Rules approve the standard package | Hospital P2: approval record with amount; Customer C5: "approved ₹X, your estimated share ₹Y"; Ops O2: coverage sheet versioned |
| 4 | Hospital → P2 enhancement tab | Requests enhancement mid-stay | Medical officer O7: new item with reasons highlighted; Customer C5: "enhancement under review" |
| 5 | Medical officer → O7 | Approves with note | Hospital and customer both see the raised limit and who decided |
| 6 | Hospital → P3 | Uploads final bill at discharge | Customer C5: 3-hour discharge clock visible; Ops O3: line-level adjudication grid pre-filled |
| 7 | System + processor → O3 | Confirms flagged lines, issues final authorisation | Hospital P3: binding approval PDF; Customer C8: settlement sheet with each deduction's clause |
| 8 | Finance → O8 | Payment batch releases (maker-checker) | Hospital P4: payment advice with date and reference; Admin A7: full audit trail queryable |
| 9 | Customer → C8 | Disputes one deducted line | Ops: dispute routes to a reviewer who was not the decider; retention signal logged (section 8) |

## 19.2 Motor claim at a network garage

| Step | Actor → portal | Action | Ripple |
| --- | --- | --- | --- |
| 1 | Customer → C4 | Guided photo capture at the kerb | AI estimate drafts; Ops O2 shows triage lane decision with reasons |
| 2 | Customer → C9 | Picks network garage | Garage P5: job card appears with photos and AI estimate |
| 3 | Garage → P5 | Enters its estimate | System compares per line; within tolerance → auto-authorised; Ops sees variance report |
| 4 | Garage → P5 | Supplementary for hidden damage | Assessor O2/O3 reviews only the delta; customer C5 sees "supplementary under review", revised ready-date |
| 5 | Garage → P6 | Final invoice + delivery photos | Customer C5: confirm-delivery prompt; deductible shown |
| 6 | Customer → C5 | Confirms delivery, pays deductible at garage | Finance O8 pays garage; customer sees only their share; agent P7 sees the claim closed clean on their customer |
| 7 | System | Claim closed with satisfaction pulse | Renewal engine: green-class treatment queued for expiry (section 8.2) |

## 19.3 Renewal with agent assist

| Step | Actor → portal | Action | Ripple |
| --- | --- | --- | --- |
| 1 | System | 60-day reminder, link to pre-filled journey | Agent P7: customer appears in worklist ranked with reason "premium +28%, claim this year" |
| 2 | Agent → P7 | Calls via masked number, logs "price objection" | Retention engine swaps next reminder for the premium-explainer variant |
| 3 | Customer → C11 | Opens "why your premium changed", picks higher deductible | Quote re-versions; agent sees the customer's cart state (no card data) |
| 4 | Customer → C10 | Pays by UPI; opts into mandate | Policy issues in seconds; agent P7 row flips to "renewed"; commission accrues; admin A7 logs the mandate consent artefact |
| 5 | System | Pushes policy to e-Insurance Account and WhatsApp | Customer C3 shows the new period; next year's pre-debit notice scheduled |

## 19.4 Fraud alert without hurting the honest customer

| Step | Actor → portal | Action | Ripple |
| --- | --- | --- | --- |
| 1 | System | Duplicate-photo hash hits on a garage's claim | Ops O6: alert with evidence pair; customer C5 still shows neutral "verification in progress", clock paused with reason |
| 2 | Investigator → O6 | Opens case, assigns field visit | Field user P10 gets the brief; garage sees nothing unusual |
| 3 | Investigator → O6 | Confirms reused photos, marks provider-side fraud | Claims manager decides claim on the customer's genuine evidence; garage risk score rises; network admin A6 starts suspension workflow |
| 4 | Admin → A6 | Suspends garage | Customer-facing network finder C9 flags it; open claims at that garage get proactive re-routing messages |

## 19.5 Cross-cutting rules for every journey

- **One event stream.** Every step above is one event consumed by all four portals; no portal polls another.
- **Same clock everywhere.** The countdown a customer sees is the same timer that escalates in operations and reports to the regulator.
- **Visibility is scoped, never forked.** The hospital sees the authorisation record, not the fraud score; the agent sees status, not diagnosis — one record, attribute-filtered per section 5.3.
- **Every hand-off has an owner.** No step ends in "sent"; it ends in a named queue with a deadline.

---

[← 18. Page-by-page portal blueprint (demo scope)](18-page-by-page-portal.md) · [Index](../README.md) · [20. Role-specific task views: a day in each seat →](20-role-specific-task-views.md)
