[← 6. Claims module](06-claims-module.md) · [Index](../README.md) · [8. Claims-to-Renewal intelligence (C2R-01) →](08-claims-to-renewal-intelligence.md)

# 7. Renewal module

Renewal runs from 90 days before expiry to 90 days after it. The module decides who needs what attention, makes paying take one step, and catches customers who slip into grace or lapse.

## 7.1 Renewal propensity scoring (REN-01)

Every policy due for renewal gets a probability of renewing and the main reasons behind it.

- **Inputs:** tenure and number of past renewals, product and premium, premium change at this renewal, payment history and method, claims count and claim experience, service contacts and complaints, response to past reminders, app and web activity, agent relationship, and number of other policies held.
- **Output:** a score, a band (likely, uncertain, at risk, very high risk) and the top three reasons in plain words.
- **Refresh:** first scored 90 days before expiry, weekly until day 30, then daily and whenever an event occurs (claim decision, complaint, payment failure).
- **Measurement:** a randomly held-out control group receives the standard journey, so uplift from the model is measured, not assumed.
- **Fallback:** new products with no history use a rule-based score until enough data exists.
- **Fairness:** protected personal attributes are not used as inputs; outcomes are checked for unfair differences between groups.

## 7.2 Automated renewal segmentation (REN-02)

Customers are grouped by value and lapse risk, and each group has a default treatment.

|  | Low lapse risk | High lapse risk |
| --- | --- | --- |
| **High value** | Digital journey, auto-renew invitation, relationship touch from agent | Retention specialist call, service issues fixed first, approved offer if needed |
| **Low value** | Fully digital one-click renewal | Digital sequence with tailored message and low-cost offer; agent only if engaged |

Overlay segments change the treatment: first renewal, senior citizens, customers with a claim this year, customers with an open complaint, lapsed customers, and group policies. Value is measured as premium, expected lifetime value and number of policies held.

## 7.3 Personalised renewal communication (REN-03)

Reminders are scheduled, personal, consented and stop the moment the customer pays.

- **Cadence (configurable):** 60, 30, 15, 7, 3 and 1 day before expiry, on the expiry day, and during grace.
- **Channels:** WhatsApp, SMS, email, app notification, automated voice call, agent call. The customer's preferred channel is tried first; the next one is used if there is no response.
- **Content:** vehicle or insured members, renewal premium, no-claim bonus earned, what the policy paid this year, and what is lost on lapse (bonus, waiting-period credit, legal cover to drive).
- **Secure link:** each message carries a link to the pre-filled journey that expires and requires a one-time code before showing personal data.
- **Consent and limits:** channel consent is recorded; do-not-disturb registrations, quiet hours and a weekly message cap are enforced.
- **Language:** messages use the customer's chosen language.
- **Template governance:** templates are approved by compliance, versioned and registered with the telecom operator where required.
- **Anti-phishing:** messages never ask for card numbers or codes; the customer can verify any link from inside the app.

## 7.4 Next-best-action (REN-04)

For each customer the engine picks the action most likely to secure the renewal at the lowest cost.

| Action | When it is chosen |
| --- | --- |
| Standard reminder only | Likely renewers; no intervention needed |
| Change channel or timing | Reminders unopened; customer usually responds at another time or channel |
| Auto-renew invitation | Reliable payers without a mandate |
| Instalment or payment plan | Price-sensitive customers, large premium increase |
| Cover adjustment | Premium increase is the barrier; offer a higher deductible or different add-ons |
| Loyalty benefit | High-value customers at risk, within the filed discount limits and budget |
| Agent call | Customer has an active agent relationship and medium risk |
| Retention specialist call | High value and high risk, or a poor claim experience |
| Service recovery first | Open claim, open complaint or recent rejection; fix that before asking for payment |

**Requirements**

- Decision order: eligibility rules, then model ranking, then guardrails (discount caps, budget, regulatory limits, contact limits).
- Agents see the recommended action and the reason for it.
- Each action's outcome is recorded; new actions are tested on a small share of customers before wider use.

## 7.5 Dynamic renewal quotation (REN-05)

The renewal premium is calculated on current data and comes with an explanation of what changed.

- **Inputs:** no-claim bonus, claims in the period, age-band movement, vehicle value depreciation, add-ons, loadings, tariff revisions and tax.
- **Explanation:** a "why your premium changed" view compares last year's and this year's premium item by item.
- **Choices:** the customer can adjust insured value within the allowed range, deductibles, add-ons, tenure and payment frequency, and see the price update immediately.
- **Validity:** each quote has a version number and an expiry date; the price shown in a reminder is honoured until then.
- **Referral:** cases outside automatic rules (large sum-insured increase, adverse claims, break in cover) go to an underwriter with a time limit.

## 7.6 Pre-filled renewal journey (REN-06)

The customer confirms details instead of typing them.

- All known data is shown for confirmation: insured persons, vehicle, address, nominee, cover and add-ons.
- The journey asks only about changes: a new family member, a change of address, vehicle modifications, a new financier.
- Health declarations are requested again only where the product or a cover increase requires them.
- Identity verification is refreshed only if it has expired.
- Progress is saved at each step and resumes on any channel; an agent can prepare the journey and send it for the customer's approval.

