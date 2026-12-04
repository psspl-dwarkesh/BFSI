[← 7. Renewal module](07-renewal-module.md) · [Index](../README.md) · [9. Core records and how create, read, update and delete work →](09-core-records-and-how.md)

# 8. Claims-to-Renewal intelligence (C2R-01)

The portal treats every claim and service contact as a renewal signal. A customer's claim experience sets their renewal treatment before the first reminder is sent, and renewal outcomes show the claims team which failures cost customers.

## 8.1 Signal catalogue

| Signal | Source | Effect on lapse risk |
| --- | --- | --- |
| Claim still open as renewal approaches, and its age | Claims | Strong increase |
| Claim rejected, or settled well below the amount claimed | Claims | Strong increase |
| More than one document query on a claim | Claims | Increase |
| Settlement later than the time promised | Claims | Increase |
| Low satisfaction score after claim closure | Survey | Strong increase |
| Complaint open, or raised in the last 12 months | Grievance | Strong increase |
| Three or more service contacts in 30 days | Contact centre, assistant | Increase |
| Assistant conversation ended without resolution or with a hand-off | Assistant | Increase |
| Premium increase following a claim (lost bonus, loading) | Quotation | Increase |
| Past payment failures or late renewals | Payments | Increase |
| Claim paid quickly with no queries; high satisfaction | Claims, survey | Decrease |
| No claim in the term | Claims | Neutral; value has not been felt, so the message shows bonus earned and unused benefits |

Only service signals are used: status, timing, amounts and satisfaction. Diagnosis and other medical content are never inputs to retention or marketing.

## 8.2 Playbooks

| Situation | Class | What the system does |
| --- | --- | --- |
| Unresolved claim, repeated contacts, expiry within 45 days | Red | Suppresses generic reminders. Assigns a named retention specialist the same day. The specialist gives the customer a clear claim timeline before any renewal request. |
| Claim rejected or heavily reduced, expiry within 90 days | Red | Specialist call to explain the decision and the appeal route; cover review showing what would have paid; renewal offered after that conversation. |
| Claim paid but slow or with several queries | Amber | Acknowledgement message owning the delay; priority handling flag on any new request; simplified renewal. |
| Premium rising after a claim | Amber | "Why your premium changed" explanation with options: deductible, bonus-protection add-on, instalments. |
| Open complaint | Amber | Sales messages paused until the complaint is closed; renewal reminder limited to the statutory notice. |
| Fast, clean claim experience | Green | Reminder leads with "we paid your claim in N days"; one-click renewal; auto-renew invitation; referral or review request. |
| No claims, pays on time | Green | Fully digital journey; highlights bonus earned and unused benefits such as health check-ups. |

## 8.3 How it works

1. Claim, payment, complaint and contact events are published to a shared event stream as they happen.
2. Each customer has a single timeline combining policies, claims, contacts, payments and communications.
3. The retention risk score (7.1) is recalculated on every relevant event, not just on a schedule.
4. When a customer enters a red or amber class, the matching playbook creates tasks, changes the communication plan and sets an owner with a deadline.
5. The outcome (renewed, lapsed, reason) is written back against the signal class.
6. Monthly, the claims team receives the list of claim-handling failures most associated with lapses.

## 8.4 Requirements

- **Retention workspace:** one screen showing claim status and timeline, coverage sheet, deductions, complaints, renewal quote and the offers the specialist is allowed to make.
- **One owner:** a red-class customer has a single named owner until the issue is closed; they are not passed between claims, service and sales.
- **Expedite, not decide:** a specialist can flag a claim for priority handling. They cannot change or influence the claim decision.
- **Independence of claim decisions:** claim outcomes never depend on customer value, renewal date or renewal likelihood. Triage and fraud models do not receive those fields.
- **Pricing integrity:** claim history affects the renewal price only through the filed rating rules, not through the retention model.
- **Renewal makes future claims easier:** the renewal journey confirms bank account, nominee, contact details and identity, so the next claim is eligible for the fast lane.
- **Measurement:** renewal rate is tracked for treated customers against a control group in each class, along with time to first service-recovery contact.

---

[← 7. Renewal module](07-renewal-module.md) · [Index](../README.md) · [9. Core records and how create, read, update and delete work →](09-core-records-and-how.md)
