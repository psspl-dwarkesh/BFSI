# Abhaya demo: what to click and what to say

The words of [abhaya-demo-rehearsal.mp4](abhaya-demo-rehearsal.mp4) (24:16), screen by screen. **Do** is the amber bar in the
video. **Say** is the narration; *(pause)* is a beat to let the screen land. The e-cards to use and the fallback
records are in [docs/DEMO-SCRIPT.md](../docs/DEMO-SCRIPT.md), section 1.

Two browsers: browser 1 for staff and partners, a private window (browser 2) for Priya only. Specialists sign in by link:
`/sign-in?as=ops-medical` (Dr. Kavita Shah) and `/sign-in?as=ops-finance` (Pooja Agarwal).

## 00:00 · Slide 1 of 4

**Do:** Start on the deck, slide 1. Greet the room, give the plan for the hour, then the one-line promise.

**Say:** Good morning, everyone, and thank you for making the time. *(pause)* Most of you have spent years on claims desks, cashless counters and renewal books, so I will not explain insurance to you. I will show you how this portal handles the moments you already know are hard. *(pause)* Here is the plan for the hour. About five minutes on four slides. Then around forty-five minutes inside the live portal, where I will run a real cashless claim from the hospital desk to the payment, and show what the customer, the doctor, finance, the claims manager and the administrator each see. And the last ten minutes are for your questions. *(pause)* The idea, in one line: Abhaya is one record from claim to renewal. Claims intake to settlement, renewal outreach to policy issuance, and the link between the two.

## 00:58 · Slide 2 of 4

**Do:** Slide 2. First how cashless works, then the four doors, then the six steps along the bottom.

**Say:** Let me ground this in how a cashless claim really runs. A policyholder walks into a network hospital. The hospital's insurance desk, very often called the T P A desk, sends a pre-authorisation request with the diagnosis, the treatment plan and the estimate. The insurer has to answer within one hour. If the treatment changes, the desk asks for an enhancement. At discharge, the hospital sends the final bill, and final approval has to come within three hours, so the patient is not kept waiting in a bed. Then the hospital is paid, and the customer should be told exactly what was paid and why. Reimbursement claims run on the same record, with the customer paying first and claiming later. *(pause)* This portal puts four doors on that one record. Policyholders use the customer portal, on web and phone, in English and Hindi. Hospitals, garages, surveyors and agents use the partner portal, and each one sees only its own cases. Claims, medical, finance and renewal teams work in operations. And rules, limits, templates and audit sit in the control console, where nothing goes live without a second person. *(pause)* Along the bottom is the journey I will run live. Pre-auth from the e-card, on a one-hour clock. Rules or a named doctor decide, and a machine never refuses. The final bill is checked line by line, on a three-hour clock. Every deduction names its clause, on the same sheet for everyone. Payments that a person decided are released by a second person, in finance. And the customer sees exactly why, with any question on a deduction answered within forty-eight hours.

## 02:55 · Slide 3 of 4

**Do:** Slide 3. Slow down here: this is the slide claims heads care about most.

**Say:** Before the screens, the rules this system cannot break. Each one comes from how claims go wrong in real life. *(pause)* First, automation may approve or pay. It never refuses or reduces a claim. An adverse outcome always needs a named person with the authority for that amount, for example three lakh rupees for the medical officer and ten lakh for the claims manager. A rejection goes to the review committee. Second, every automated decision stores its rule or model, its version and its inputs. When a customer complains a year later, or an inspector asks, you can show exactly why. Third, two different people for anything risky: payments, payee changes, rule changes and rejections. Fourth, money, decisions and audit are append-only, enforced in the database. Nobody edits history. Fifth, medical, I D and bank details stay masked, and every reveal is logged with a reason. Sixth, a hospital or a garage sees only the records assigned to it, and all of this is checked on the server, not just hidden on the screen. And AI reads and explains. It never produces an amount or a decision.

## 04:19 · Slide 4 of 4

**Do:** Slide 4. Keep the stack short, then switch to the browser.

**Say:** Quickly, the build, for the technology people in the room. It is Next J S and React, in TypeScript, on Postgres. Decision logic sits in versioned engines with no side effects, so the same inputs always give the same answer. Every write goes through one path, in one transaction, with its audit. *(pause)* Each outside system sits behind its own adapter. Document and photo reading works today. The core policy system and the S M S, WhatsApp and email connectors are built and need your keys. Bank checks, payouts, the payment gateway and Vaahan need your own accounts and approvals, so today they run on stand-ins that behave like the real services. *(pause)* I will come back to what a pilot needs at the end. Now, let me show you the portal.

