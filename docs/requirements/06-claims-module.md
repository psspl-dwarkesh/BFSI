[← 5. Users, roles and portals](05-users-roles-and-portals.md) · [Index](../README.md) · [7. Renewal module →](07-renewal-module.md)

# 6. Claims module

A claim moves through eight stages: intimation, document collection, validation, assessment, fraud and risk checks, approval, settlement and communication. The module automates each stage, keeps a human on every adverse or uncertain decision, and shows the customer the same status the staff see.

```mermaid
flowchart LR
  A[Intimation<br/>FNOL] --> B[Document intake<br/>OCR / IDP]
  B --> C[Validation<br/>documents + coverage]
  C --> D[Fraud & risk<br/>scoring]
  D --> T{AI triage}
  T --> L1[Fast lane<br/>STP candidates]
  T --> L2[Standard lane<br/>processor]
  T --> L3[Complex lane<br/>senior / surveyor / MO]
  T --> L4[Suspicious lane<br/>fraud team]
  L1 --> OK[Approved: paid with<br/>maker-checker]
  L2 --> OK
  L3 --> OK
  L4 --> OK
  L2 --> NO[Never rejected by automation:<br/>adverse outcomes need people + committee]
  L3 --> NO
  L4 --> NO
  classDef accent fill:#0E7C66,color:#fff,stroke:#0E7C66;
  class NO accent;
```

*Automation approves the routine; people decide every adverse outcome.*

Every claim ends in one of two outcomes: paid under maker-checker controls, or an adverse decision that only a committee of people may issue.

## 6.1 Digital First Notice of Loss (CLM-01)

A customer can register a claim in under three minutes from any channel and leaves with a claim number, a document checklist and an expected timeline.

**How it works**

1. The claim starts in the app, on the web, on WhatsApp, through the call centre or branch, through an agent, or from a hospital or garage acting for the customer.
2. A logged-in customer picks the policy. Others identify by policy number, registered mobile or vehicle number plus a one-time code.
3. The customer chooses what happened. Questions adapt to the line: motor accident, theft or third-party; planned or emergency hospitalisation; reimbursement after discharge.
4. The form captures date, time, place (map pin or GPS), a typed or spoken description, people involved, first photos, and the chosen network hospital or garage.
5. The system checks at once that the policy was active on the loss date, looks for a duplicate claim, and builds the document checklist for this claim type.
6. It issues the claim number, sets an opening reserve, and sends an acknowledgement with next steps and a named contact.

**Requirements**

- Register with the minimum: policy, date of loss and type of loss. Everything else can follow.
- Save and resume a draft on any device; remind after 24 and 72 hours.
- Emergency mode: one tap shares location and shows the nearest network hospital or garage, towing and helpline numbers.
- Low-bandwidth operation: photos are compressed and queued if the connection drops.
- Duplicate detection on same policy, same loss type and loss date within one day; the user is warned and the claims are linked.
- Late intimation is accepted with a captured reason; it is flagged for the processor, not blocked.
- Assisted filing by an agent, call-centre or branch user requires the customer's one-time-code consent and records who filed.
- Third-party notification: a person hit by the insured's vehicle can report the event without a login.
- Catastrophe mode: claims are tagged to a declared event (flood, cyclone), with a shortened form and relaxed document rules.
- The customer can amend a claim until processing starts. Later amendments are saved as new versions with a reason.

## 6.2 Automated document intake (CLM-02)

Documents are captured once, read by machine, and checked by a person only where the machine is unsure.

**Document checklist (examples; configured per product)**

| Claim type | Typical documents |
| --- | --- |
| Motor own damage | Registration certificate, driving licence, damage photos or video, repair estimate, final invoice, payment receipt |
| Motor theft | Police first information report, non-traceable report, keys, registration transfer papers |
| Health cashless | Pre-authorisation form, doctor's notes, investigation reports, ID proof, final bill with break-up, discharge summary (all sent by the hospital) |
| Health reimbursement | Discharge summary, itemised final bill, payment receipts, prescriptions, pharmacy bills, investigation reports, bank proof |
| Death or nominee claim | Death certificate, nominee ID, succession or legal-heir proof where no nominee exists |

