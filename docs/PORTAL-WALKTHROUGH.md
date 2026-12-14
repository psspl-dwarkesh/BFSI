# Abhaya portals: page-by-page walkthrough

A presenter's guide to every portal, every page and how the work flows between them.
Plain English. Read it once, then keep it open while you demo.

Live site: https://abhaya-insurance-prakash-infotech.vercel.app

---

## 1. How to use this guide

- Each page below has the same four lines: **Who** uses it, **What you see**, **What you do**, and **Say this** (one line you can say out loud).
- To see a page, you must be signed in as someone whose job includes it. Each person only sees the menu items for their job.
- To change person: click **Switch role** at the top of any portal, or go to **Sign in** and click a card under **Sign in as a role**. No password is needed for these cards.
- The **Compliance Auditor** card can open every page in every portal, read only. Handy if you get lost.
- Record numbers below (CLM-, PRP-) are the starting records. If someone has worked a record on the live site, its status may have moved on.

---

## 2. The big picture in one minute

There is **one set of records** (customers, policies, claims, renewals, payments) and **four doors** into it. Each door shows only what that person needs.

| Door | Who | In one line |
| --- | --- | --- |
| Customer portal | Policyholders | See my cover, claim, track, renew, pay, complain. |
| Partner portal | Hospitals, garages, surveyors, investigators, agents | Do my part of a case, and only for cases assigned to me. |
| Operations workbench | The insurer's staff | Decide claims, approve, pay, fight fraud, run renewals, handle complaints. |
| Control console | The insurer's admin team | Set the rules, limits, messages, users and models everything else runs on. |

**Say this:** "Everyone works on the same record, each through their own door. Nobody re-types anything and nobody has to phone around to ask where a claim is."

---

## 3. How one claim travels through the portals

### A cashless hospital claim
1. **Hospital (Partner portal):** the hospital desk asks the insurer to approve treatment before or at admission. This is the pre-authorisation.
2. **Medical officer (Operations):** a doctor at the insurer reviews it against a countdown to the response deadline and decides.
3. **Hospital (Partner portal):** at discharge, the hospital sends the final bill.
4. **Claims processor (Operations):** checks every bill line against the policy. Each line is paid or deducted, and every deduction names the policy clause.
5. **Approvals (Operations):** if the amount is above that person's authority limit, a manager or the review committee must approve.
6. **Finance (Operations):** the payment goes out to the hospital. A second person checks it (maker-checker).
7. **Customer (Customer portal):** sees every step, the settlement sheet ("We paid ₹X of ₹Y. Here is why.") and can question any deducted line.

### A motor (car) claim
1. **Customer** reports the accident (or the garage raises it).
2. **Surveyor (Partner)** inspects the car and files a survey report.
3. **Garage (Partner)** sends a repair estimate, repairs the car, then sends the final invoice.
4. **Motor assessor (Operations)** checks the estimate and decides what is payable.
5. **Finance (Operations)** pays the garage.

### Where the other pieces come in
- **Fraud:** a model scores every claim. A high score raises an alert for the fraud team, who can send a field investigator (Partner portal).
- **Renewals:** before a policy ends, the renewal team and the customer's agent work the renewal. What happened in the customer's claims this year shapes the offer (claims-to-renewal).
- **Complaints:** any complaint goes to the grievance desk with a response deadline.
- **Admin:** every limit, rule, message and model used above is set in the Control console, and every change needs a second person.

### The safety rule to repeat often
Automation may **approve or pay**. It never **rejects or reduces** a claim. A rejection or a cut always needs a named person with enough authority.

---

## 4. Customer portal (`/c`)

Sign in as **Priya Patel** (Policyholder). You know this one, so here is just the map.

| Page | What it is for |
| --- | --- |
| Dashboard | Policies, open claims, next renewal and what to do next, in one place. |
| Policies | Each policy, its cover, bonus earned and documents. |
| Plans | Compare health and motor plans, get a quote and buy online. |
| Claims | Every claim, its timeline and settlement sheet. CLM-104209 (payment in progress), CLM-104218 (paid automatically). |
| Start a claim | Report a claim. Upload a bill photo and the form fills itself from the photo. |
| Renew | The renewal offer, with the reason if the price changed. |
| Find a hospital or garage | Network hospitals and garages on a map. |
| Payments & mandates | Premium payments and auto-pay mandates. |
| AI insights | Ask questions about your own records ("What is the status of my claim?"). |
| Policy changes | Ask to correct a detail, add a member or vehicle, cancel or reinstate. |
| Complaints | Raise and track a complaint. |
| Notifications | Every message sent to you. |
| Profile & consent | Contact details and what you allowed us to use your data for. |
| Help & guides | How-to guides. |