## 05:16 · Welcome page · not signed in

**Do:** Open the live site's welcome page. Point at the four doors.

**Say:** This is the public welcome page of the live portal. Everything you will see today runs on real records, in one database. The four doors are here. *(pause)* Before I sign anyone in, one page that matters for intimation.

## 05:34 · Report an accident · no account needed

**Do:** Show /report: anyone in an accident with an insured vehicle can report it without an account.

**Say:** One more public page. Someone who was in an accident with one of our insured vehicles can report it here, without an account, and our team gets in touch. A policyholder signs in and starts their own claim instead.

## 05:51 · Sign-in · not signed in

**Do:** Second browser (private window): click the Priya Patel card.

**Say:** For today, each person is one click away on the sign-in page. I will sign in as Priya, a policyholder with a family health policy, in a second browser, so she stays signed in beside the staff view.

## 06:06 · Priya Patel · Customer portal

**Do:** Customer home: policies, claims, next renewal and messages on one page.

**Say:** Priya's home shows her policies, her open claims, her next renewal and her messages, in one place. *(pause)* This is the page that cuts calls to the contact centre. The most common question in health insurance is: where is my claim. Here she never has to ask. Every claim shows its status in plain words, and the key steps also reach her as messages.

## 06:34 · Priya Patel · Policy ABHP-5002

**Do:** Policies, then ABHP-5002: benefits, waiting periods and sub-limits in plain words.

**Say:** Her policy page explains the cover the way the policy wording means it. Look at the waiting periods: thirty days for any illness, two years for a list of illnesses such as cataract or hernia, and three years for conditions she had before joining. Each one is marked served or not, for each person on the policy. *(pause)* Sub-limits, co-pay and exclusions are written the same way. The point is that the customer knows before admission what will and will not be paid. Many deduction disputes start with a customer who never understood a sub-limit.

## 07:11 · Priya Patel · Claims

**Do:** Click Claims. Point at CLM-104301: paid ₹43,000 of ₹45,000. Open it.

**Say:** Here are her claims. This one was settled this morning, and the list says it in plain words: we paid forty-three thousand of forty-five thousand rupees. No codes, and no 'adjudicated as per terms and conditions'. Let me open it.

## 07:31 · Priya Patel · Claim CLM-104301

**Do:** Show the timeline, then the settlement sheet. Point at the ₹2,000 line and its clause.

**Say:** The claim page has the timeline, every step with its time, and the settlement sheet. Each bill line shows what the hospital billed, what we paid, what we deducted, and why. *(pause)* Room rent and medicines are paid in full. Attendant food and toiletries, two thousand rupees, are not payable, under section seven point one of the policy wording, the I R D A I list of non-payable items. *(pause)* And just below: does a deduction look wrong? The customer can question any single line, and someone who did not decide the claim must answer within forty-eight hours. That one sentence, we paid this much, and here is why, removes most grievance calls.

## 08:19 · Priya Patel · Find a hospital or garage

**Do:** Find a hospital or garage: filter Cashless.

**Say:** Before an admission, she can find a network hospital or garage near her, on a map, and filter to the ones that offer cashless. The same partner records drive the hospital desk you will see next, so the network list and the cashless desk never disagree.

## 08:38 · Priya Patel · Customer portal in Hindi

**Do:** Switch to हिन्दी at the top. Then switch back to English before you go on.

**Say:** And the same pages in Hindi, at one click. The customer and partner portals work in both languages, including the settlement sheet. Staff screens are in English today.

## 08:52 · Priya Patel · Assistant

**Do:** Assistant: answers from Priya's own records, and hands over to a person when it cannot.

**Say:** There is also an assistant. It answers only from Priya's own records: her cover, claims, documents, payments and renewals, and it names the record it used. It never asks for an O T P, a PIN or a card number. And if she would rather talk to someone, one click hands the conversation to a person. *(pause)* When an AI model is connected, it only rewrites the answer in plain words. If the rewrite quotes any amount, date or reference that is not in her records, the plain answer is shown instead. It never decides anything.

## 09:32 · Priya Patel · Renewal

**Do:** Click Renew: the offer, and the reason for any change in premium.

**Say:** Her renewal is due on the fourteenth of January. The offer explains any change in premium before she pays, for example a lost bonus after a claim. Keep this in mind, because Priya had a difficult claim this year. I will come back to what that does to her renewal.