**How it works**

1. Capture: camera, gallery, file upload, WhatsApp, a claim-specific email address, pull from a government document wallet, or direct upload by the hospital or garage.
2. Quality check on the device: blur, glare, cut-off edges and missing pages are caught before upload.
3. Classification: the system names the document type and matches it to the checklist.
4. Extraction: fields such as patient name, dates, diagnosis, line items, amounts, invoice number and vehicle number are read with a confidence score per field.
5. Routing by confidence: high-confidence fields are accepted; medium ones are highlighted for the processor to confirm; low ones trigger a re-upload request or manual keying.
6. Authenticity checks run in parallel (section 6.7).

**Requirements**

- Thresholds are set per field, not per document. An amount needs higher confidence than an address.
- The processor sees the image and the extracted fields side by side; clicking a field highlights its source on the page.
- Corrections made by processors are stored and used to retrain extraction.
- Handwritten, stamped and regional-language documents are supported, with a manual-keying fallback.
- Every file is virus-scanned, stored encrypted, versioned and never overwritten.
- The customer is never asked for a document the insurer already holds (policy copy, identity on file, previous claim papers).
- Tax-registered invoices are verified against the tax e-invoice reference where one is printed.

## 6.3 Document validation and query management (CLM-03)

The system decides what is missing or inconsistent and asks for all of it once.

**Validation rules**

- Completeness: every mandatory checklist item is present and readable.
- Identity: names and dates of birth match across policy, ID and documents, with tolerance for spelling variants.
- Dates: loss or admission falls inside the policy period; discharge is after admission; invoices are dated after the loss.
- Arithmetic: line items add up to the bill total; taxes are computed correctly; no item appears twice.
- Cross-document: vehicle number on photos, registration and invoice agree; hospital and doctor registration numbers are valid.

**Query handling**

1. All gaps are combined into one query with a plain reason and a sample image for each item.
2. The customer or partner replies in the same thread; each reply is validated immediately.
3. Reminders go on days 1, 3 and 7. The claim clock is shown as paused, with the reason, to both customer and staff.
4. A second query on the same claim needs supervisor approval and is counted as a quality defect.
5. If nothing arrives by the configured deadline, the claim is closed as "awaiting documents" with notice, and reopens automatically when documents arrive.

A claim is never rejected only because a document is missing if the insurer can obtain it from the hospital, garage or a registry.

## 6.4 Policy and coverage validation (CLM-04)

Every claim gets a coverage sheet: a rule-by-rule result with the policy clause behind it.

**Checks**

- Policy active and premium received on the date of loss, including grace-period status.
- The person, vehicle or item is the one insured.
- The event is a covered peril and not excluded.
- Health: initial, disease-specific and pre-existing-condition waiting periods; room-rent and other sub-limits; co-payment; remaining sum insured and bonus; moratorium status.
- Motor: valid licence for the vehicle class, permitted use, add-ons such as zero depreciation or consumables, compulsory and voluntary deductibles.
- Other policies covering the same loss, for contribution.

**Requirements**

- Each rule returns pass, fail or refer, with the clause reference and the data used.
- Rules are versioned with the policy wording in force when the policy was issued.
- "Refer" results go to a processor; the system never converts a refer into a rejection.
- The customer sees a plain-language version: what is covered, what is not and why, and the expected out-of-pocket amount, before costs are incurred where possible.

## 6.5 AI-based claim triage (CLM-05)

Each claim is placed in one of four lanes within seconds of the coverage check, and moves lanes when facts change.

| Lane | Typical claim | Handling | Target handling time |
| --- | --- | --- | --- |
| Fast | Low value, complete documents, all coverage rules pass, low fraud score | Straight-through (6.6) | Minutes |
| Standard | Medium value or one or two items needing confirmation | One processor, guided checklist | Same or next working day |
| Complex | High value, injury, total loss, theft, multiple policies, legal notice | Senior processor plus specialist (medical officer, surveyor, legal) | Days, with milestones |
| Suspicious | High fraud score or hard red flag | Investigation before any payment decision | Per investigation plan |

**Requirements**

