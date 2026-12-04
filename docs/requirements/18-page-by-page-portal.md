[← 17. Assumptions and open questions for the client](17-assumptions-and-open-questions.md) · [Index](../README.md) · [19. Cross-portal journeys: who sees what, when →](19-cross-portal-journeys-who.md)

# 18. Page-by-page portal blueprint (demo scope)

This is the screen inventory a demo must cover so each front door feels like a finished product, not a form. Every page lists its purpose and the elements that must be on it. Pages marked **D** are the demo-critical set; the rest can be stubs behind real navigation.

## 18.1 Customer portal (app + responsive web)

| # | Page | D | Purpose and key elements |
| --- | --- | --- | --- |
| C1 | Login / verify | D | Mobile + OTP, passkey option, biometric re-entry; "we never ask for your OTP" notice; language picker |
| C2 | Home dashboard | D | Policy cards with status chips (active, grace, lapsed), renewal countdown, open-claim tracker widget, quick actions (new claim, renew, find hospital), notification bell |
| C3 | Policy detail | D | Coverage summary in plain words, insured members/vehicle, sum insured and bonus, waiting-period clocks, customer information sheet download, e-card |
| C4 | Start a claim (wizard) | D | Line picker → adaptive questions → date/place/description → photo capture → checklist preview → claim number issued; save-and-resume; emergency mode button |
| C5 | Claim tracker | D | Timeline with timestamps per stage, promise clock for current stage, who holds it now, next expected action, named contact |
| C6 | Document centre | D | Per-claim checklist with per-document status (received, readable, verified), upload once, consolidated query thread |
| C7 | Coverage sheet | D | Rule-by-rule pass/fail/refer in plain language, estimated out-of-pocket, clause links |
| C8 | Settlement sheet | D | Itemised payable vs deducted with reason + clause per line; per-line dispute button; payment reference and date |
| C9 | Network finder | D | Map/list of hospitals and garages, cashless status (live, suspended), room categories, typical package cost |
| C10 | Renewal journey | D | Pre-filled review → what changed → "why your premium changed" → add-on picker with price deltas → pay (UPI/card/mandate) → instant policy |
| C11 | Premium explainer | D | Last year vs this year line-by-line; senior-cap indicator; instalment and deductible alternatives |
| C12 | Payments & mandates | D | Payment history, active mandates with next-debit preview, pause/cancel, verified bank accounts (masked) with cooling-off badge |
| C13 | Assistant (chat) | D | Grounded Q&A, upload via chat, hand-off to human with context; same thread on WhatsApp |
| C14 | Grievance centre |  | Raise/track complaint, 14-day clock, escalation ladder (GRO → Bima Bharosa → Ombudsman) with pre-filled references |
| C15 | Profile & consent |  | Contact details (change triggers verification), nominee, language, channel preferences, consent ledger with withdraw toggles, delegated-access grants, login devices |
| C16 | Disclosure health-check |  | Add conditions mid-term, moratorium countdown, waiting-period clocks |
| C17 | Notifications centre |  | Every proactive message, filterable; mirrors SMS/WhatsApp sends |
| C18 | Help & claims guides |  | Per-product "what to do when", document samples, video self-inspection tutorial |

## 18.2 Partner portal (per persona after one login)

| # | Page | D | Persona | Purpose and key elements |
| --- | --- | --- | --- | --- |
| P1 | Partner dashboard | D | All | Assigned-work queue, SLA clocks, payment summary, announcements |
| P2 | Pre-authorisation desk | D | Hospital/TPA | New request form (diagnosis/procedure codes, estimate), live 1-hour countdown, approval record with authorised amount, enhancement and discharge tabs |
| P3 | Discharge & billing | D | Hospital | Final bill upload, line-level adjudication result (payable/non-payable per line with clause), 3-hour clock, binding approval PDF |
| P4 | Hospital payments | D | Hospital | Per-claim payment advice, deduction reasons, payment date, dispute-a-shortfall thread |
| P5 | Garage estimate desk | D | Garage | Job card per claim: estimate entry (parts/labour/paint), AI-estimate comparison with per-line variance, supplementary request, photo upload, repair milestones |
| P6 | Garage payments | D | Garage | Approved amount, invoice submission, delivery confirmation, payment status |
| P7 | Agent book | D | Agent/POSP | Customer list with policy status, renewal-due worklist ranked by premium-at-risk with reason + suggested script, one-tap call/WhatsApp (masked), outcome capture |
| P8 | Agent assist-a-customer | D | Agent | Start claim or renewal on customer's behalf with OTP consent; send payment link; commission statement (read) |
| P9 | Surveyor assignments |  | Surveyor | Accept/decline with conflict declaration, inspection scheduler, guided capture, report form with assessed amount, 15-day deadline tracker |
| P10 | Investigator casefile |  | SIU field | Case brief, task checklist, evidence upload (geo-tagged), findings form |
| P11 | Partner profile |  | All | Empanelment documents, rate card (read), bank account (masked; change = verification), performance scorecard |

