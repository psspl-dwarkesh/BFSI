[← 4. The problems this portal solves](04-the-problems-this-portal.md) · [Index](../README.md) · [6. Claims module →](06-claims-module.md)

# 5. Users, roles and portals

Build one platform with four role-based front doors, not separate systems per user type. Each user sees a different application, but all of them read and write the same claim, policy and customer records, so nobody re-keys data or asks "which system is right?".

## 5.1 The four front doors

| Front door | Who uses it | Channels | Why it is separate |
| --- | --- | --- | --- |
| Customer experience | Policyholders, insured family members, nominees, corporate HR admins for group policies | Mobile app, responsive web, WhatsApp, assisted by call centre or branch | Simple language, few choices, own data only |
| Partner portal | Agents and POSPs, brokers, hospital insurance desks, TPAs, garages, surveyors, external investigators | Web, mobile for field roles | External parties; each sees only the cases assigned to them |
| Operations workbench | Contact-centre agents, claims processors, medical officers, motor assessors, fraud investigators, claims managers, finance, renewal and retention teams, grievance officers, underwriters | Web (desktop first) | Dense work queues, keyboard-driven, authority limits |
| Control console | System admins, product and rules configurators, compliance and audit, model owners, IT security | Web, restricted network | Changes behaviour for everyone; highest privilege, fewest users |

## 5.2 Role catalogue

| Role | Front door | Main jobs | Must not be able to |
| --- | --- | --- | --- |
| Policyholder | Customer | Register and track claims, upload documents, accept settlement, renew and pay, manage mandates, raise grievances | See other customers' data; edit a claim after submission except through a recorded amendment |
| Insured member / family delegate | Customer | Act on the policyholder's behalf within granted consent (for example an adult child for an elderly parent) | Change payout bank account or nominee without the policyholder's own verification |
| Nominee / legal heir | Customer | File and track a death or incapacity claim; upload succession documents | Access the policy before entitlement is verified |
| Corporate HR admin | Customer | Add and remove group members, view group claim counts, renew the group policy | See an employee's diagnosis or medical documents |
| Agent / POSP / broker | Partner | See own book of policies, renewal worklist, help a customer file a claim or renew, record call outcomes | See medical details beyond claim status; change payout details; see other agents' customers |
| Hospital insurance desk / TPA | Partner | Raise cashless pre-authorisation, enhancement and discharge requests; answer queries; view payment advice | See the patient's other policies or claims at other hospitals |
| Garage / workshop | Partner | Submit estimate, photos, supplementary estimate and final invoice; confirm delivery; view payment advice | Approve their own estimate; see customer contact data beyond the job |
| Surveyor / loss assessor | Partner | Accept assignment, inspect in person or by video, file survey report and assessed amount | Assess a claim where a conflict of interest is declared; approve payment |
| External investigator | Partner | Receive case brief, upload field findings and evidence | See claims not assigned to them; export claim files |
| Contact-centre / branch agent | Operations | Register claims for callers, update contact details after verification, assist renewals and payments | Approve claims; see full medical documents; take card details by voice |
| Claims processor / adjuster | Operations | Check documents, raise queries, compute payable amount, recommend approve or reject | Approve above own authority limit; pay a claim they registered; handle a claim for self or relatives |
| Medical officer | Operations | Review diagnosis, treatment and medical necessity; decide health pre-authorisations and exceptions | Release payment |
| Motor assessor (in-house) | Operations | Review AI damage estimate against garage estimate; approve repair or declare total loss | Release payment |
| Fraud investigator (SIU) | Operations | Work fraud alerts, open investigations, assign field checks, record outcome | Settle or reject the claim themselves; a claims manager decides on their finding |
| Claims manager / approver | Operations | Approve within limit, reassign work, authorise rejections, monitor turnaround | Approve claims they processed (four-eyes rule) |
| Claims review committee | Operations | Final decision on rejections and high-value claims | — |
| Finance / payments officer | Operations | Release payment batches, reconcile, handle failed payments and recoveries | Change claim amounts or payee details |
| Renewal operations | Operations | Run campaigns, monitor funnels, fix quote and issuance exceptions | Change pricing rules |
| Retention specialist | Operations | Call high-risk customers, resolve service issues, apply approved offers | Offer discounts outside the configured guardrails |
| Underwriter | Operations | Review renewal referrals (loading, sum-insured change, break-in cases) | Edit claim decisions |
| Grievance officer | Operations | Log, investigate and close complaints within regulatory time limits | Close a complaint about their own decision |
| Product / rules configurator | Control | Maintain rules, thresholds, document checklists, templates, offers | Publish a change without a second approver |
| Model owner / data scientist | Control | Deploy and monitor models, review drift and fairness reports | See identified customer data in analysis environments |
| Compliance / internal audit | Control | Read-only access to everything, including audit trail and decision logs | Change any record |
| System admin / IT security | Control | Manage users, roles, integrations, keys; respond to incidents | See claim content by default; break-glass access is logged and reviewed |

## 5.3 Access rules that apply to every role

- **Role plus attributes.** Access is decided by role and by attributes of the user and the record: line of business, region, assigned-to, authority limit, and sensitivity of the data. A motor processor in one region cannot open a health claim from another.
- **Assigned cases only for partners.** A garage, hospital, surveyor or investigator sees a claim only while it is assigned to them, and loses access a set number of days after closure.
- **Four-eyes on money.** The person who prepares a payment, bank-detail change, rule change or rejection is never the person who approves it.
- **Conflict-of-interest block.** Staff cannot open claims on their own policies, or those of declared relatives or their own agent code. Attempts are logged and alerted.
- **Medical data on a need-to-know basis.** Diagnosis and medical documents are visible to medical officers, the assigned processor and the customer. Other roles see status and amounts only.
- **Field masking.** Bank account, national ID, phone and email are masked by default and revealed per field with a logged reason.
- **Delegation with consent.** A customer can grant a family member or agent time-limited rights to act for them, see what was done, and revoke it at any time.
- **Break-glass.** Emergency elevated access requires a reason, expires automatically and is reviewed by compliance the next working day.

## 5.4 Authority limits

Approval rights depend on claim amount, line of business and decision type. The values below are placeholders to be set by the client's delegation-of-authority policy.

| Decision | Automated (STP) | Processor | Senior processor | Claims manager | Review committee |
| --- | --- | --- | --- | --- | --- |
| Approve payment | Up to the STP cap, low-risk only | Up to limit L1 | Up to L2 | Up to L3 | Above L3 |
| Reject or reduce a claim | Never | Recommend only | Recommend only | Recommend only | Decides |
| Override a fraud alert | Never | No | No | Yes, with reason | Yes |
| Reopen a closed claim | Never | No | Recommend | Yes | Yes |
| Change payee bank details | Never | Prepare | Prepare | Approve (not own case) | — |
| Ex-gratia or goodwill payment | Never | No | No | Recommend | Decides |

Automation may approve but never rejects. Every adverse decision has a named human decision-maker.

---

[← 4. The problems this portal solves](04-the-problems-this-portal.md) · [Index](../README.md) · [6. Claims module →](06-claims-module.md)