- Inputs: amount, line and cause, coverage result, document confidence, fraud score, claim and policy history, third-party or injury involvement, catastrophe tag.
- The triage result lists its top reasons in plain words.
- Assignment considers skill, authority limit, language, region and current workload.
- A manager can move a claim between lanes with a recorded reason. Overrides are reviewed monthly to tune the model.
- Re-triage runs when new documents, a supplementary estimate or a fraud alert arrives.

## 6.6 Straight-through claims (CLM-06)

Low-value, low-risk claims are approved and paid without a human touch, inside limits the insurer controls.

**Eligibility: all conditions must hold**

- Amount at or below the cap for that product and claim type.
- Every coverage rule passed; none referred.
- All mandatory documents present with high extraction confidence and no authenticity flag.
- Fraud score in the low band; customer, provider and bank account not on a watchlist.
- Payee bank account verified and unchanged for the cooling-off period.
- No open grievance, legal notice or investigation on the policy.

**Controls**

- A random sample is audited by a person. Sampling starts high and falls as accuracy is proven.
- Daily value caps apply overall and per hospital or garage.
- A kill switch lets a claims manager suspend automation for a product, a provider, a region or everything.
- New rules run in shadow mode first: the system records what it would have decided while people still decide.
- A claim that fails any condition moves to the standard lane. It is never auto-rejected.

Recommended first candidates: windscreen and minor motor damage at network garages, day-care and standard health procedures at agreed tariffs, and fixed-benefit covers.

## 6.7 Fraud detection (CLM-07)

Five layers score every claim. Alerts go to investigators with reasons, and outcomes feed back into the models.

| Layer | What it catches | Examples |
| --- | --- | --- |
| Business rules | Known red flags | Claim days after inception or just before expiry; loss reported long after the event; bill just under an approval limit |
| Anomaly and predictive models | Unusual patterns against peers | Hospital stay far longer than normal for the diagnosis; garage with repair costs well above similar jobs |
| Network analysis | Organised rings | The same phone, bank account, address, device, doctor or witness across unrelated claims |
| Document and image forensics | Forged or reused evidence | Edited totals, mismatched fonts, the same photo in two claims, synthetic images, altered metadata |
| External checks | Facts the claimant cannot control | Industry claim registries, vehicle and licence registries, provider blacklists |

**Investigation workflow**

1. An alert shows the score and its top reasons; it does not show a verdict.
2. The investigator accepts, dismisses with reason, or opens a case.
3. A case holds tasks, field visits, evidence, interviews and costs, with its own deadline.
4. Outcome is recorded as genuine, suspected or proven. The claims manager or committee then decides the claim.
5. Proven cases lead to recovery, provider de-listing, registry reporting and legal action as policy dictates.
6. Every outcome is a training label. False-positive rate is tracked and reported.

**Requirements**

- Customer messages stay neutral during investigation: "additional verification in progress", with an expected date.
- Investigation holds are time-boxed; extensions need manager approval and a recorded reason.
- Providers have risk scores too; a high-risk provider can be excluded from the fast lane.
- Fraud rules and thresholds are visible only to fraud and compliance roles.

## 6.8 Motor damage assessment (CLM-08)

The customer or garage captures the damage with a guided camera; AI produces a part-level estimate; people review only the disagreements.

**How it works**

1. After intimation the customer chooses a network garage (cashless) or their own garage (reimbursement).
2. Guided capture walks the user around the vehicle: four corners, each damaged panel, odometer, chassis number and registration plate. Capture is live only, stamped with time and location; gallery uploads are marked as lower trust.
3. The model identifies the vehicle, each damaged part, the damage type and severity, and proposes repair or replace.
4. A cost estimate is built from parts prices, paint and labour rates for that make, model and city.
5. The garage submits its own estimate. The system compares line by line.
6. Variance within tolerance: repair is authorised automatically. Outside tolerance: an in-house assessor reviews on a desk or by live video with the garage.
7. Claims above the statutory or internal threshold, or with structural damage, go to a licensed surveyor through the partner portal.
8. The garage can raise a supplementary estimate when hidden damage is found; it follows the same comparison.
9. On completion the garage uploads the final invoice and post-repair photos; the customer confirms delivery.
10. The insurer pays the garage (cashless) or the customer (reimbursement). The customer pays only deductibles and non-covered items, shown in advance.