## 18.3 Operations workbench

| # | Page | D | Purpose and key elements |
| --- | --- | --- | --- |
| O1 | My queue | D | Work items sorted by SLA urgency; filters by line/stage/lane; bulk actions within authority; team view for managers |
| O2 | Claim 360 | D | Everything on one screen: timeline, parties, coverage sheet, documents (side-by-side viewer with extracted fields), financials (reserve, payable), fraud score with reasons, communications, linked claims |
| O3 | Adjudication panel | D | Line-item bill/estimate grid with rule results, confidence-flagged fields to confirm, deduction builder (reason code + clause picker), recommendation with authority check |
| O4 | Query composer | D | Consolidated gap list auto-drafted, sample images, one-send guard (second query needs supervisor) |
| O5 | Approval desk | D | Pending approvals above subordinates' limits; before/after diff on payee changes; four-eyes enforcement visible |
| O6 | Fraud alert queue | D | Alerts with top reasons, accept/dismiss with mandatory disposition, open-case workflow, network graph view |
| O7 | Medical officer view |  | Pre-auth queue with countdown, clinical summary, tariff comparison, decide with reasons |
| O8 | Payment operations |  | Batches, failed/returned queue, reconciliation breaks, suspense ageing |
| O9 | Retention workspace | D | Red/amber customer list, single timeline (claims + complaints + contacts), allowed offers, call script, outcome codes |
| O10 | Renewal campaign monitor |  | Funnel by segment, channel performance, control-group comparison |
| O11 | Grievance desk |  | Complaint queue with 14-day clocks, resolution letters, root-cause tagging |
| O12 | Manager dashboards | D | Bottleneck view (where claims wait and for whom), SLA heat map, overrides log, team workload |

## 18.4 Control console (admin)

See section 22 for the full admin specification.

| # | Page | D | Purpose |
| --- | --- | --- | --- |
| A1 | User & role admin | D | Create users, assign roles and attributes, authority limits, access review queue |
| A2 | Rules studio | D | Versioned rule sets (coverage, STP, triage) with draft → test → approve → effective-date lifecycle |
| A3 | Threshold board | D | STP caps, confidence cut-offs, fraud bands — sliders with four-eyes approval and change history |
| A4 | Template manager |  | Message templates per channel/language with compliance approval state |
| A5 | Model registry |  | Model versions, performance, drift charts, shadow-mode comparisons, kill switches |
| A6 | Partner network admin |  | Empanelment pipeline, rate cards, suspension workflow |
| A7 | Audit explorer | D | Search any record's full history; who-saw-what queries; export for regulator |
| A8 | Ops health |  | Integration status, queue depths, catastrophe-mode switch |

## 18.5 Demo data pack

The demo ships with seeded personas so every page shows life, not emptiness: 6 customers (clean renewal, mid-claim, rejected-and-appealing, senior with premium cap hit, lapsed motor, group employee), 2 hospitals, 2 garages, 1 agent with a 30-row renewal book, 1 surveyor, 12 claims spread across every status in section 9.3, 3 fraud alerts (one proven, one dismissed, one open), one catastrophe event, and 90 days of notification history. Every clock is seeded relative to demo time so countdowns run live on screen.

---

[← 17. Assumptions and open questions for the client](17-assumptions-and-open-questions.md) · [Index](../README.md) · [19. Cross-portal journeys: who sees what, when →](19-cross-portal-journeys-who.md)
