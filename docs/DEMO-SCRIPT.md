# Abhaya portal: 60-minute presenter script

For an audience that has run claims, cashless desks, underwriting and renewals for years. They will judge you on two
things: do you speak their language, and does the portal do what a real desk needs. This script gives you both.

Live site: https://abhaya-insurance-prakash-infotech.vercel.app. Short guide: [DEMO-BRIEF.md](DEMO-BRIEF.md).

Rehearsal: [demo-video/abhaya-demo-rehearsal.mp4](../demo-video/abhaya-demo-rehearsal.mp4) runs the whole demo in about
25 minutes, slides first, then every screen with where to click and what to say. The same words, screen by screen, are
in [demo-video/NARRATION.md](../demo-video/NARRATION.md).

Figures quoted below as "configured" are the live configuration values in this portal (thresholds, clocks, authority
limits). Say "as configured" when you use them. Do not quote a regulation number you are not sure of; say "as the IRDAI
master circular requires" instead.

---

## 1. Fifteen minutes before

### Set up the screens

| Do | Why |
| --- | --- |
| Pause every other Claude or coding session working on this repository | Another session pushes to `main` every 20 minutes or so. Each push redeploys the live site and uses the daily deploy limit |
| Browser 1 (normal window): staff and partners | Anita, Sanjay, Arjun, Administrator and the specialist links |
| Browser 2 (private window): Priya only | The customer stays signed in beside the staff view. One browser holds one person |
| Open the site once in each browser | The first load after a quiet spell is slower |
| Sign in as Priya in browser 2 and open her home | Warms the customer pages |
| Close the "Watch overview" pill if it is in the way | It is a button, not a popup |
| Keep a clear hospital bill photo on the desktop | For the photo-reading step |
| Keep this file and DEMO-BRIEF.md on a second screen | |

### The five people (sign-in cards and Switch role)

| Person | Door | Use for |
| --- | --- | --- |
| Priya Patel, policyholder | Customer `/c` | Cover, claims, settlement sheet, renewal, Hindi |
| Anita Rao, hospital insurance desk, Sunrise Multispecialty Hospital | Partner `/p` | Pre-auth, discharge bill, payments to the hospital |
| Sanjay Gupta, claims processor | Operations `/ops` | His queue, the claim file |
| Arjun Reddy, claims manager | Operations `/ops` | Approvals, disputes, team, dashboards, renewals, retention |
| Administrator | Admin `/admin` | Rules, thresholds, templates, users, network, models, audit |

Specialists are not on the cards. Open them by link in browser 1:

| Link | Person | When |
| --- | --- | --- |
| `/sign-in?as=ops-medical` | Dr. Kavita Shah, medical officer, authority ₹3 lakh | A pre-auth the rules referred |
| `/sign-in?as=ops-finance` | Pooja Agarwal, finance officer | Releasing a payment, reconciliation |
| `/sign-in?as=ops-underwriter` | Manish Jain, underwriter | PRP-4001, a referred proposal |
| `/sign-in?as=partner-garage` | Garage desk | Only if the audience is motor heavy |

### Which e-card to use today

| E-card | Patient, policy | Use today? |
| --- | --- | --- |
| ECARD-5004-1 | Lakshmi Iyer, ABHP-5004 senior plan | Yes. First choice for the fast path. Checked on 15 Dec: her risk score for this request is low (0) |
| ECARD-5003-2 | Anjali Verma, ABHP-5003 family | Yes, for the people path. With "Other treatment (no agreed package)" it always goes to a medical officer |
| ECARD-5001-1 / 5001-2 | Aarav and Sita Sharma, ABHP-5001 | No. Used today for CLM-104302 |
| ECARD-5002-1 | Priya Patel, ABHP-5002 | No. Used today for CLM-104301 |
| ECARD-1 | Meena Nair, ABHG-7001 group | No. Used today for CLM-104303 |

Two cashless claims on one policy within 24 hours are flagged as a possible duplicate and go to a person. That is
correct behaviour. If it happens, say so and show it.

### Traps

- **Pre-filled fields.** Picking a package fills stay and estimate. Typing into those boxes adds to the number already
  there (45000 becomes 4500045000). Leave them, or select all and retype.
- **Everything is real data.** The live site and local copies share one database. Never run `npm run db:seed` today:
  it wipes the database.
- **Do not push code during the demo.** A push redeploys the live site.

