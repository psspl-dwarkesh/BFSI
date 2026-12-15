# Abhaya Insurance portal: demo guide

One page to read before the demo. Plain English, high level.

Live site: https://abhaya-insurance-prakash-infotech.vercel.app

---

## 1. What this is, in one paragraph

Abhaya is an online portal for a health and motor insurer in India. It handles two big jobs end to end:

- **Claims**: from the moment someone reports a hospital stay or a car accident, to the day the money is paid.
- **Renewals**: from the reminder before a policy ends, to the new policy being issued.

The two are linked. What happened in a customer's claims this year shapes their renewal offer next year.

Everyone who touches a claim works in the same system, each through their own door. That includes the customer, the hospital, the garage, the surveyor, the insurer's staff and the admin team. Every step is recorded, so nobody has to chase anyone on the phone to ask "where is my claim?"

---

## 2. Insurance basics (so the words make sense)

| Word | Simple meaning |
| --- | --- |
| Policy | The contract. You pay a premium, the insurer covers you up to the sum insured. |
| Premium | The yearly price of the policy. |
| Claim | A request for money after something happened (hospital stay, car damage). |
| Cashless claim | The hospital or garage is in our network. We pay them directly; the customer pays little or nothing. |
| Reimbursement claim | The customer pays first, then uploads bills and we pay them back. |
| Pre-authorisation (pre-auth) | The hospital asks us "will you cover this treatment?" before or at admission. There is a time limit to answer. |
| Surveyor | An expert who inspects a damaged car and estimates the repair cost. |
| Deduction | Part of a bill we do not pay (for example, items the policy does not cover). We always explain why. |
| STP (straight-through processing) | A simple, clean claim that the system approves and pays automatically, without waiting for a person. |
| Renewal | Continuing the policy for another year. |
| No-claim bonus | A reward (more cover or lower price) for a year without claims. |
| IRDAI | India's insurance regulator. It sets deadlines and rules insurers must follow. |
| Maker-checker | One person prepares a sensitive action, a different person approves it. |

---

## 3. The four doors

| Door | Address | Who uses it | What they do |
| --- | --- | --- | --- |
| Customer portal | `/c` | Policyholders | See policies, start and track claims, renew, buy a plan, pay, ask AI insights, raise a complaint. English and Hindi. |
| Partner portal | `/p` | Hospitals, garages, surveyors, agents, investigators | Only the cases assigned to them: pre-auth requests, discharge, repair estimates, surveys, bookings. |
| Operations workbench | `/ops` | Claims, medical, motor, renewal, underwriting and fraud staff, managers | Work queues, decide claims, approve payments, check fraud alerts, run renewals and retention, team scorecard. |
| Control console | `/admin` | Admin team | Rules, thresholds, message templates, users and access, AI models, audit log, AI insights. |

Public pages without login: the welcome page `/`, report a claim without an account `/report`, and `/transparency` (how decisions are made).

---

## 4. How to sign in during the demo

1. Open the live site and click **Sign in**.
2. Under **Sign in as a role**, click a person's card. No password is needed for these cards.
3. To switch to another role, use **Switch role** at the top of any portal, or go back to the sign-in page. It now shows who you are signed in as, with a **Continue** button and the role cards to switch.

Main people to use:

| Card | Portal | Use it to show |
| --- | --- | --- |
| Priya Patel (Policyholder) | Customer | The customer's view, claims, renewal, AI insights, photo fill |
| Anita Rao (Hospital insurance desk) | Partner | A hospital raising a cashless claim |
| Sanjay Gupta (Claims processor) | Operations | Working a claim |
| Arjun Reddy (Claims manager) | Operations | Approvals, dashboards, team scorecard |
| Administrator | Control console | Rules, thresholds, templates, users, network and the audit trail |

These five are the only cards and the only people in **Switch role**. Specialists open from a link: medical officer `/sign-in?as=ops-medical`, finance `/sign-in?as=ops-finance`, underwriter `/sign-in?as=ops-underwriter`.

---

## 5. Suggested demo route (about 25 to 30 minutes)

Tell it as **one customer's story**, then show who works behind the scenes.