## 09:52 · Anita Rao · Partner portal (hospital desk)

**Do:** Main browser: sign in as Anita Rao, hospital insurance desk. Click Pre-authorisation.

**Say:** Now the hospital side. Anita runs the insurance desk at Sunrise Multispecialty Hospital. Think of her as the T P A desk. She sees only the patients, claims and payments of her own hospital, and that is checked on the server, not just hidden on the screen. Let me raise a cashless request.

## 10:16 · Anita Rao · Pre-authorisation

**Do:** Type the e-card (today: ECARD-5004-1), press Find the patient, pick the patient.

**Say:** A patient arrives with dengue. Anita types the e-card number from the patient's health card and presses find. The policy, the plan and the insured members appear. She never types policy details, and she can only pick someone who is actually insured. That removes a whole class of queries about wrong member details.

## 10:41 · Anita Rao · Pre-authorisation

**Do:** Pick the dengue package. Leave the pre-filled stay (4 days) and estimate (₹45,000) as they are.

**Say:** She picks the agreed package for dengue medical management. The expected stay and the estimate fill from the package rate the hospital agreed with us: four days, and forty-five thousand rupees. She adds the diagnosis and the treatment plan.

## 10:59 · Anita Rao · Pre-authorisation

**Do:** Click Send cashless request. The 1-hour clock starts. Note the claim number.

**Say:** She sends the request, and the one-hour clock starts, with escalation at forty-five minutes. Below the form is her list: every request with its estimate, the approved amount, the status, and its decision clock.

## 11:16 · Anita Rao · Result

**Do:** Result: Cashless authorised in seconds. (Ready-made fallback: CLM-104303.)

**Say:** And within seconds: cashless authorised. The rules checked that the treatment is an agreed package within its rate, that the risk score is low, and that the amount is within the straight-through cap of one lakh rupees. Everything passed, so the rules authorised it, and the decision stores the rule set, its version and its inputs. If any one check fails, a doctor sees it, with the reasons listed. *(pause)* Straight-through claim approvals are also sampled for audit afterwards, ten percent as configured, and capped per day, so a bad rule cannot run away with money.

## 11:56 · Dr. Kavita Shah · Medical officer

**Do:** Sign in by link: /sign-in?as=ops-medical. Point at the countdowns and the Breached request.

**Say:** This is the medical officer's queue, sorted by the nearest promise. Each request shows its countdown. This one, a request for one lakh forty thousand rupees, is past its one-hour promise. It shows as breached, in red, and the claims manager sees it too. *(pause)* Red is used only for breaches and failures in this portal, so when you see red, something really is late.

## 12:25 · Dr. Kavita Shah · Decide a request

**Do:** Open the request, then Decide this request. Show the choices. Do not submit here.

**Say:** The doctor opens the request and decides. She can authorise an amount, raise a query to the hospital, or recommend denial. *(pause)* A denial is only ever a recommendation. It goes to the claims manager, and then to the three-member review committee. The doctor also has an authority limit: three lakh rupees for Doctor Kavita Shah. Approve above that, and it goes to Approvals for the claims manager. The machine never refuses, and every adverse decision has a named person behind it.

## 13:01 · Anita Rao · Discharge and billing

**Do:** Back to Anita: Discharge and billing. Enter the final bill line by line; lines must match the total.

**Say:** At discharge, Anita enters the final bill line by line: room rent, medicines, tests, and any non-medical items. The lines must add up to the bill total before she can submit, and the three-hour discharge clock starts when she does, with escalation at two and a half hours. *(pause)* Depending on the bill, the rules authorise it at once, or it goes to the medical officer.

## 13:29 · Line-by-line result · CLM-104301

**Do:** The result, line by line: the non-payable item is named with its clause.

**Say:** Here is the result on this morning's claim. Each line is checked against the policy and the package in a fixed order: non-payable items first, then consumables, the package cap, room and I C U limits, and only then any proportionate deduction, which applies to room-linked charges and never to medicines or implants. *(pause)* Here, room rent and medicines are paid in full. The two thousand rupees of non-medical items are not payable, and the same clause is shown to the hospital and to the customer.

## 14:04 · Sanjay Gupta · My queue

**Do:** Sanjay's queue: every step says who or which rule took it.

**Say:** This is Sanjay, a claims processor, and his queue, sorted by the nearest promise. Look at the recent activity. Each step says who took it: a person by name, or a rule set and its version, like the pre-authorisation rules, version twenty twenty-six point eleven. Sanjay's own authority is fifty thousand rupees. Above that, he can recommend, but someone senior decides.