### Ready-made records (your fallback if anything is slow)

| Record | Shows |
| --- | --- |
| CLM-104303 | Fast path with automatic payment: rules authorised pre-auth and discharge, and ₹45,000 was paid with nobody releasing it (PAY-88106) |
| CLM-104302 | Fast path today: rules authorised pre-auth and discharge, paid ₹45,000 (released by finance while the old bank break was open) |
| CLM-104301 | People path today: medical officer, line-by-line bill, ₹2,000 non-payable deducted with clause, customer questioned it, manager answered |
| CLM-104218 | Small claim approved and paid straight through, ₹12,400 |
| CLM-104206 | Repudiation recommended (waiting period, clause 4.2), waiting for the review committee: the machine never rejects |
| CLM-104208 | Room-rent deduction and a customer dispute |
| CLM-104212 | Appeal with new evidence, only someone outside the original decision can decide it |
| CLM-104205, CLM-104217 | Under fraud investigation |
| CLM-104209 | Hospital payment the bank had not confirmed. On 15 Dec finance confirmed it with the bank's own reference and resolved the break: now Paid |
| PA-104201 | Pre-auth past its 1-hour promise: shown "Breached" in red |
| PRP-4001 | New proposal referred to the underwriter |
| CUST-10003 (search "Rahul") | Customer 360 |

---

## 2. Run of show (60 minutes)

| Min | Block | Signed in |
| --- | --- | --- |
| 0 to 3 | Opening | Nobody (welcome page) |
| 3 to 8 | How the business maps to the four doors | Nobody |
| 8 to 16 | The customer | Priya (browser 2) |
| 16 to 24 | Live cashless claim, fast path | Anita |
| 24 to 32 | People path and the final bill | Anita, Dr. Kavita Shah |
| 32 to 37 | Payments and controls | Pooja (finance), Arjun |
| 37 to 42 | Settlement transparency and a dispute | Priya, Arjun |
| 42 to 47 | Renewals and claims-to-renewal | Priya, Arjun |
| 47 to 53 | Control console | Administrator, Arjun |
| 53 to 57 | Stack, AI and integrations | Any |
| 57 to 60 | Questions (extend if the room wants) | |

### 0 to 3. Opening

Open `/` (welcome page).

- Say: "You know where a claim really gets stuck: the hospital waiting for a pre-auth reply, the customer calling to
  ask where the money is, the deduction nobody can explain, the renewal lost because of last year's claim."
- Say: "Abhaya is one record of policies, claims, payments and renewals, with four doors into it. Each person sees
  only their part, and every step carries a clock and a name."
- Say: "I will run one cashless claim live, end to end, then show the controls you would ask about in an audit."

### 3 to 8. The business, door by door

Stay on `/`. Point at the four doors.

| Their world | Door | What happens there |
| --- | --- | --- |
| Policyholder, nominee, family | Customer `/c` | Cover, claims, settlement sheet, renewal, complaints. English and Hindi |
| Network hospital TPA desk, garage, surveyor, agent, field investigator | Partner `/p` | Only their own assigned cases: pre-auth, enhancement, discharge, estimates, surveys, renewals book |
| Claims, medical, motor, finance, SIU, renewals, grievance, managers | Operations `/ops` | Queues sorted by the nearest promise, decisions within authority, payments, fraud, retention |
| Product, IT, compliance | Admin `/admin` | Rules, limits, messages, models, users, audit. Nothing goes live without a second person |

Also open `/report` for five seconds: "Intimation without an account, for anyone at the scene."

- Say: "The authority matrix is configured, not hard coded: processor up to ₹50,000, senior processor up to ₹2 lakh,
  claims manager up to ₹10 lakh, above that the review committee. Each person also carries their own limit."
- If they ask "Is this a TPA system or the insurer's own?": "It is the insurer's own platform. The hospital desk door
  is what a TPA desk uses today; the insurer can run it in-house or give a TPA that door."

### 8 to 16. The customer (Priya, browser 2)

1. **Home** `/c`: policies, open claims, next renewal (14 Jan 2027), unread messages.
2. **Policies** → ABHP-5002: benefits in plain words, waiting periods, sub-limits, exclusions, bonus. Print.
3. **Claims** `/c/claims`: "Paid ₹43,000 of ₹45,000" on CLM-104301. Open it: the timeline.
4. **Start a claim** `/c/claims/new`: upload the bill photo. The form fills the hospital, dates, diagnosis and bill
   total it can read clearly, and says so under each field. Check them, do not submit.