## 7.7 One-click renewal and payment (REN-07)

A returning customer with no changes pays in one step; a customer with a mandate pays in none.

- **Payment methods:** UPI, cards, net banking, wallets, instalments, and recurring mandates on UPI, bank account or card. All card handling is done by the payment provider.
- **Auto-renew:** opt-in mandate with a clear maximum amount; advance notice of the amount and date before each debit; pause or cancel at any time in the app.
- **Mandate exceptions:** if the new premium exceeds the mandate limit, the customer is asked to approve; the debit is not attempted silently.
- **Failure recovery:** a failed payment triggers an immediate retry option with another method, then scheduled reminders.
- **Duplicate payments:** a second payment for the same policy is detected and refunded automatically.
- **Reconciliation:** every payment is matched to a policy. If payment succeeds but issuance fails, the system retries, alerts operations, and treats cover as continuous from the payment time.

## 7.8 Agent prioritisation (REN-08)

Agents open a ranked list each morning showing whom to call, why and what to say.

- Ranking uses premium at stake multiplied by the expected gain from a call, not just expiry date.
- Each row shows expiry date, premium, risk reason, recommended action, best contact time and last contact outcome.
- One tap starts a call or WhatsApp message through a masked number and logs it.
- Outcome codes are mandatory: paid, promised, call back, price objection, service issue, moved to competitor, not reachable.
- A lead untouched for a set number of days is reassigned; a manager sees coverage of the list by agent.
- An agent can send a payment link but cannot pay or accept terms for the customer.

## 7.9 Automated follow-up (REN-09)

Follow-ups react to what the customer did, not only to the calendar.

| Trigger | Response |
| --- | --- |
| Reminder not opened | Switch channel; try a different time of day |
| Quote viewed, not paid | Follow-up in 24 hours answering the likely objection (price, cover) |
| Journey abandoned mid-way | Message with a link that resumes at the same step |
| Payment failed | Immediate retry link; alternative method; agent task if premium is high |
| Claim open or complaint raised | Pause sales messages; route to service recovery (section 8) |
| Customer asks to be called later | Task created for the requested time |
| Policy enters grace period | Daily countdown with what is at risk |
| Policy lapsed | Reinstatement or new-policy journey (7.13); win-back sequence for up to 90 days |

## 7.10 Cross-sell and upsell (REN-10)

Recommendations are based on need shown by the customer's own data, and are limited in frequency.

- A health claim that exceeded the sum insured leads to a suggestion of higher cover or a top-up.
- A motor claim with depreciation deducted leads to a zero-depreciation add-on suggestion.
- A new family member, new vehicle or change of city prompts a cover review.
- Each recommendation shows the reason, the price impact and what it would have paid in the customer's last claim.
- No promotional offers go to a customer with an open claim dispute or complaint.
- Customers can opt out of offers and still receive service reminders.
- Additions that need underwriting are flagged before payment, not after.

## 7.11 Policy issuance (REN-11)

The renewed policy is issued within seconds of payment and delivered everywhere the customer expects it.

- Issuance is triggered by confirmed payment plus passed validations; the core system returns the policy number.
- Documents produced: policy schedule, tax certificate, health e-card, and receipt.
- Delivery: app, email, WhatsApp, and the customer's electronic insurance account or government document wallet.
- Motor policy details are sent to the vehicle registry feed.
- Simple corrections (spelling, address) are self-service for a limited period after issuance.
- Changes requested at renewal (add member, change cover) are issued as part of the renewal, not as a separate request afterwards.

## 7.12 Renewal analytics (REN-12)

- **Funnel:** due, reached, opened, quote viewed, payment attempted, paid, issued; with drop-off at each step.
- **Cuts:** product, region, channel, agent, segment, premium-change band and claim history.
- **Retention:** renewal rate by count and premium, by cohort and tenure; auto-renew share; lapse reasons from agent outcome codes and exit surveys.
- **Effectiveness:** campaign and offer tests against control; model accuracy and uplift; premium saved by retention actions against their cost.
- **Agents:** list coverage, contact rate, conversion and time to first contact.

## 7.13 Grace, lapse, reinstatement and portability

- **Grace period:** the system applies the grace rules for each product and tells the customer exactly what cover applies during grace.
- **Lapsed motor policy:** the customer completes a guided self-inspection video (the same capture tool as 6.8); clear cases are approved automatically and cover restarts on payment.
- **Lapsed health policy:** the customer sees what continuity benefits are at stake and the last date to keep them.
- **Porting out:** a portability request is treated as a retention trigger and a regulated service request with its own time limit.
- **Porting in:** previous-insurer details and claim history are captured so waiting-period credit carries over.
- **Cancellation and refund:** self-service request, refund calculated by rule, paid to the original payment source.
- **Group renewals:** the HR admin uploads the member list, sees the quote based on group claim experience, and pays by invoice.

---

[← 6. Claims module](06-claims-module.md) · [Index](../README.md) · [8. Claims-to-Renewal intelligence (C2R-01) →](08-claims-to-renewal-intelligence.md)
