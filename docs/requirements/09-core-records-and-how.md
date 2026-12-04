[← 8. Claims-to-Renewal intelligence (C2R-01)](08-claims-to-renewal-intelligence.md) · [Index](../README.md) · [10. AI, rules and decisioning governance →](10-ai-rules-and-decisioning.md)

# 9. Core records and how create, read, update and delete work

Nothing in the system is silently overwritten or hard-deleted. Records change through defined status transitions, every change is attributed to a person or a named automated step, and personal data is erased on a retention schedule.

## 9.1 Rules for all records

- **Create:** every record stores who created it, through which channel and when. Each has an internal ID and a human-readable number.
- **Read:** access follows role and attributes (section 5.3). Reads of medical, identity and bank data are logged.
- **Update:** changed fields keep their previous value, the editor, the time and a reason. Two people editing the same record are warned instead of one overwriting the other.
- **Money fields:** reserves, approved amounts and payments change only by posting a new transaction, never by editing a number.
- **Status:** a record moves only along allowed transitions, and each transition checks the user's authority.
- **Delete:** business records are voided with a reason, not removed. Only the owner's unsent drafts can be deleted outright.
- **Retention and erasure:** each record type has a retention period set by regulation. After it ends, personal data is erased or anonymised unless a legal hold applies.
- **Automation is a user:** every automated decision is logged with the rule or model version, the inputs and the result.

## 9.2 Records and who can do what

| Record | Created by | Read by | Updated by | Removal rule |
| --- | --- | --- | --- | --- |
| Customer / party | Synchronised from the core system | Customer (own), assigned staff, own agent | Customer for contact details with verification; operations with proof | Anonymised after retention period |
| Policy | Core policy system (master) | Customer, agent, staff | Read-only here; changes go to the core system as endorsement requests | Follows core system |
| Claim | Customer, assisted channel, hospital or garage | Customer, assigned handlers and partners, audit | Handlers by stage; customer by amendment until processing starts | Withdrawn or closed; never deleted |
| Claim document | Customer, partner, staff, integrations | Customer, assigned handlers; medical documents restricted | New version only; extracted fields corrected by processor | Superseded, not deleted; erased on schedule |
| Query | Processor or system | Customer, partner, handlers | Reply by customer or partner; closed by processor or validation | Closed |
| Coverage sheet | System | Handlers; customer sees plain-language view | Re-run creates a new version; processor resolves "refer" items | Versioned |
| Assessment / estimate | AI, garage, assessor, surveyor, medical officer | Handlers, relevant partner | Author until submitted; later changes are supplementary versions | Versioned |
| Reserve | System at registration | Handlers, finance, actuarial | Processor or manager within limit, by transaction | Released at closure |
| Fraud alert / investigation | System or any staff member | Fraud team, claims manager, compliance | Investigator; outcome fixed once approved | Retained for the regulatory period |
| Decision | Automation, approver or committee | Customer (outcome and reasons), handlers, audit | Cannot be changed; a new decision replaces it on appeal or reopening | Never deleted |
| Payment | System on approval | Finance, handlers, payee (advice) | Status from bank only; reissue creates a new payment | Never deleted |
| Payee bank account | Customer or partner | Masked for all; full for finance at release | Change needs verification and second approval | Deactivated, history kept |
| Consent | Customer | Customer, compliance | Customer grants or withdraws; each change is a new entry | Kept as proof for the retention period |
| Communication | System or staff | Customer, handlers | Cannot be changed after sending | Erased on schedule |
| Grievance | Customer, staff, regulator feed | Customer, grievance officer, compliance | Grievance officer | Closed; retained |
| Renewal opportunity | System, 90 days before expiry | Renewal team, agent, customer (as reminder) | System by events; agent adds outcomes | Closed as renewed, lapsed or cancelled |
| Quote | Pricing engine | Customer, agent, renewal team | New version on any change | Expires |
| Payment mandate | Customer | Customer, finance | Customer pauses or cancels; system records debit results | Cancelled, history kept |
| Task | System or staff | Assignee, manager | Assignee, manager | Completed or cancelled |
| Hospital / garage / surveyor | Network team | Staff, customers (public details) | Network team with second approval for rates and bank details | Suspended or de-listed, history kept |
| Rule, threshold, template | Configurator | Staff by need; fraud rules restricted | Draft, second-person approval, effective date | Retired, never deleted |
| User and role | Admin | Admin, security, audit | Admin with approval; access reviewed quarterly | Deactivated |
| Audit event | System | Compliance, audit, security | Nobody; write-once | Retained for the regulatory period |

## 9.3 Claim statuses

| Status | Meaning | Next statuses |
| --- | --- | --- |
| Draft | Started, not submitted | Registered, deleted by owner |
| Registered | Claim number issued | Documents pending, Under validation |
| Documents pending | Waiting for customer or partner | Under validation, Closed awaiting documents |
| Under validation | Document and coverage checks running | Under assessment, Documents pending, Approved (fast lane) |
| Under assessment | With processor, assessor, surveyor or medical officer | Approved, Partly approved, Rejection recommended, Under investigation |
| Under investigation | With the fraud team | Under assessment |
| Rejection recommended | Awaiting manager and committee | Rejected, Under assessment |
| Approved / Partly approved | Decision made, amount fixed | Payment in progress |
| Payment in progress | Instruction sent | Paid, Payment failed |
| Payment failed | Bank returned the payment | Payment in progress |
| Paid | Bank confirmed | Closed |
| Rejected | Decision issued with reasons | Under appeal, Closed |
| Under appeal | New review by a different reviewer | Approved, Partly approved, Rejected |
| Closed | No further action | Reopened |
| Closed awaiting documents | No response by deadline | Reopened |
| Withdrawn | Customer withdrew | Reopened |
| Reopened | Returned to work with history | Under validation |

## 9.4 Renewal statuses

| Status | Meaning | Next statuses |
| --- | --- | --- |
| Upcoming | Created 90 days before expiry | Notified |
| Notified | First reminder delivered | Quote viewed, In progress, Grace |
| In progress | Customer or agent has started the journey | Referred, Payment pending |
| Referred | With underwriter | In progress, Declined |
| Payment pending | Payment started or mandate scheduled | Paid, Payment failed |
| Paid | Money received | Issued |
| Issued | New policy active | — |
| Grace | Past expiry, inside grace period | In progress, Lapsed |
| Lapsed | Grace ended unpaid | Reinstatement in progress, Lost |
| Reinstatement in progress | Inspection or declaration under way | Paid, Lost |
| Ported out / Cancelled / Lost | Customer left | — |

---

[← 8. Claims-to-Renewal intelligence (C2R-01)](08-claims-to-renewal-intelligence.md) · [Index](../README.md) · [10. AI, rules and decisioning governance →](10-ai-rules-and-decisioning.md)