5. **Find a hospital or garage** `/c/network`: map, filter "Cashless".
6. Switch to **हिन्दी** at the top: the same pages in Hindi. Switch back.

- Say: "The customer never has to call to ask where the claim is. The timeline answers that, in Hindi too."
- Say: "Bill fields come from the photo itself, not from what someone typed. A field it cannot read clearly stays
  empty, and the customer checks every field before submitting."
- Say: "Waiting periods, sub-limits, co-pay and moratorium are written the way the policy wording means them, so the
  customer knows before admission what will and will not be paid."
- If they ask about claim intimation channels: "Web, phone, the hospital desk, and `/report` without an account. Each
  creates the same claim record with the same clock."

### 16 to 24. Live cashless claim, fast path (Anita)

Browser 1, sign in as **Anita Rao**. **Pre-authorisation** `/p/preauth`.

1. E-card **ECARD-5004-1**, **Find the patient**. Policy, plan and policyholder appear: pick Lakshmi Iyer.
2. Procedure **Dengue fever medical management**. Leave the pre-filled stay and estimate (₹45,000, 4 days).
3. Diagnosis "Dengue fever with low platelets", plan "IV fluids, platelet monitoring and supportive care".
4. **Send cashless request**. Note the claim number.

Expected: "Cashless authorised" in seconds under the agreed package. If it says "Sent to a medical officer", go
straight to the people path below; that is the system working.

- Say: "The desk never types policy details. The card finds the policy, and only insured members can be picked."
- Say: "Inside the agreed package and the configured straight-through cap of ₹1 lakh for cashless, the rules
  authorise it. Outside it, a doctor sees it with the reasons listed. The 1-hour pre-auth clock started at submit, with
  escalation at 45 minutes, as configured."
- Say: "Straight-through claim approvals are sampled for audit after the fact, 10% as configured, and capped per day as
  configured, so a bad rule cannot run away with money."

Then **Discharge & billing** `/p/discharge`, pick the new claim:

5. Final bill ₹45,000, room rent ₹3,000 a day, 4 days.
6. Lines: Room rent "General ward, 4 days", quantity 4, ₹12,000; Medicines ₹31,000; Non-medical items "Attendant food
   and toiletries" ₹2,000 (use **Add a line**). Check "Lines match the bill total" (₹45,000).
7. Open **Confirm and submit the final bill** → **Request discharge authorisation**.

Expected: line-by-line result, ₹2,000 not payable with "Policy wording §7.1 (Non-payable items, IRDAI List I)". It may
be authorised at once or go to the medical officer (it went to a person on CLM-104301 today).

- Say: "The 3-hour discharge clock is on screen, escalating at 150 minutes. The final bill is adjudicated line by
  line against the policy: non-payables first, then consumables, package cap, room and ICU limits, then proportionate
  deduction on room-linked charges only. Never on medicines or implants."
- If they ask about enhancement: "Same desk, **Request an enhancement** on an approved admission, its own 1-hour
  clock, same rules and same audit."

### 24 to 32. People path (Anita, then the medical officer)

Back on **Pre-authorisation**: **ECARD-5003-2**, pick Anjali Verma, procedure **Other treatment (no agreed
package)**, diagnosis "Viral pneumonia", plan "IV antibiotics and oxygen support", stay 5, estimate 60000. Send.

Expected: "Sent to a medical officer" with the reasons (no agreed package, plus the risk score if it is not low).

Browser 1 → `/sign-in?as=ops-medical` → **Medical officer** `/ops/medical`.

1. Point at the countdown and at **PA-104201** "Breached": "This is what a missed promise looks like. Managers see it
   too."
2. Open the new request → **Decide this request** → **Authorise**, amount, one line of clinical reasoning → Authorise.
3. Show the other two choices without using them: **Raise a query to the hospital**, **Recommend denial**.

- Say: "The doctor can authorise. A denial is only a recommendation: it goes to a claims manager. The machine never
  refuses and never cuts; an adverse decision always has a named person with authority."
- Say: "Every decision stores who or which rule decided, the rule version and the inputs. That is your IRDAI audit
  trail and your grievance defence."
- If they ask about authority: "Each person carries a limit. Approve above your limit and it goes to Approvals for
  the claims manager, and above his limit to the committee. A recommended rejection always goes to the manager and
  then the three-member committee."