The whole customer portal works in English and Hindi (switch at the top).

---

## 5. Partner portal (`/p`)

### Who is who
There are five kinds of partner. **Each sees a different menu**, and only the cases assigned to their own organisation. This is checked on the server, not just hidden on screen.

| Card to click | Partner type | Their menu |
| --- | --- | --- |
| Anita Rao | Hospital insurance desk | Pre-authorisation, Discharge & billing |
| Imran Shaikh | Garage service advisor | Estimate desk, Repairs & delivery |
| Ramesh Deshpande | Motor surveyor | Survey assignments |
| Farah Khan | Field investigator (fraud) | Investigation casefile |
| Suresh Kumar | Agent | Customer book, Renewal worklist, Assist a customer |

Every partner also has **Dashboard**, **Payments** and **Partner profile**.

**Say this:** "Partners stop emailing PDFs and calling for status. They do their step in the same system, and they can only see their own cases."

### Pages every partner has

#### Dashboard (`/p`)
- **Who:** every partner.
- **What you see:** headline figures for your organisation, recent activity on your cases, your claim mix, claims and payments trends, quick links to your desks and announcements from the insurer. Agents also see the renewals coming due in their book.
- **What you do:** pick up the next case from your desk.
- **Say this:** "This is the partner's home page, showing only their own cases."

The partner portal also works in English and Hindi.

#### Payments (`/p/payments`)
- **Who:** every partner.
- **What you see:** settlements paid to your account (hospitals and garages) and commission payouts (agents).
- **What you do:** match money received against claims, without calling the insurer.
- **Say this:** "The hospital can see exactly which claim each payment was for."

#### Partner profile (`/p/profile`)
- **Who:** every partner.
- **What you see:** your details, your agreed **rate cards** (the prices agreed with the insurer), your **scorecard** (how you are performing) and your settlement bank account (masked).
- **Say this:** "The partner sees the same scorecard the insurer uses to manage the network."

### Hospital (sign in as Anita Rao)

#### Pre-authorisation desk (`/p/preauth`)
- **What you see:** your hospital's cashless requests, each with the insurer's response clock.
- **What you do:** **answer a query** when the insurer asks for more information, and **request an enhancement** when the treatment will cost more than first approved.
- **Example:** CLM-104201, a dengue admission, cashless at Sunrise hospital.
- **Say this:** "The hospital sees the clock the insurer is working against, so there is no chasing."

#### Discharge & billing (`/p/discharge`)
- **What you see:** discharge requests and their status.
- **What you do:** **raise a discharge request** with the final bill, so the insurer approves the final amount before the patient leaves.
- **Example:** CLM-104219, a fever admission where the discharge was approved by the rules automatically.
- **Say this:** "Simple, clean discharges are approved automatically, so the patient is not kept waiting."

### Garage (sign in as Imran Shaikh)

#### Estimate desk (`/p/estimates`)
- **What you see:** motor claims assigned to your garage that need a repair estimate.
- **What you do:** **submit an estimate**: parts and labour for the repair.
- **Example:** CLM-104204, a front-end collision (bumper and bonnet).
- **Say this:** "The estimate goes straight to the insurer's motor assessor."

#### Repairs & delivery (`/p/repairs`)
- **What you see:** cars under repair and ready for delivery.
- **What you do:** **submit the final invoice** when the repair is done, then hand the car back.
- **Say this:** "The customer can follow the repair from their own portal."

### Surveyor (sign in as Ramesh Deshpande)

#### Survey assignments (`/p/surveys`)
- **What you see:** car inspections assigned to you.
- **What you do:** inspect the car and file your survey report on what was damaged and what the repair should cost.
- **Example:** CLM-104204, the same front-end collision the garage is estimating.
- **Say this:** "The surveyor's report sits on the same claim the assessor is deciding."

### Field investigator (sign in as Farah Khan)