## 14:34 · Pooja Agarwal · Finance officer

**Do:** Sign in by link: /sign-in?as=ops-finance. Open Payment operations.

**Say:** Money moves here, in payment operations. Pooja is a finance officer. Anything a person decided waits here for finance. Whoever creates a payment can never release it, and finance is kept apart from the claims team. The server checks it, not the screen.

## 14:55 · Pooja Agarwal · Payment operations

**Do:** Point at a Paid row and its bank reference. If a payment waits for release: Release, then Release now.

**Say:** Here are today's payments, with their bank references. Straight-through payments within the auto-release ceiling of one lakh rupees go to the bank by themselves, but only to a verified account in the payee's own name. Accounts are checked by penny drop with a name match, and a new or changed account waits through a two-day cooling-off. *(pause)* Every release also sits inside limits per transaction, per payee and per releaser, as configured.

## 15:25 · Pooja Agarwal · Reconciliation

**Do:** Scroll to Reconciliation breaks.

**Say:** Anything we sent that is not in the bank's file after two hours becomes a reconciliation break, owned by finance, and automation stops paying that account until it is resolved. Finance asks the bank for its record, confirms the payment against the bank's own reference, and closes the break. Each payment instruction has a unique I D, so a retry never pays twice. *(pause)* And if we settle late, interest at the bank rate plus two percent is added without the customer asking.

## 15:59 · Arjun Reddy · Claims manager

**Do:** Sign in as Arjun Reddy. Open CLM-104301, Deduction disputes: the question, the 48-hour due date, Upheld.

**Say:** Now Arjun, the claims manager, on the same claim. Priya questioned the two thousand rupee line from her own page. She wrote that the attendant meals were for the patient, on a liquid diet, as the doctor advised. A manager who did not decide the claim answered within the forty-eight hour promise: these items are on the non-payable list even on a doctor's advice, so the deduction stands. *(pause)* The outcome could also have been a full or a part refund. A refund becomes a new payment, through the same two-person control.

## 16:36 · Arjun Reddy · Approvals

**Do:** Click Approvals: decisions above someone's authority wait here.

**Say:** Approvals is where decisions above someone's authority wait. Fifty thousand rupees for a processor, two lakh for a senior processor, ten lakh for the claims manager, and above that the committee. The limits are configuration, not code, so they change with a second person's approval, not a software release.

## 16:59 · Arjun Reddy · Approvals

**Do:** Approvals: CLM-104206, Priya's other claim. Repudiation recommended, pending the review committee.

**Say:** Here is one waiting now, on another of Priya's claims. A senior processor recommended repudiation, because the waiting period for a pre-existing condition was not served, clause four point two. The system will never reject this on its own, and neither can the person who recommended it. The review committee decides. Whatever they decide is stored with who decided and why. That is what an ombudsman asks to see.

## 17:29 · Arjun Reddy · Fraud alerts

**Do:** Fraud alerts: each score shows its reasons. A flag never rejects a claim on its own.

**Say:** Fraud alerts. The fraud model scores claims and shows the reasons behind each score: a bill above the typical package, a provider on a watchlist, a bill image reused across claims, a third claim in a hundred and twenty days. *(pause)* A score never rejects a claim on its own. The fraud team opens an investigation, and can send fieldwork to an investigation agency through the partner portal. The outcome needs the claims manager's approval. And the model is versioned and registered, like every rule.

## 18:05 · Arjun Reddy · Customer 360

**Do:** Customer 360: search Rahul. Policies, claims, payments and complaints on one page.

**Say:** Customer three sixty brings one customer together: every policy, claim, payment, message and complaint, on one page. When a customer calls, the person who answers sees the whole history before saying a word. *(pause)* Contact details are masked by default. The full number can be revealed on a claim, with a reason, and every reveal is logged.

## 18:32 · Arjun Reddy · Grievance desk

**Do:** Grievance desk: the 14-day clock and the escalation ladder.

**Say:** The grievance desk runs on its own clock: fourteen days. The customer sees the ladder at every point: our grievance officer first, then Bima Bharosa, then the Insurance Ombudsman. *(pause)* And because grievances sit on the same record, an open complaint also feeds the renewal risk you will see next.

## 18:55 · Arjun Reddy · Retention

**Do:** Click Retention. Point at the claim signals on a case.