Optional (1 minute): Arjun → **Approvals** `/ops/approvals` → CLM-104206 "Repudiation, waiting period, clause 4.2,
waiting for the committee".

### 32 to 37. Payments and controls (finance, then Arjun)

Browser 1 → `/sign-in?as=ops-finance` → **Payment operations** `/ops/payments`.

Expected: the fast-path payment is already **Paid**, with a bank reference, and nobody released it. That was checked
live on 15 Dec with CLM-104303 (PAY-88106).

- Say: "Straight-through payments within the auto-release ceiling of ₹1 lakh go to the bank by themselves, but only to
  a verified account in the payee's own name with no open reconciliation break."
- Say: "Anything a person decided waits here for finance. Whoever creates a payment can never release it, and finance
  is kept apart from the claims team. The server checks it, not the screen."
- If a payment shows **Waiting for release** (the people-path claim): **Release** → **Release now**. Status Paid, bank
  reference shown.

Then **Reconciliation breaks** at the bottom of the page. It is empty today: finance cleared the last break before the
demo.

- Say: "Anything we sent that is not in the bank's file after 2 hours becomes a break owned by finance, and
  automation stops paying that account until it is resolved. Finance confirms it against the bank's own reference,
  and the break closes."
- **Ask the bank** (a one-click check with the bank) is live since 15 Dec. It appears under **Reconcile** on a payment
  that was sent but not confirmed. None is open today, so describe it in one sentence if asked: "Finance asks the bank
  for its record, and the bank's own reference confirms the payment and closes the break."

Also say, without clicking: "Bank accounts are checked by penny drop with a name match; a new or changed account has a
cooling-off period of 2 days, as configured. Late settlement interest at bank rate plus 2% is added without the
customer asking."

- If they ask "What if the bank is down?": "The instruction id is unique, so a retry never pays twice. Unconfirmed
  payments become breaks, and the claim shows payment in progress until the bank answers."

### 37 to 42. Settlement transparency and a dispute (Priya, then Arjun)

Browser 2 (Priya) → **Claims** → CLM-104301 → **Settlement**.

1. Claimed ₹45,000, approved ₹43,000, deducted ₹2,000, paid ₹43,000 with the bank reference.
2. Each line: paid, deducted, why, and the clause.
3. **Does a deduction look wrong?** → already answered on this claim. On a fresh claim, show **Question this line**.

Browser 1 → Arjun → `/ops/claims/CLM-104301` → **Deduction disputes**: the question, the 48-hour due date, outcome
"Upheld" with the answer.

- Say: "'We paid ₹43,000 of ₹45,000. Here is why.' No 'as per terms and conditions'. That one sentence removes most
  grievance calls."
- Say: "A dispute is answered by someone who did not decide the claim, within 48 hours. Deduction stands, full refund
  or part refund; a refund becomes a new payment through the same maker-checker."
- If they ask about grievances: "Separate desk with a 14-day clock as configured, and the customer sees the ladder:
  our grievance officer, then Bima Bharosa, then the Insurance Ombudsman."

### 42 to 47. Renewals and claims-to-renewal (Priya, then Arjun)

Browser 2 (Priya) → **Renew** `/c/renew`: the offer, and the reason if the premium changed.

Browser 1 (Arjun) → **Retention** `/ops/retention`, then **Renewal campaigns** `/ops/renewals`.

- Say: "The biggest predictor of a lapse is a bad claim experience. Priya has a claim with a deduction, a recommended
  repudiation and a breached pre-auth this year, and her renewal is 30 days out. That is exactly the customer a generic
  reminder loses."
- Say: "Claims signals feed the renewal risk score: claim open near renewal, rejected or settled well below claimed,
  more than one query, late settlement, open complaint. A red case suppresses generic reminders and gets a named
  retention specialist, the same day while a claim is still unresolved and within two working days otherwise, who
  explains the claim before asking for the renewal."
- Say: "Only service signals are used, never diagnosis. Medical data does not drive marketing."
- Say: "Offers have a budget and a cap: 15% discount cap, 10% for seniors, a 10% control group, as configured. The
  next-best action is versioned like any rule."
- If they ask about NCB: "Motor NCB slabs 20, 25, 35, 45, 50% are product rules; health shows the cumulative bonus
  earned on the policy page."

### 47 to 53. Control console (Administrator, Arjun as second person)