### Part A. The customer (Priya), 8 minutes
1. **Dashboard** (`/c`): her policies, open claims and what she needs to do next, in one place.
2. **Claims → CLM-104301**: a cashless hospital claim paid on 15 Dec with one deduction. Show the timeline and the settlement sheet: "We paid ₹43,000 of ₹45,000. Here is why." The ₹2,000 non-medical line was questioned with **Question this line** and answered by a manager who did not decide the claim.
3. **Claims → CLM-104218**: a small day-care claim that was **approved and paid automatically** (STP).
4. **Start a claim** (`/c/claims/new`): upload a photo of a hospital bill. The portal **reads the photo** and fills the form: dates, hospital, amount and diagnosis. Keep one clear bill photo ready on your desktop.
5. **AI insights** (`/c/assistant`): click "What is the status of my claim?". It answers only from her own records and names the record it used. **Talk to a person** hands the chat to a human.
6. Switch the language to **हिन्दी** for a few seconds to show the whole portal works in Hindi.
7. **Renew**: her renewal offer, with a clear reason if the premium changed.
8. **Plans**: compare plans and buy one online.
9. **Policy changes** (`/c/requests`): ask to correct a detail, add a member or vehicle, or cancel. The request goes to the service team and the customer can track it.

### Part B. The partner (Anita, hospital), 4 minutes
1. **Worklist**: only the cases assigned to her hospital.
2. **Pre-auth**: raise or update a cashless request. The insurer's response clock is visible.

### Part C. Operations (Sanjay, then Arjun), 8 minutes
1. **Claims queue**: claims sorted by urgency, with the deadline clock.
2. Open a claim: documents, coverage check, fraud score, and the decision.
3. **Key point:** the system may approve or pay, but it **never rejects or cuts a claim on its own**. CLM-104206 shows a rejection that is only *recommended* and waits for a named person with authority.
4. **Approvals**: payments above a limit need a second person (maker-checker).
5. **Fraud**: alerts with reasons, sent to an investigator. The **Network view** draws rings where two or more claims share a policyholder, hospital, garage or bank account and at least one is flagged.
6. **Customer 360** (`/ops/customers`): search a customer by name, number, email or mobile, then see their policies, claims, renewals, complaints and requests on one screen, with sensitive details masked.
7. **Deduction disputes**: on a claim where a customer questioned a deducted line, a reviewer who did not decide the claim answers it. Show the card on CLM-104208.
8. **Service requests** (`/ops/requests`): the queue of customer policy-change requests, completed or rejected with a note to the customer.
9. **Regulatory report** (`/ops/reports`): settlement ratio, settlement time and grievance figures for the last 12 months, counted live, with CSV and print export.
10. **Underwriting → PRP-4001**: a new policy application referred for human review.
11. **Dashboards / Scorecard**: how the team and the automation are doing.

### Part D. Control console (Admin), 5 minutes
1. **Rules and thresholds**: change a limit. The change needs a second admin to approve it before it goes live.
2. **Plans and pricing** (`/admin/plans`): the plan catalogue customers can buy and the reference prices they are quoted from.
3. **Templates**: the messages customers get, in English and Hindi.
4. **Models**: which AI model version is live (champion) and which is being tested quietly (shadow).
5. **AI insights**: ask "How many users are there?" and get an answer from live records.
6. **Audit**: every action, who did it and when.

### Close, 2 minutes
Open `/transparency`: how decisions are made and what rules protect the customer.

---

## 6. What is real and what is stood in

Be honest if asked. This is the current state of the live site.

| Area | State today |
| --- | --- |
| Portals, workflows, records, statuses, audit | Real. Everything runs on a real database. |
| Customer 360, deduction disputes, policy-change requests, plans, regulatory report, fraud network | Real. Built on the same records and the same safety rules. |
| Reading documents and photos (OCR) | Real. The text is read from the uploaded file, not made up. |
| Sign-in | Real accounts. Role cards are a one-click shortcut for showing the portal. |
| English and Hindi | Real across the customer and partner portals. Staff screens are in English. |
| AI insights | Real answers from the database. Answers are built by rules from the records; no external AI service is connected on the live site yet. |
| Core policy system | Connector built. On the live site no insurer system is connected, so it uses its own policy records. |
| SMS, WhatsApp, email | Connectors built (WhatsApp, Twilio, MSG91, Resend). No keys on the live site, so messages are recorded but not actually sent. |
| Bank account check, payouts, payment gateway, vehicle registry (VAHAN), licence check, virus scan | Stood in by built-in stand-ins that behave like the real services. Connecting real ones needs the insurer's accounts and approvals. |