#### Investigation casefile (`/p/cases`)
- **What you see:** fraud investigations the insurer sent to you, and nothing else.
- **What you do:** record what you found in the field.
- **Example:** two cases, INV-3301 (verify a hospital stay) and INV-3302 (check a pharmacy bill that matches another claim, CLM-104217).
- **Say this:** "The investigator gets only the case they were sent, not the customer's whole file."

### Agent (sign in as Suresh Kumar)

#### Customer book (`/p/book`)
- **What you see:** your customers and their policies.
- **Say this:** "The agent's whole book of business in one list."

#### Renewal worklist (`/p/worklist`)
- **What you see:** your customers' renewals coming due, each with a likelihood-to-renew score and a suggested next step. The page says plainly that scores and actions are model suggestions.
- **What you do:** call the customers most at risk first.
- **Say this:** "The agent spends time on the customers who are likely to leave, not the ones who renew anyway."

#### Assist a customer (`/p/assist`)
- **What you see:** your customers' open claims and your commission statement.
- **What you do:** **start a claim** or **start a renewal** for a customer, and **log a service contact** (a call or visit).
- **Say this:** "The agent can act for the customer, and every action is recorded against the agent's name."

---

## 6. Operations workbench (`/ops`)

### Who is who
Each person sees only their own desks. The cards to use:

| Card | Job | Authority limit | Main pages |
| --- | --- | --- | --- |
| Sanjay Gupta | Claims processor | up to ₹50,000 | My queue, Claims, Adjudication |
| Deepa Menon | Senior processor | up to ₹2 lakh | Adjudication, Approvals |
| Arjun Reddy | Claims manager | up to ₹10 lakh | Almost everything, plus the manager pages |
| Dr. Kavita Shah | Medical officer (health) | up to ₹3 lakh | Medical officer, Adjudication |
| Rohit Malhotra | Motor assessor | up to ₹2 lakh | Adjudication |
| Review committee (3 cards) | Decides above the manager's limit | above ₹10 lakh | Approvals |
| Vivek Nair | Fraud investigator | | Fraud alerts |
| Pooja Agarwal | Finance officer | payments up to ₹25 lakh | Payment operations, Regulatory report |
| Manish Jain | Underwriter | | Underwriting, Service requests |
| Neha Joshi | Contact centre | | Customer 360, Service requests |
| Kiran Rao | Renewal operations | | Renewal campaigns, Retention, Service requests |
| Sneha Pillai | Retention specialist | | Retention, Customer 360 |
| Ritu Saxena | Grievance officer | | Grievance desk, Regulatory report |

**Tip:** Arjun Reddy sees the most pages. Use him if you only want one card for the operations demo.

**Say this:** "Every person has an authority limit. If a decision is above it, the system routes it up automatically. Nobody can quietly approve more than they are allowed to."

### Overview

#### My queue (`/ops`)
- **Who:** everyone in operations. It is their home page.
- **What you see:** claims assigned to me, claims open in my area, claims at risk (under 12 hours left), deadlines already missed, my tasks and recent activity.
- **What you do:** start the day here and open the most urgent claim.
- **Say this:** "Work is sorted by deadline, so the claim closest to breaching a promise is always on top."

#### Customer 360 (`/ops/customers`)
- **Who:** contact centre, claims manager, retention, renewals, grievance.
- **What you see:** search by name, customer number, email or mobile. Then one screen with that customer's policies, claims, renewals, complaints, service requests and claims-to-renewal signals. Phone and email are masked.
- **Example:** search "Rahul" and open CUST-10003.
- **Say this:** "When a customer calls, the agent sees everything about them on one screen, without seeing more personal data than they need."

### Claims

#### Claims (`/ops/claims`)
- **Who:** everyone in operations.
- **What you see:** every claim in your line of business and region. Open work first, then closed claims.
- **What you do:** filter and open a claim.

#### Claim 360: the claim file (`/ops/claims/CLM-...`)
This is the most important page in operations. Every claim opens here.
- **What you see, section by section:**
  - **Case actions:** what you are allowed to do next, such as deciding, raising a query to the customer or hospital, or reassigning the claim to someone else.
  - **Case:** status, type, deadline clock and who has it.
  - **Timeline:** every step and every status change, with who did it and when.
  - **Parties & cover:** the customer, the policy, the hospital or garage.
  - **Financials:** claimed, approved, deducted and paid.
  - **Coverage sheet:** each bill line, paid or deducted, with the policy clause for every deduction.
  - **Fraud signal:** the fraud score and the reasons behind it.
  - **Documents:** uploaded files, and the fields read from them.
  - **Communications:** every message sent to the customer.
  - **Deduction disputes:** questions the customer raised on a deducted line, answered by a reviewer who did not decide the claim.