Browser 1 → **Administrator**.

1. **Thresholds** `/admin/thresholds`: open the claims thresholds. A draft "Raise STP audit sampling to 12%" may
   already be there: use it. Otherwise draft that change. Run the **replay test** (it re-checks recent decisions against the draft), send for
   approval.
2. Switch to **Arjun** → **Approvals** → **Admin changes**: the change waits for him. The author cannot approve their
   own change.
3. **Rules studio** `/admin/rules`: rule sets, versions, which one is live.
4. **Message templates** `/admin/templates`: the same message in English and Hindi, each with a named business owner.
5. **Model registry** `/admin/models`: stage (champion, shadow and others), model owner, business owner, metrics, and governance gaps when there are any.
6. **Audit explorer** `/admin/audit`: today's claim, every step with person or rule, "Chain integrity: Intact".
7. Arjun → **Manager dashboards** `/ops/dashboards`: the **kill switches**.

- Say: "Nobody changes how claims are decided on their own. Draft, replay on real past claims, a second person
  approves, scheduled go-live, and every decision records the version it used."
- Say: "The audit log is append-only and hash-chained. Change one past event and the chain breaks from that point."
- Say: "If a rule misbehaves, the manager switches that automation off from the dashboard. Claims fall back to
  people; nothing is lost."
- If they ask about access: "A role the admin grants is approved by the operations manager, and a manager's grant by the admin. Nobody approves their own. Access reviews
  recertify everyone on a schedule. Medical, ID and bank fields are masked; every reveal is logged with a reason."

### 53 to 57. Stack, AI and integrations

Speak from section 4 below. Show nothing new.

### 57 to 60. Questions

Use section 5. Ask before you answer: "How many claims a month? Which core and TPA systems today? What hurts most?"
Then show the page that answers it.

---

## 3. Why this is different (talking points)

| Point | One line |
| --- | --- |
| Automation approves and pays; it never rejects or reduces | An adverse outcome always needs a named person with authority |
| Every automated decision is explainable | Rule or model id, version and inputs are stored with the decision |
| Deductions name the clause | The customer and the ombudsman see the same reason |
| Clocks are promises, with escalation | Pre-auth 1 hour, discharge 3 hours, settlement 15 days health, 30 days motor, survey report 15 days, grievance 14 days, as configured |
| Partners see only their own cases | Checked on the server, not hidden on screen |
| Sensitive data is masked | Medical, ID and bank fields; every reveal is logged with a reason |
| Money and history are append-only | Payments, decisions, status history, coverage sheets and audit cannot be edited, enforced in the database |
| Two people for anything risky | Payments, payee changes, rejections, rules, limits, templates, role grants |
| Bilingual customer side | English and Hindi across the customer and partner doors |
| Claims and renewals share one record | The renewal team sees the claim experience before it costs a renewal |

---

## 4. Stack and AI (for IT and the curious)

| Layer | What | Why it matters |
| --- | --- | --- |
| Web | Next.js 16 App Router, React 19, TypeScript strict | One codebase, four doors, server-side permission checks on every action |
| Validation | Zod 4 on every input | Bad input is refused at the edge with a plain message |
| Data | PostgreSQL 17 (Supabase), schema `insure`; Supabase Auth for identity | Relational records, history tables, triggers that keep money and decisions append-only |
| Write path | `command()`: one transaction per action, events and audit written with it | No half-done claims; every write has an actor and an audit line |
| Decision engines | Coverage, triage, straight-through, fraud, quote, propensity, next-best action, claims-to-renewal. Pure and versioned, no I/O | Replay tests on past claims, same inputs give the same answer, version stored on each decision |
| Configuration | Versioned live configuration: thresholds, clocks, checklists, authority matrix, templates | Business changes without a code release, under maker-checker |
| Audit | Append-only, hash-chained | Inspection ready |

AI, used where it helps a person and never as the decider:

| Use | How |
| --- | --- |
| Reading bills and documents | OCR (tesseract) reads the uploaded file; fields come from the file, never from what the claim already says. Unreadable means a person checks |
| Damage photos (motor) | When a vision key is configured, a vision model suggests damaged panels from the photos. It is never asked for an amount; prices come from the parts table |
| Assistant (customer and admin) | Answers only from the person's own records and names the record. When an AI key is configured, Claude rewrites the answer in plain words, and a grounding check falls back to the plain answer if the rewrite quotes any amount, date or reference that is not in the records |
| Fraud and renewal models | In the model registry with owner and version; champion and shadow; reasons shown with every score |