---

## 7. Rules that make it safe (good talking points)

1. Automation can approve or pay. It never rejects or reduces a claim. That always needs a named person with authority.
2. Money, decisions and history can only be added to, never edited or deleted.
3. Sensitive actions need two people (maker-checker): payments, bank changes, rule changes, rejections.
4. Every automatic decision stores which rule or model made it, its version and its inputs.
5. Medical, ID and bank details are hidden by default. Every "reveal" is logged with a reason.
6. Partners see only the cases assigned to them. This is checked on the server, not just hidden on screen.
7. AI explains and drafts. It never produces an amount or a decision.
8. Card numbers never touch our servers.

---

## 8. Likely questions and short answers

| Question | Short answer |
| --- | --- |
| Is this a product or custom build? Price? Who owns the code? | "Let me confirm that with the team and come back to you." (Agree these with Hetal and Manish first.) |
| Can it connect to our core system? | Yes. Each outside system sits behind its own connector. Connecting means swapping the connector, not rewriting the portal. |
| Which AI do you use? Is our data safe? | AI only explains and drafts. Decisions come from versioned rules and models that people approve. Data stays in the insurer's environment. |
| How does document reading work? | It reads text from the photo or PDF and fills the form. If it cannot read it, it says so and a person checks it. It can be switched to a cloud service such as Azure Document Intelligence if the insurer prefers. |
| Does it follow IRDAI timelines? | Deadlines (like the pre-auth and settlement clocks) are tracked on each claim and shown to staff before they are missed. Exact figures are set by the insurer in configuration. |
| How long to go live? | Ask first: which lines of business, how many claims a month, which systems they use today. Then give a phased answer. |
| Mobile? | The portal works on phones. WhatsApp claim updates are built and need the insurer's WhatsApp account. |

Ask before you answer: size of the insurer, current systems, biggest pain today. Then show the part of the portal that solves it.

---

## 9. Checklist for tomorrow morning

- [ ] Open the live site once, about 10 minutes before. The first load after a quiet period is slower.
- [ ] Use a fresh browser window (or Incognito) so no old sign-in gets in the way.
- [ ] Sign in as Priya once and open her dashboard to warm it up.
- [ ] Keep one clear hospital bill photo on the desktop for the photo-fill step.
- [ ] Close the "Watch overview" video box if it opens, unless you want to play it.
- [ ] **Do not re-seed the database on the day.** It rebuilds all data for about a minute, and pages show errors while it runs.
- [ ] Do not push code on the day. Every push to `main` redeploys the live site.
- [ ] Keep this guide open on a second screen.

---

## 10. What to build next

Ordered by what matters most for a real insurer.

### Must have before a real customer uses it
1. **Separate databases.** Today local development and the live site share one database, and a re-seed wipes everything. Give the live site its own database, plus a staging copy.
2. **Staging step before live.** Every push to `main` goes straight to the live site. Add a staging site and promote to live only after a check.
3. **Real login for customers.** Mobile OTP or the insurer's single sign-on. Turn off the one-click role cards in production.
4. **Real payment rails.** Payment gateway for premiums, bank account check (penny-drop) and payouts for claims. These need the insurer's bank and gateway accounts.
5. **Messaging keys on the live site.** SMS, WhatsApp and email are built but not switched on.
6. **Connect the insurer's core policy system.** The connector exists; it needs their API details.
7. **Monitoring and alerts.** Error tracking, uptime checks and alerts when a deadline or payout fails.
8. **Security testing.** An external penetration test and a data protection (DPDP Act) review before real data.

### Should have
9. **Faster first load.** Move document reading into its own small service so the rest of the site starts faster after a quiet period.
10. **Vehicle and licence checks (VAHAN, Sarathi)** and a real virus scan for uploads.
11. **AI service for wording.** Connect an AI service so AI insights replies sound more natural. Facts and amounts still come from the records.
12. **Hindi for staff screens.** The customer and partner portals are bilingual; the operations workbench and control console are English only.
13. **More regulator reports.** The settlement and grievance report is built (`/ops/reports`); add the remaining IRDAI returns from the same data.
14. **Load testing.** Check speed with thousands of claims a day.

### Nice to have
15. More languages (Marathi, Tamil, Bengali and others).
16. A mobile app wrapper, if the insurer wants one in the app stores.
17. Data retention and archiving rules (how long each record is kept).