**Other motor paths**

- **Total loss:** when repair cost crosses the configured share of insured value, the system proposes total-loss settlement, salvage disposal and registration cancellation steps.
- **Theft:** police report, waiting period for the non-traceable report, key and document surrender, then settlement.
- **Third-party liability:** legal notice intake, case and hearing tracking, advocate assignment, reserve and award payment. Recommended for a later phase.
- **On-the-spot settlement:** for minor damage the customer can accept a cash settlement offer from photos alone and repair anywhere.

**Requirements**

- Photos are compared with pre-inspection or previous-claim images to exclude old damage.
- Before filing, the customer sees the effect on their no-claim bonus and can decide not to claim for a small loss.
- Financier interest on the policy is detected; total-loss payment follows the financier's entitlement.
- Towing and roadside assistance can be requested from the same flow.
- The AI estimate is advisory. The assessor's or surveyor's figure is the decision of record, and differences are logged for model improvement.

## 6.9 Health claim adjudication (CLM-09)

Health claims run on two tracks: cashless, where the hospital deals with the insurer while the patient is admitted, and reimbursement, where the customer claims afterwards.

**Cashless track**

1. The hospital desk raises a pre-authorisation in the partner portal or through the national health claims exchange, with diagnosis, planned treatment and estimated cost.
2. Eligibility and coverage rules run automatically (6.4).
3. Medical rules check that diagnosis and procedure match, the cost fits the agreed package or tariff, and length of stay is within norms.
4. Standard procedures within tariff are approved automatically. Others go to a medical officer with the reasons highlighted.
5. The hospital and the customer see the approved amount and any expected out-of-pocket items.
6. If treatment changes, the hospital requests an enhancement; the same checks apply.
7. At discharge the hospital uploads the final bill and discharge summary. Each bill line is classed as payable, non-payable or proportionately reduced, with the clause.
8. Final authorisation is issued; the patient pays only non-payable items and co-payment; the hospital is paid after claim documents are verified.

Regulatory time limits for pre-authorisation and discharge approval run as visible countdown timers for staff, with escalation before breach (section 12).

**Reimbursement track**

1. The customer files with documents (6.1 to 6.3).
2. Bill lines are extracted and adjudicated against policy terms and reasonable-cost benchmarks for that city and hospital category.
3. The processor confirms flagged lines; the medical officer reviews medical-necessity questions.
4. The customer receives an itemised settlement sheet and payment.

**Requirements**

- Diagnoses and procedures are coded to standard medical code sets for consistent rules and analytics.
- Pre- and post-hospitalisation expenses are filed as linked claims without re-entering details.
- Planned admissions can be pre-approved days ahead.
- The customer app shows a live cashless tracker during admission: requested, approved, enhancement pending, discharge approved.
- Network hospital search shows cashless availability, room categories and typical package costs.
- Suspected non-disclosure is handled as a medical-officer referral followed by committee review, never as an automated rejection.
- Where the customer holds a top-up or second policy, the system splits the claim and tells the customer what each policy pays.
- With consent, records can be pulled from the customer's national health account instead of being uploaded.

## 6.10 Automated settlement (CLM-10)

An approved claim becomes a verified, authorised, traceable payment with no manual re-keying.

**How it works**

1. The system builds a settlement sheet: amount claimed, each deduction with its reason and clause, and the net payable.
2. It determines the payee: customer, hospital, garage, financier or verified nominee.
3. The bank account is verified by a small test credit and a name match against the payee.
4. A second authorised person approves the payment within their limit. Straight-through claims use the system as first approver and sampling as the check.
5. A payment instruction goes to the bank or payout provider with a unique reference, so a retry can never pay twice.
6. The bank's confirmation and transaction reference are stored; the claim moves to "paid".
7. The customer receives the settlement letter and sheet. Accounting entries, reserve release and reinsurance flags are posted.

**Payment controls**