Integrations sit behind one adapter per external system: core policy admin system, messaging (SMS, WhatsApp, email),
OCR, bank account verification and payouts, payment gateway, VAHAN, licence and registry lookups, virus scan.
Swapping a provider means swapping the adapter, not rewriting the portal.

**Presenter note, do not put on screen:** connected for real today are OCR, the core policy system adapter (falls back
to the portal's own policy records when no insurer system is configured) and messaging (records the message as not
delivered when no provider key is set). Bank penny drop and payouts, payment gateway, VAHAN, licence and registry
lookups and virus scan run on built-in stand-ins that behave like the real services; connecting the real ones needs the
insurer's accounts and approvals. If asked, say exactly that.

---

## 5. Hard questions from veterans

| Question | Answer |
| --- | --- |
| Is this for a TPA or the insurer? | The insurer's own platform. The hospital desk door is the TPA interface; a TPA can be given that door with scoped access, or the insurer runs it in-house |
| Hospital integration, NHCX? | The hospital desk works in a browser today. Exchange standards such as NHCX are an adapter on the same pre-auth and discharge records; we would scope it with you |
| Core policy admin system? | Adapter built. Policy lookup goes to the core system when configured; otherwise the portal's own records. No double keying |
| Data residency and security? | Runs in the insurer's chosen environment. Masking by default, logged reveals, maker-checker, append-only money tables, hash-chained audit. Card data never reaches our servers. Production would get a penetration test and a DPDP review |
| Scale? | Stateless web tier, Postgres underneath, one transaction per action. Load testing at your volumes is part of the production plan |
| How is a rule change controlled? | Draft, replay on recent decisions, second person approves, scheduled go-live. Old versions kept. Emergency changes need a third person |
| Fraud and SIU? | The model scores every claim with reasons. Alerts go to the fraud team; the fraud team opens an investigation and can send fieldwork to an investigation agency in the partner door; the outcome needs a claims manager's approval. A flag alone never rejects a claim |
| What if automation gets it wrong? | It can only approve or pay, within caps per claim and per day, with post-payment sampling. Kill switches stop any automation at once |
| What if the bank is down? | Unique instruction ids, so no double payment. Unconfirmed payments become reconciliation breaks owned by finance, and that payee is not auto-paid until resolved |
| Appeals and ombudsman? | Appeals are decided by someone outside the original decision; upholding a rejection needs the committee. Grievances run on their own clock with the Bima Bharosa and Ombudsman ladder shown to the customer |
| Audit for an IRDAI inspection? | Every decision carries actor or rule, version and inputs; the audit explorer exports CSV; the regulatory report counts settlement ratio, settlement time and grievances live |
| Hindi and accessibility? | Customer and partner doors in English and Hindi; customer pages built to WCAG 2.2 AA. Staff screens are English today |
| Mobile? | Works on a phone browser at 375 wide. WhatsApp updates are built and need the insurer's WhatsApp account |
| What is real and what is stood in? | Say the presenter note in section 4, word for word |
| Timeline and cost? | Ask first: lines of business, monthly claim volume, current systems. Then a phased answer. Commercial terms: "I will confirm with the team" |

---

## 6. If something fails live

| Problem | Do |
| --- | --- |
| A page is slow on first load | Say "first load after a quiet spell", wait 5 seconds, carry on |
| Fast path goes to a medical officer | That is the people path. Narrate the reasons on screen and decide it as Dr. Kavita Shah |
| "Possible duplicate" | Say "two cashless claims on one policy within 24 hours: correct", use the next e-card |
| A number came out wrong because a field was pre-filled | Do not submit again. Open CLM-104301 or CLM-104302 and tell the same story from the finished record |
| Payment stays "Waiting for release" | Release it as Pooja (`/sign-in?as=ops-finance`) |
| "Ask the bank" not on screen | It only shows on a payment sent but not confirmed, and none is open today. Describe it in one sentence and move on |
| Signed in as the wrong person | Switch role in the header, or `/sign-in?as=...` |
| Sign-in fails | Use the other browser; the cards need no password |
| Site down | Switch to the walkthrough: DEMO-BRIEF.md and PORTAL-WALKTHROUGH.md, and talk through CLM-104301 from this script |