- **Examples:** CLM-104206 (rejection recommended, waiting for a person), CLM-104208 (room-rent deduction and a customer dispute).
- **Say this:** "One page tells the whole story of a claim. An auditor can see who did what, when and why."

#### Adjudication (`/ops/adjudication`)
- **Who:** processors, senior processor, manager, medical officer, motor assessor.
- **What you see:** claims being checked and assessed, earliest deadline first.
- **What you do:** open the **line grid** and decide each bill line: pay it, or deduct it with a reason and a policy clause.
- **Say this:** "Adjudication means checking the bill against the policy, line by line. Every deduction must name the clause, so the customer gets a real reason."

#### Approvals (`/ops/approvals`)
- **Who:** claims manager, senior processor, review committee.
- **What you see:** recommendations that are above the recommender's authority limit, waiting for someone senior or the committee.
- **What you do:** **approve in full**, **partly approve**, **return to the recommender** for more work, or **forward to the committee** if it is above your own limit. The committee records its decision here.
- **Say this:** "A processor can recommend anything, but can only decide within their limit. Above it, the claim comes here."

#### Medical officer (`/ops/medical`)
- **Who:** Dr. Kavita Shah.
- **What you see:** cashless pre-authorisation requests from hospitals, each with a countdown to the response deadline promised to the hospital. Also which hospitals send the most requests.
- **What you do:** **authorise** the treatment, **raise a query to the hospital**, or **recommend denial**. A denial is only a recommendation here; it still needs a person with authority.
- **Say this:** "The countdown is a regulatory promise. The doctor sees exactly how much time is left."

#### Underwriting (`/ops/underwriting`)
- **Who:** Manish Jain.
- **What you see:** new policy applications the acceptance rules referred to a person. Open one (for example **PRP-4001**) to see **why it was referred**, **the standard quote**, **what the customer declared** (health history and so on) and **your decision**.
- **What you do:** accept, accept with a **loading** (extra premium for extra risk), or decline with a reason that is sent to the customer.
- **Say this:** "The rules never decline anyone on their own. They refer the case, and a person decides."

### Risk

#### Fraud alerts (`/ops/fraud`)
- **Who:** Vivek Nair (fraud), claims manager.
- **What you see:** alerts raised by the fraud model, highest score first, each with the reasons. Open investigations. And the **Network view**: rings where two or more claims share a policyholder, hospital, garage or bank account and at least one is flagged.
- **What you do:** **dismiss an alert as a false positive**, or open an investigation, which goes to a field investigator in the Partner portal. When the investigation ends, you **record the outcome** and a second person **approves the outcome**.
- **Examples:** CLM-104205 and CLM-104217 are under investigation.
- **Say this:** "The model raises the flag and shows its reasons. A person decides. A flag alone never rejects a claim."

#### Retention (`/ops/retention`)
- **Who:** Sneha Pillai (retention), Kiran Rao (renewals), claims manager.
- **What you see:** **save cases** for customers at risk of leaving, highest risk first, with the signals behind the score. **Claims-to-renewal signals** (for example a customer who just had a claim cut). **Outreach** sent so far.
- **What you do:** reach out before the renewal date with the right offer.
- **Say this:** "A bad claim experience is the biggest reason people leave. We see it here before the renewal is lost."

### Money