- Payments go only to a verified account in the payee's own name. Exceptions need manager approval and documents.
- A change of bank account, mobile number or email starts a cooling-off period during which payouts need extra verification.
- Limits apply per transaction, per payee per day and per approver per day.
- Failed or returned payments enter a queue with the bank's reason; the customer is asked to correct details through a verified session.
- If payment is later than the regulatory limit, interest owed to the customer is calculated and paid automatically.
- Daily reconciliation matches approved claims, payment instructions and bank statements. Unmatched items block the next batch for that account.
- Overpayments, subrogation recoveries and salvage proceeds are tracked as receivables against the claim.

## 6.11 Claim-status assistant (CLM-11)

Customers get an accurate answer to "where is my claim?" at any hour, and staff get a claim summary in seconds.

**Customer assistant**

- Available in the app, on the web and on WhatsApp, by text and voice, in the supported languages.
- Identity is verified before any personal information is shown.
- Answers come only from the claims system and approved policy wording, and show the date of the status they quote.
- It can show status and pending items, accept document uploads, explain a deduction from the settlement sheet, find a network hospital or garage, and send a renewal payment link.
- It does not decide or predict claim outcomes. Coverage questions about a specific claim are answered from the coverage sheet or passed to a person.
- Hand-off to a human carries the full conversation and claim context. The customer does not repeat themselves.
- Every status change also triggers a proactive message, so most customers never need to ask.

**Staff copilot**

- Summarises the claim file and timeline, with links to the source documents for every statement.
- Answers questions over the claim's documents and the policy wording.
- Drafts query letters, settlement explanations and call notes for a person to edit and send.
- Nothing drafted by the copilot reaches a customer without human approval.

## 6.12 Claims analytics (CLM-12)

Dashboards are role-specific and built on one set of metric definitions.

| Area | Measures |
| --- | --- |
| Speed | Time from intimation to registration, to first decision, to payment; share within regulatory limits; ageing of open claims by stage |
| Automation | Straight-through rate, extraction accuracy, share of claims with one query or none, override rate |
| Quality | Reopen rate, audit error rate, settlement accuracy, complaints per 1,000 claims |
| Cost | Average claim cost by cause, provider and region; leakage found in audit; recoveries |
| Fraud | Alert rate, hit rate, false-positive rate, savings, investigation time |
| Outcome | Settlement, partial-settlement and rejection rates with reasons; customer satisfaction after claim |
| People and partners | Workload and productivity by handler; hospital, garage and surveyor turnaround and cost variance |

Managers get a live bottleneck view showing where claims are waiting and for whom. Customer satisfaction is captured at claim closure and feeds the retention model (section 8).

## 6.13 Rejection, partial settlement, appeal and reopening

Adverse outcomes follow a stricter path than approvals.

- **Rejection:** a processor recommends, with the clause and evidence. A manager reviews. The claims review committee decides. The letter states the exact reason, the clause, and how to appeal.
- **Partial settlement:** every deduction carries a reason code and clause on the settlement sheet. The customer can accept or dispute each deduction online.
- **Appeal:** the customer can submit new information once the decision is issued. A reviewer who was not involved in the original decision handles it.
- **Grievance:** complaints are logged from any channel, acknowledged, tracked against regulatory time limits, and escalated to the grievance officer. The customer is told about the regulator's complaint portal and the ombudsman if unresolved.
- **Reopening:** a closed claim reopens when documents arrive, on appeal, on an ombudsman or court order, or for supplementary bills. History is kept.
- **Withdrawal:** the customer can withdraw a claim; the effect on no-claim bonus is shown first.

## 6.14 Network and partner management

Hospitals, garages and surveyors are managed as records with contracts, rates and scores.

- Onboarding and empanelment with documents, bank verification and agreement acceptance.
- Rate cards: package rates for procedures, labour and paint rates, parts discounts, with effective dates.
- Performance scorecards: turnaround, cost variance against peers, customer ratings, query rate and fraud flags.
- Suspension and de-listing workflow with customer notification for affected open claims.
- Partner payment statements and a dispute channel for short payments.

---

[← 5. Users, roles and portals](05-users-roles-and-portals.md) · [Index](../README.md) · [7. Renewal module →](07-renewal-module.md)