**Say:** Now the part most insurers miss. The biggest predictor of a lapse is a bad claim experience. On retention, every at-risk customer has a score and the signals behind it: a claim still open near renewal, a claim rejected or settled well below the amount claimed, more than one query, a late settlement, or an open complaint. *(pause)* Priya is here, in red. This year she had a deduction she disputed, a recommended repudiation and a breached pre-auth, and her renewal is a month away. That is exactly the customer a generic reminder loses. A red case stops generic reminders and gets a named retention specialist, who explains the claim before anyone asks for the renewal. *(pause)* Only service signals are used, never the diagnosis. Medical data does not drive marketing.

## 19:52 · Arjun Reddy · Renewal campaigns

**Do:** Click Renewal campaigns: offers within a budget and caps.

**Say:** Renewal campaigns run within a budget and caps, as configured. Discounts of fifteen percent at most, ten for senior citizens, no more than three contacts a week to any customer, and a ten percent control group that gets no offer, so we can prove what actually worked. The next-best action behind each offer is versioned, like any rule.

## 20:17 · Arjun Reddy · Regulatory report

**Do:** Regulatory report: settlement ratio, settlement time and grievances, from the same records.

**Say:** The regulatory report is built from the same records, not from a separate spreadsheet: the claim settlement ratio, settlement time, and grievances. When the returns are due, the numbers are already there, and they come from the same claims you just saw.

## 20:35 · Administrator · Control console

**Do:** Sign in as the Administrator. Open Thresholds.

**Say:** Finally, the control console, as the administrator. Thresholds, clocks, checklists, templates and rules are live configuration. Each one is versioned, and nothing changes without a second person. Business changes do not need a code release.

## 20:56 · Administrator · Change control

**Do:** Draft a change, Run replay test, send it for approval. The claims manager approves it.

**Say:** Here is how a change goes live. It is drafted, then replayed on recent decisions to show what would have changed. A second person approves it, here the claims manager, and it goes live at a scheduled time. The old versions are kept. The author can never approve their own change, and an emergency change needs a third person. Nobody changes how claims are decided on their own.

## 21:25 · Administrator · Rules studio

**Do:** Click Rules studio: rule sets, versions, and which one is live.

**Say:** In the rules studio, every rule set has versions, and you can see which one is live. Each automated decision records the version it used, so an old claim is always explained by the rules of its day.

## 21:40 · Administrator · Message templates

**Do:** Templates: the same message in English and Hindi, each with a named owner.

**Say:** Message templates: every message the customer receives, in English and Hindi, each with a named business owner. Changing the wording of a claim letter is a reviewed change, not a developer ticket.

## 21:55 · Administrator · Model registry

**Do:** Model registry: stage, owner, version and drift for every model.

**Say:** The model registry lists every model, such as fraud and renewal propensity. Each has a stage, such as shadow or champion, a model owner, a business owner and its metrics. A model in shadow runs alongside the champion without deciding anything, so you can compare before you switch.

## 22:16 · Administrator · Users and access

**Do:** Users and access reviews: role grants need a second person.

**Say:** Users and access. A role the administrator grants is approved by the operations manager, and a manager's grant by the administrator. Nobody approves their own. Access reviews recertify everyone on a schedule. And medical, I D and bank fields are masked by default, with every reveal logged with the reason given.

## 22:42 · Administrator · Audit explorer

**Do:** Click Audit explorer: today's claim step by step. Point at Chain integrity: Intact.

**Say:** And the audit explorer. Every action, by a person or a rule, newest first, including today's claim step by step. The log is append-only and hash-chained. Each event stores the previous event's hash, so changing any past event breaks the chain from that point, and this check would show it. Today it says intact. It also exports to C S V for an inspection.

## 23:10 · Arjun Reddy · Manager dashboards

**Do:** Switch to Arjun: Manager dashboards. Point at the kill switches.

**Say:** Last, the safety net. If an automated step ever misbehaves, the claims manager switches it off here, at once. Its work falls back to people, and nothing is lost. You do not need a developer at midnight to stop a bad rule.

## 23:29 · Slide 4 of 4

**Do:** Back to slide 4. Sum up, then ask where they would start. Leave it up for questions.

**Say:** So, to sum up. One record from claim to renewal. Clocks that match the regulation, with escalation before a breach. Automation that only ever approves or pays. Every rupee explained to the customer. And a control console that an inspector would be comfortable with. *(pause)* To run this on your own book, a pilot needs your environment and customer sign-in, your bank and gateway accounts, messaging keys, a penetration test and a D P D P Act review. *(pause)* Thank you. I would love to hear where you would start: cashless health, motor, or renewals. Happy to take your questions.