#### Payment operations (`/ops/payments`)
- **Who:** Pooja Agarwal (finance), claims manager.
- **What you see:** payments and their status, value by status, payment **batches**, and **reconciliation breaks** (payments where the bank's record and ours do not match).
- **What you do:** **release** payments (a different person from whoever prepared them), **confirm paid** or **mark failed** when the bank replies, **reconcile** against the bank, and **resolve** any break.
- **Say this:** "Every payout needs two people, and anything that does not match the bank shows up here."

### Service

#### Service requests (`/ops/requests`)
- **Who:** contact centre, renewals, underwriter, claims manager.
- **What you see:** customer requests from **Policy changes**: corrections, adding a member or vehicle, cancellation, reinstatement. Open requests with their due date, then recently closed ones.
- **What you do:** mark done or reject, with a short note the customer reads.
- **Say this:** "The customer asks once, online, and gets an answer with a due date. No forms, no branch visit."

#### Grievance desk (`/ops/grievances`)
- **Who:** Ritu Saxena (grievance officer), claims manager.
- **What you see:** complaints with the 14-day response promise, and the escalation ladder: our Grievance Officer, then the regulator's Bima Bharosa portal, then the Insurance Ombudsman. Plus the resolution record.
- **What you do:** respond and resolve within the deadline.
- **Say this:** "Every complaint has a clock. If we miss it, the customer can go to the regulator, so we track it closely."

#### Renewal campaigns (`/ops/renewals`)
- **Who:** Kiran Rao (renewals), claims manager.
- **What you see:** where every policy is in the renewal journey (upcoming, notified, quote viewed, payment pending, renewed, grace period, lapsed), the mix of likely and unlikely renewers, every open renewal and how many renewals we keep.
- **What you do:** run reminder campaigns and follow up.
- **Say this:** "The renewal team sees the whole book's renewal pipeline in one place."

### Oversight (manager pages, sign in as Arjun Reddy)

#### Manager dashboards (`/ops/dashboards`)
- **What you see:** claims by status, team workload, throughput, the most overdue claims and the **kill switches**.
- **What you do:** spot overloaded people and overdue claims. If an automated decision looks wrong, pull its **kill switch**: from then on, every case at that decision point goes to a person instead. Who pulled it and why is recorded.
- **Say this:** "If automation ever looks wrong, the manager can hand every case back to people with one switch, without waiting for IT."

#### Claims analytics (`/ops/analytics`)
- **What you see:** claims by line and type, an 8-week trend, rejection rate, straight-through rate (claims decided fully automatically), top rejection reasons, claimed versus approved versus paid, deductions by reason and time spent in each status.
- **Say this:** "This shows where claims get stuck and why money is deducted."

#### Regulatory report (`/ops/reports`)
- **Who:** claims manager, grievance officer, finance officer.
- **What you see:** for the last 12 months: claim settlement ratio, claims decided, settled and rejected, median settlement time, settlement by line of business, and complaint disposal. Counted live from the records. Export to CSV or print to PDF.
- **Say this:** "The figures the regulator asks for come straight from the same records. Nobody builds them by hand in Excel."

#### Value scorecard (`/ops/scorecard`)
- **What you see:** whether automation and people are paying off: each measure with its definition next to it, counted from real records. Exportable.
- **Say this:** "This is the business case, measured. Every number explains how it is calculated."

#### Team & access (`/ops/team`)
- **What you see:** your team, the role requests you raised and a form to add a team member.
- **What you do:** request roles for your people. The request is approved in the Control console, never by the manager alone.
- **Say this:** "A manager cannot give someone access by themselves. Access is approved by a second person."

### Operations demo flows (pick two or three)

1. **The claim file:** Arjun → Claims → **CLM-104209**. Walk the sections top to bottom: timeline, coverage sheet, documents, communications.
2. **The safety rule:** Arjun → **CLM-104206**. The rules recommend rejection (waiting period), but the claim waits for a named person with authority. Say: "Automation never rejects."
3. **Authority limits:** Deepa Menon or Arjun → **Approvals**. Show a recommendation waiting for someone with a higher limit.
4. **Cashless clock:** Dr. Kavita Shah → **Medical officer**. Show the countdown on a pre-authorisation.
5. **Fraud:** Vivek Nair → **Fraud alerts** → scroll to the **Network view** rings → open **CLM-104205**.
6. **Underwriting:** Manish Jain → **Underwriting** → **PRP-4001** → why it was referred and the decision options.
7. **Customer dispute:** Arjun → **CLM-104208** → **Deduction disputes** card.
8. **Regulator figures:** Arjun → **Regulatory report** → Export CSV.

---

## 7. Control console (`/admin`)

### Who is who
The admin team is split by job, so no single admin controls everything. Each card sees different menu items.

| Card | Job | Main pages |
| --- | --- | --- |
| Admin: Rules | Rules configurator | Rules studio, Plans & pricing |
| Admin: Thresholds | Threshold owner | Thresholds, Plans & pricing |
| Admin: Templates | Template admin | Templates |
| Admin: Models | Model owner | Model registry, Plans & pricing |
| Admin: Users | User and role admin | Users & roles, Access reviews, Import policyholders |
| Admin: Security | Security admin | Users & roles, Access reviews, Audit explorer, System health |
| Admin: Network | Network admin | Partner network |
| Admin: Integrations | Integration admin | System health |
| Compliance Auditor | Auditor | Everything, read only |

Every admin also has **Dashboard** and **AI insights**.

### How a change goes live (the key idea of this portal)
Nothing is edited in place. Every rule, limit and message is **versioned**:
1. **Draft:** an admin writes a new version and gives a reason.
2. **Test:** a replay test re-runs recent real decisions against the draft and shows what would have changed.
3. **Approve:** a **different person** with the right role approves it. The author cannot approve their own change.
4. **Schedule:** it goes live from a chosen date. The old version is kept, and every decision records which version it used.
5. **Emergency change:** needs a **third** person (auditor, security admin or claims manager) before it goes live.

Who can approve what: thresholds by the threshold owner or the claims manager; rules by the rules configurator, the compliance auditor or the claims manager; templates by the template admin or the compliance auditor.

**Say this:** "Nobody can change how claims are decided on their own. Every change is tested on real past claims, approved by a second person and recorded with its version."

### Overview

#### Dashboard (`/admin`)
- **What you see:** pending work, configuration changes in progress, configuration in force, audit activity and sign-in security.
- **Say this:** "The admin's home page: what is waiting for approval and what is live."

#### AI insights (`/admin/assistant`)
- **What you see:** a chat that answers questions from live records, such as "How many users are there?". It names the records it used.
- **Say this:** "AI explains and drafts. It never decides an amount or an outcome."

### People

#### Users & roles (`/admin/users`)
- **Who:** Admin: Users, Admin: Security.
- **What you see:** every account grouped by kind (customer, partner, staff, admin), the most held roles, sign-in security and recent sign-ins.
- **What you do:** **add a user**, or **manage a user**: grant or revoke a role, set their lines of business and regions, and make the account active or inactive.

#### Access reviews (`/admin/access`)
- **Who:** Admin: Security, Admin: Users.
- **What you see:** the **recertification queue** (people whose access must be re-confirmed regularly), **role grant approvals** (role requests from managers), campaign progress and recent decisions.
- **What you do:** keep or remove access, approve or refuse role requests.
- **Say this:** "Access is reviewed on a schedule, so people who changed jobs do not keep old permissions."

#### Import policyholders (`/admin/users/import`)
- **Who:** Admin: Users, Admin: Security.
- **What you see:** upload an Excel or CSV file of policyholders (templates provided), past batches and the rules for an import.
- **What you do:** upload a file, review each row (contact details masked, reveal is logged), then a **second person** approves the batch.
- **Say this:** "Bulk onboarding still needs two people, and personal data stays masked."

### Decisioning

#### Rules studio (`/admin/rules`)
- **Who:** Admin: Rules.
- **What you see:** each rule set (the rules behind claim and underwriting decisions), its versions, which one is live, and recent changes.
- **Say this:** "Only one version is live, and each decision records the exact version it used."

#### Thresholds (`/admin/thresholds`)
- **Who:** Admin: Thresholds.
- **What you see:** the caps, limits and sampling rates decisions run on (for example the most a claim can be paid automatically), and how changes go live.
- **What you do:** draft a new value, run the replay test, send for approval.
- **Say this:** "If we lower the automatic payment limit, the replay test shows exactly which past claims would have gone to a person instead."

#### Templates (`/admin/templates`)
- **Who:** Admin: Templates.
- **What you see:** every message customers and partners receive (SMS, WhatsApp, email), in English and Hindi, each with a business owner, plus changes in progress.
- **Say this:** "Even the wording of a message goes through approval."

#### Model registry (`/admin/models`)
- **Who:** Admin: Models.
- **What you see:** every model (fraud, likelihood to renew and so on) and where it is in its lifecycle: the **champion** (live) and any **shadow** model being tested quietly on real cases without affecting them. Also the list of every decision point in the system and its governance coverage.
- **Say this:** "A new model runs in shadow first. We compare it with the live one before it is allowed to affect anyone."

#### Plans & pricing (`/admin/plans`)
- **Who:** Admin: Rules, Thresholds or Models.
- **What you see:** the health and motor plans customers can buy, with reference premiums, sum insured ranges, add-ons and motor rates. Changes go through configuration with a second approver.

### Network

#### Partner network (`/admin/network`)
- **Who:** Admin: Network.
- **What you see:** every hospital, garage, surveyor and investigator by **empanelment** state (whether they are approved to work with us), the highest risk scores, partners by region and **rate cards** (agreed prices).
- **Say this:** "We manage the partner network here, including which partners carry the most risk."

### Oversight

#### Audit explorer (`/admin/audit`)
- **Who:** Compliance Auditor, Admin: Security.
- **What you see:** every recorded action: who did what, to which record, when, and why. Volume by day, records touched and the most active people.
- **Say this:** "Every action in all four portals lands here, and nothing in it can be edited or deleted."

#### System health (`/admin/health`)
- **Who:** Admin: Integrations, Admin: Security.
- **What you see:** platform settings, **kill switches**, event volume, work-queue depths and **catastrophe events** (for example a city-wide flood, which groups the related claims together).
- **Say this:** "If floods hit a city, we declare it here, and all the related claims are handled as one event."

### Control console demo flow
1. **Admin: Thresholds** → **Thresholds** → open a threshold → draft a new value → run the test → send for approval.
2. Switch to **Arjun Reddy** (claims manager), who is allowed to approve a threshold, and approve it. Point out that the author could not approve their own change.
3. **Compliance Auditor** → **Audit explorer**: show the draft and the approval, each with a name and a time.

---

## 8. Who to sign in as: cheat sheet

| To show | Sign in as |
| --- | --- |
| Any customer page | Priya Patel |
| Hospital pre-auth and discharge | Anita Rao |
| Garage estimate and repairs | Imran Shaikh |
| Survey | Ramesh Deshpande |
| Fraud field work | Farah Khan |
| Agent book and renewals | Suresh Kumar |
| Most operations pages, in one card | Arjun Reddy |
| Working a claim | Sanjay Gupta |
| Cashless pre-auth decisions | Dr. Kavita Shah |
| Fraud alerts | Vivek Nair |
| Payments | Pooja Agarwal |
| Underwriting (PRP-4001) | Manish Jain |
| Complaints | Ritu Saxena |
| Renewals and retention | Kiran Rao, Sneha Pillai |
| Policy-change requests | Neha Joshi |
| Rules, thresholds, templates, models | Admin: Rules, Thresholds, Templates, Models |
| Users and access | Admin: Users or Admin: Security |
| Audit trail, anything read only | Compliance Auditor |

---

## 9. Words you will hear

| Word | Simple meaning |
| --- | --- |
| Adjudication | Checking a claim's bills against the policy and deciding what is payable. |
| Assessment | The same idea for motor claims: deciding what repair cost is payable. |
| Authority limit | The largest amount a person may decide alone. Above it, the claim goes up. |
| Review committee | A group that decides the biggest claims, above a manager's limit. |
| Maker-checker (four eyes) | One person prepares, a different person approves. |
| Coverage sheet | The line-by-line list of a bill: paid or deducted, with the clause. |
| Deduction | Part of a bill not paid, always with a reason. |
| Pre-authorisation | A hospital asking for approval of cashless treatment before or at admission. |
| Enhancement | A hospital asking for more money than first approved. |
| Loading | Extra premium for a customer with extra risk. |
| Straight-through processing (STP) | A claim decided and paid fully automatically because it is simple and clean. |
| Empanelment | A hospital or garage being approved to work in the insurer's network. |
| Rate card | Prices agreed between the insurer and a partner. |
| Claims-to-renewal (C2R) | Using what happened in a customer's claims to shape their renewal offer and outreach. |
| Propensity | The model's estimate of how likely a customer is to renew. |
| Champion and shadow model | The live model, and a new one tested quietly beside it. |
| Kill switch | A switch that sends every case at one decision point to a person instead of the automation. |
| Replay test | Re-running past real decisions against a proposed change to see its effect. |
| Reconciliation break | A payment where the bank's record and ours do not match. |
| Recertification | Regularly re-confirming that each person still needs their access. |
| Catastrophe event | A large event, like a flood, that causes many related claims. |
| Grievance Officer, Bima Bharosa, Ombudsman | The complaint ladder: the insurer first, then the regulator's portal, then the independent Insurance Ombudsman. |
| IRDAI | India's insurance regulator. |
