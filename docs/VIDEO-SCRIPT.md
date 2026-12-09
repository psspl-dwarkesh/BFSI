# Walkthrough videos: transcript

Generated from `scripts/video/scenes/*.json` by `node scripts/video/script.mjs`. Edit the manifests, not this file.
Each portal shows its own video in the floating player; the admin console can switch between all five.

## Platform overview (`overview`)

- Shown in: admin console
- Signed in as: Priya Patel (policyholder), Anita Rao (hospital insurance desk), Arjun Reddy (claims manager), Rules configurator
- Narration: 201 words, final length 1 min 25 s

**Tabs, top to bottom (player summary)**

| Tab | Summary |
| --- | --- |
| Welcome page | How a claim moves from report to renewal, on one record. |
| Customer portal | Policies, claims, renewals and help for policyholders. |
| Partner portal | Cashless pre-authorisation, discharge and payments for hospitals. |
| Operations portal | Queues, adjudication, approvals, fraud, payments and analytics. |
| Admin console | Rules, roles, templates, models, network and audit. |

**Scenes**

**V00** (slide · title · “Claims and renewals, end to end”)  
Abhaya brings everyone involved in a health or motor claim, and every renewal that follows, onto the same page.

**V01** (app · `/`) · chapter: Welcome page  
It starts on the welcome page. One claim record follows the customer from the first report, through documents, coverage and the decision, all the way to payment and renewal.

**V02** (slide · diagram · “Four portals, one record”) · chapter: Four portals  
There are four portals, one for each group of people: customers, partners, the operations team, and administrators.

**V03** (app · `/c`) · chapter: Customers  
Customers see their cover at a glance, follow each claim against a clear promise, upload documents and renew in a few steps.

**V04** (app · `/p/preauth`) · chapter: Partners  
Partners, such as a hospital's insurance desk, handle cashless approvals and discharge bills in the Partner Hub, with every response clock in view.

**V05** (app · `/ops/approvals`) · chapter: Operations  
The operations team assesses, approves and pays, always within their own limits, and with a second person checking every decision that needs one.

**V06** (app · `/admin/rules`) · chapter: Admin  
And administrators control the rules, the roles and the audit trail behind it all. Every change is tested, approved and recorded before it takes effect.

**V07** (slide · diagram · “One claim, end to end”) · chapter: One claim, end to end  
Here's one claim from start to finish. The customer reports it. The hospital or garage adds the details. Operations checks the cover and decides. The money is paid. And the renewal remembers what happened.

**V08** (slide · closing · “Abhaya Insurance”)  
Choose a portal above to watch its full tour.

## Customer portal overview (`customer`)

- Shown in: customer portal and the admin console
- Signed in as: Priya Patel (policyholder)
- Narration: 754 words, final length 5 min 2 s

**Tabs, top to bottom (player summary)**

| Tab | Summary |
| --- | --- |
| Dashboard | Your cover, open claims and next renewal at a glance. |
| Policies | Every policy, its cover, premium, dates and who is covered. |
| Claims | Every claim in one place, with its status and full timeline. |
| Start a claim | File a claim in a few minutes and get a claim number at once. |
| Renew | Your renewal quote, explained line by line. |
| Find a hospital or garage | Network hospitals and garages by city, and where cashless works. |
| Payments & mandates | Claim payouts, renewal receipts, auto-debit and verified bank accounts. |
| Assistant | Answers from your own records, and a person whenever you want one. |
| Complaints | Raise a complaint and track it, with a reply within 14 days. |
| Notifications | Every message we have sent you, in one place. |
| Profile & consent | Your language, how we reach you, and every consent. |
| Help & guides | What to do when something happens, in plain words. |

**Scenes**

**C00** (slide · title · “Your cover, your claims, in one place”)  
Insurance is something you buy hoping you'll never need it. When you do, you want clear answers, fast. Let's walk through the Abhaya customer portal with Priya Patel, who has a health policy, open claims and a renewal coming up.

**C01** (app · `/c`) · chapter: Dashboard  
Priya's dashboard shows her cover at a glance: one active policy, five lakh rupees of total cover, and her next renewal on the third of January. Unread messages are one click away.

**C02** (app · `/c`)  
Below that is her Health Flex policy and the bonus she has earned, then every claim in progress, each with a clear status. Further down, her renewal is ready with one button.

**C03** (slide · section · “Your cover”)  
First, her cover: the policy itself, and the claims made on it.

**C04** (app · `/c/policies`) · chapter: Policies  
Policies lists every policy she holds, with the essentials in plain view: five lakh rupees sum insured, a yearly premium of twelve thousand eight hundred rupees, and a cumulative bonus of fifty thousand. Opening it shows the detail.

**C05** (app · `/c/policies/ABHP-5002`)  
The policy page spells out her cover in plain words: no deductible, no co-payment and her e-card number. Cover used shows what has been paid out and what is left, and below, who is covered.

**C06** (app · `/c/claims`) · chapter: Claims  
Claims gathers everything in progress and everything settled. Each claim shows its amount, when it last moved and a clear status, so nothing gets lost in an email thread.

**C07** (app · `/c/claims/CLM-104209`)  
Opening a claim tells its whole story. Every step is dated: registered on the twentieth of November, then checked, assessed and approved three days later, before moving on to payment.

**C08** (slide · section · “Getting things done”)  
Next, the things Priya can do herself, starting with a new claim.

**C09** (app · `/c/claims/new`) · chapter: Start a claim  
Starting a claim takes a few minutes. Priya spent three days at CityCare Hospital in Mumbai with a fever, and paid the bill herself: forty-eight thousand five hundred rupees. She enters the date, the place, the amount and a line about what happened, and submits.

**C10** (app · `/c/claims`)  
She gets a claim number straight away. The page points her to the next useful step, uploading the final hospital bill, and a clock shows when we have promised to settle her claim.

**C11** (app · `/c/claims`)  
The documents page shows what has arrived and what is still needed. To send one, she says what it is and picks the file from her phone or computer, so nothing goes missing in an email chain.

**C13** (app · `/c/renew`) · chapter: Renew  
Renew shows each renewal with its due date and quoted premium. Priya's is due on the third of January at twelve thousand eight hundred rupees, no change from last year.

**C14** (app · `/c/renew/REN-40105`)  
Renewal takes four steps: quote, check details, pay, and done. Right now an underwriter is taking a short look, and the page says plainly that no payment is taken until they decide.

**C15** (app · `/c/renew/REN-40105`)  
The quote compares every line of last year against this year, in plain words. Her claims don't raise the price, and renewing on time keeps her fifty-thousand-rupee bonus.

**C16** (app · `/c/network`) · chapter: Find a hospital or garage  
Find a hospital or garage lists the network by city. Filtering to hospitals, she can see that CityCare in Mumbai has paused cashless for now, while Sunrise Multispecialty in Pune offers it.

**C17** (app · `/c/payments`) · chapter: Payments & mandates  
Payments and mandates is where claim payouts, renewal receipts and auto-debit mandates appear. Money only goes to a verified account in her name, shown partly hidden, and any change starts a short safety wait.

**C18** (app · `/c/assistant`) · chapter: Assistant  
The assistant answers from Priya's own records. She asks where her claim ending two-oh-nine is, and gets a straight answer with the record it's based on. She can ask for a person at any time.

**C19** (slide · section · “You and your account”)  
Finally, her account: complaints, messages, settings and help.

**C20** (app · `/c/grievances`) · chapter: Complaints  
Complaints keeps each one on record, with its reference, its status and the date a reply is due, always within fourteen days. The escalation ladder shows where to go next if the answer isn't right. Raising a new complaint takes just a few lines.

**C21** (app · `/c/notifications`) · chapter: Notifications  
Notifications keeps every message we've sent her in one place, newest first, so she never has to search her inbox for an update.

**C22** (app · `/c/profile`) · chapter: Profile & consent  
Profile and consent holds her contact details and her choices: her language, English or Hindi, the channel we use to reach her, and exactly which consents are switched on.

**C23** (app · `/c/help`) · chapter: Help & guides  
And Help and guides explains what to do when something happens, whether it's a hospital stay, a reimbursement or a car accident, with a clear reminder that we never ask for an OTP.

**C24** (slide · summary · “Everything in one place”) · chapter: Summary  
So that's the customer portal, from top to bottom: the Dashboard, Policies, Claims, Start a claim, Renew, Find a hospital or garage, Payments and mandates, the Assistant, Complaints, Notifications, Profile and consent, and Help and guides.

**C25** (slide · closing · “Abhaya Insurance”)  
Everything about her cover, in one place, in plain words. Abhaya. Clear cover, honest claims.

## Partner portal overview (`partner`)

- Shown in: partner portal and the admin console
- Signed in as: Anita Rao (hospital insurance desk)
- Narration: 470 words, final length 3 min 22 s

**Tabs, top to bottom (player summary)**

| Tab | Summary |
| --- | --- |
| Dashboard | Open claims, money on its way and news from the insurer. |
| Pre-authorisation | Every cashless request with its decision clock, and enhancements. |
| Discharge & billing | Raise the discharge request with the itemised final bill. |
| Payments | Every settlement to the hospital's account and where it stands. |
| Partner profile | Hospital details, rate card, scorecard and settlement account. |

**Scenes**

**P00** (slide · title · “Cashless care, from admission to payment”)  
When a patient is admitted on cashless cover, the hospital's insurance desk and the insurer have to move together, and quickly. The Abhaya Partner Hub gives that desk one place to do it.

**P01** (app · `/p`) · chapter: Dashboard  
Meet Anita Rao, who runs the insurance desk at Sunrise Multispecialty Hospital. Her dashboard opens with what matters today: three open claims, and sixty-six thousand rupees on its way to the hospital.

**P02** (app · `/p`)  
Each assigned claim shows its stage, with a clock wherever a response promise is running. Recent activity lists every status change, so she never has to phone to ask where a claim stands.

**P03** (app · `/p`)  
Further down, a chart shows where her claims stand today, and network announcements bring news from the insurer, like this update to the discharge time limit.

**P04** (slide · section · “Cashless care”)  
Now, the heart of the desk: cashless care.

**P05** (app · `/p/preauth`) · chapter: Pre-authorisation  
The pre-authorisation desk lists every cashless request with the patient, the hospital's estimate and the amount approved. Meena Nair's admission, estimated at eighty-five thousand rupees, was approved for seventy-six thousand five hundred. A request still waiting shows its decision clock, in red once the one-hour promise has passed.

**P06** (app · `/p/preauth`)  
If treatment changes after approval, Anita can ask for more cover right here. She picks Meena's admission, enters the extra amount and writes the clinical reason, and Request enhancement sends it to the medical officer. Requests she sends wait under the Enhancement tab.

**P07** (app · `/p/discharge`) · chapter: Discharge & billing  
When the patient is ready to go home, Anita raises the discharge request from Discharge and billing. She chooses the admission, then enters the final bill total, the room rent and the days admitted.

**P08** (app · `/p/discharge`)  
Then she types each line exactly as printed on the bill: the room rent for three days, then the surgery package. The portal keeps a running total and shows just how far off she is, until the lines match the bill total.

**P09** (app · `/p/discharge`)  
With the lines matching, she confirms the final bill. Sending it starts the three-hour discharge clock, and the request appears in the list at the top, so the patient isn't kept waiting at the desk.

**P10** (slide · section · “Money and profile”)  
Next, money, and the hospital's own details.

**P11** (app · `/p/payments`) · chapter: Payments  
Payment advice shows every settlement to the hospital's account: the claim it's for, how it's sent, the amount and its status. Here, sixty-six thousand rupees for claim 104209 is heading to the hospital by IMPS.

**P12** (app · `/p/profile`) · chapter: Partner profile  
The partner profile keeps the hospital's details in one place: active empanelment, live cashless, its partner number and category, and the rate card in force since October 2025.

**P13** (app · `/p/profile`)  
Her scorecard shows an average turnaround of 2.4 hours, and the settlement account is marked verified. If a detail is ever wrong, the desk guide tells her who to ask.

**P14** (slide · summary · “One desk for cashless care”) · chapter: Summary  
So that's the hospital desk: the dashboard, pre-authorisation, discharge and billing, payments, and the partner profile. Everything the desk needs for a cashless patient, in one place.

**P15** (slide · closing · “Abhaya Partner Hub”)  
Abhaya Partner Hub. Faster cashless care, for every patient.

## Operations portal overview (`ops`)

- Shown in: ops portal and the admin console
- Signed in as: Sanjay Gupta (claims processor), Arjun Reddy (claims manager)
- Narration: 800 words, final length 5 min 34 s

**Tabs, top to bottom (player summary)**

| Tab | Summary |
| --- | --- |
| Dashboard | My queue: assigned claims, promise clocks, recent activity and open tasks. |
| Claims | Every claim in your lines and regions, with status, promise clock and owner. |
| Claim 360 | One claim on one screen: timeline, cover, bill lines, decision and fraud signal. |
| Adjudication | The decision queue, earliest promise first, with each assessed line and its reason. |
| Approvals | Recommendations above someone's limit, shown before and after, decided by a second person. |
| Fraud alerts | Why a claim was flagged, with score and reasons, and a recorded disposition. |
| Retention | Customers whose claim experience puts renewal at risk, and the signals behind it. |
| Payment operations | Every payout with payee, method, amount and status, checked against the bank file. |
| Grievance desk | Every complaint on a 14-day promise, with the escalation ladder beyond it. |
| Renewal campaigns | The renewal book as a funnel, with propensity bands and conversion breakdowns. |
| Manager dashboards | Where claims sit, promise-clock pressure by stage, workload and throughput. |
| Claims analytics | Turnaround, rejections, deductions and bottlenecks for any period or line. |

**Scenes**

**O00** (slide · title · “Claims and renewals, run in the open”)  
Behind every customer screen is a team making decisions. The Operations portal gives that team one place to work, with the rules and the promised times in plain view.

**O01** (app · `/ops`) · chapter: Dashboard  
Sanjay Gupta is a claims processor. His day starts on My queue: the claims assigned to him, anything close to missing its promised time, and the value of open claims in his scope.

**O02** (app · `/ops`)  
Promise clocks show how many open claims are on track and how many have slipped. Recent activity records every status change and who made it, and his tasks sit at the bottom.

**O03** (slide · section · “Claims”)  
Let's look at claims.

**O04** (app · `/ops/claims`) · chapter: Claims  
The Claims tab lists every claim in Sanjay's product lines and regions, with open work first. Each row shows the status, the promise clock and who holds it, and finding a claim takes just a moment.

**O05** (app · `/ops/claims/CLM-104208`) · chapter: Claim 360  
Opening a claim shows the whole case on one screen. This is Rahul Verma's hospital claim for one lakh twenty thousand rupees. Sanjay can raise a query right here, and the timeline shows every step and who took it.

**O06** (app · `/ops/claims/CLM-104208`)  
Further down, the bill is checked line by line. Room rent is paid in full, while twenty-eight thousand rupees of pharmacy items is deducted, with the reason and the policy clause beside it. The decision, and who made it, is recorded underneath.

**O07** (app · `/ops/claims/CLM-104208`)  
The coverage sheet lists each check the claim passed, such as the waiting period being served. The fraud signal shows a low model score, plus one open alert that we'll come back to later.

**O08** (app · `/ops/adjudication`) · chapter: Adjudication  
Adjudication is Sanjay's decision queue, earliest promise first. For Vikram Singh's car repair, the garage estimate is checked line by line: the bumper is paid in full, and part of the labour is deducted, with the reason and the policy clause beside it.

**O09** (app · `/ops/adjudication`)  
Sanjay approves the assessed sixty-four thousand eight hundred rupees and records why, in a sentence. That amount is above his own approval limit, so instead of being paid straight away, it goes to his manager for a second look.

**O10** (slide · section · “The manager's desk”)  
Now let's switch to his manager, Arjun Reddy. He sees everything a processor sees, plus the desks for approvals, risk, money and oversight.

**O11** (app · `/ops/approvals`) · chapter: Approvals  
Approvals holds anything above the preparer's limit. Sanjay's approval for Vikram Singh is waiting here, with exactly what changes shown side by side: before and after, who proposed it, and when.

**O12** (app · `/ops/approvals`)  
The person who prepares a decision can never approve it. Arjun didn't prepare this one, and the amount is within his own limit, so he adds his reasoning and approves it.

**O13** (app · `/ops/approvals`)  
Rejections go further still. Priya Patel's claim, recommended for rejection under the waiting-period clause, now waits for the review committee, so no single person can turn a claim down.

**O14** (slide · section · “Risk”)  
Next, risk.

**O15** (app · `/ops/fraud`) · chapter: Fraud alerts  
Fraud alerts explain why a claim was flagged, with a score and the top reasons. Rahul Verma's claim, the one we opened earlier, was flagged because the bill is above the typical package.

**O16** (app · `/ops/fraud`)  
Arjun knows this bill was already checked line by line, so he dismisses the alert as a false positive. A written reason is always required before he can record it, and it stays on the record.

**O17** (app · `/ops/retention`) · chapter: Retention  
Retention spots customers whose recent claim experience puts their renewal at risk. Vikram Singh is marked red with a rejection-recovery playbook, and the signals pushing each score up or down are listed underneath.

**O18** (slide · section · “Money and service”)  
Now, money and service.

**O19** (app · `/ops/payments`) · chapter: Payment operations  
Payment operations tracks every payout: who it goes to, the payment method, the amount and its status. Confirmed payments carry the bank's reference, and any mismatch with the bank file shows up as a reconciliation break.

**O20** (app · `/ops/grievances`) · chapter: Grievance desk  
The Grievance desk keeps every complaint on a fourteen-day response promise, with the escalation ladder beyond it. Rahul Verma's complaint about a claim rejection is being investigated, and the resolution record shows how often the promise was kept.

**O21** (app · `/ops/renewals`) · chapter: Renewal campaigns  
Renewal campaigns shows the whole renewal book: every open renewal with its likelihood to renew, then a funnel from upcoming to renewed. Conversion and premium kept are broken down by product, region, channel and agent.

**O22** (slide · section · “Oversight”)  
And finally, oversight.

**O23** (app · `/ops/dashboards`) · chapter: Manager dashboards  
Manager dashboards show where work is piling up: where claims sit, which stages are under pressure against their promise clocks, the open work in each team's queue, weekly throughput, and the most overdue claims, so nothing slips through.

**O24** (app · `/ops/analytics`) · chapter: Claims analytics  
Claims analytics goes deeper, for any period and product line. Arjun picks the last twelve months to see turnaround times by line and claim type, from registration to decision and payment.

**O25** (app · `/ops/analytics?period=365`)  
Narrowing it to health claims, the bottleneck chart shows where claims wait longest. Here, waiting for documents is the slowest stage, which tells the team exactly where to focus.

**O26** (slide · summary · “One place for the whole team”) · chapter: Summary  
That's the Operations portal: the dashboard, the claims list, Claim 360, adjudication, approvals, fraud alerts, retention, payment operations, the grievance desk, renewal campaigns, manager dashboards and claims analytics.

**O27** (slide · closing · “Abhaya Operations”)  
Abhaya Operations. Fast decisions, fair decisions, on the record.

## Admin console overview (`admin`)

- Shown in: admin portal
- Signed in as: Rules configurator, Compliance auditor
- Narration: 613 words, final length 4 min 31 s

**Tabs, top to bottom (player summary)**

| Tab | Summary |
| --- | --- |
| Dashboard | The console at a glance: access, changes awaiting approval, live configuration and activity. |
| AI Analyst | Plain-English questions answered from live records, limited to what your role can see. |
| Users & roles | Everyone with access, their roles and scope; new roles are requested and need a second approver. |
| Access reviews | Second-person approval of role grants and periodic recertification of every role. |
| Rules studio | Every rule set as versions; only one is live, and each was approved by someone other than its author. |
| Thresholds | The caps, limits and sampling rates decisions run on, changed only through approved versions. |
| Templates | Every customer message by category and channel, with its compliance approval. |
| Model registry | Each scoring model with its stage, owner, metrics, drift and risk tier. |
| Partner network | Empanelled hospitals, garages and other partners with cashless status and risk scores. |
| Audit explorer | Every recorded action, newest first, filterable and exportable. |
| System health | Kill switches, work queues, catastrophe events and event volume. |

**Scenes**

**A00** (slide · title · “Every rule, every role, every change: under control”)  
An insurer's rules change all the time: limits, wording, who can do what. The Abhaya Control Console makes every one of those changes deliberate, reviewed and on the record.

**A01** (app · `/admin`) · chapter: Dashboard  
We'll start as a rules configurator. The overview shows the console at a glance: thirty-five people with access, one configuration change waiting for approval, and no kill switches paused.

**A02** (app · `/admin`)  
Further down, the change in flight is spelled out: a draft that raises claims audit sampling to twelve percent. Live configuration is counted by kind, and all thirty-five accounts use multi-factor sign-in.

**A03** (app · `/admin/assistant`) · chapter: AI Analyst  
The AI Analyst answers questions in plain English, straight from live records. It only covers what this person's role can see, so every suggestion here is about rule sets.

**A04** (app · `/admin/assistant`)  
Let's ask it which rule sets are live right now. It reads the records and answers in a moment: one rule set, renewal add-ons, on version one, approved by Arjun Reddy.

**A05** (slide · section · “People”)  
Next, people and access.

**A06** (app · `/admin/users`) · chapter: Users & roles  
Now we switch to a compliance auditor, who can open every page in the console, but only to look. Users and roles lists all thirty-five accounts, from console admins and staff to partners and customers, each with their roles.

**A07** (app · `/admin/users`)  
Granting a role is a request, not a switch. It needs a reason, a different security admin must approve it, and clashing combinations of roles are blocked.

**A08** (app · `/admin/access`) · chapter: Access reviews  
Access reviews is where that second person approves each grant, and where every role is regularly confirmed or revoked. The reviewer is never the person under review, and today the queue is clear.

**A09** (slide · section · “Decisioning”)  
Next, decisioning.

**A10** (app · `/admin/rules`) · chapter: Rules studio  
Back with the rules configurator, in the Rules studio. Every rule set is versioned, and only one version is live. Renewal add-ons is on version one, approved by Arjun Reddy, a different person from its author.

**A11** (app · `/admin/rules`)  
Each change moves through the same steps: draft, tested, approved, scheduled, live and finally retired. And every decision records the exact rule version it used.

**A12** (app · `/admin/thresholds`) · chapter: Thresholds  
Thresholds are the limits decisions run on, such as a fast-lane maximum of twenty-five thousand rupees and a ten percent audit sampling rate.

**A13** (app · `/admin/thresholds`)  
Here's a change waiting: raising audit sampling to twelve percent. It's tested against past claims first, and its author can't approve it. A different person must.

**A14** (app · `/admin/templates`) · chapter: Templates  
Templates holds every message customers receive, eighty-three of them, all approved by compliance, each with its category and channels, from SMS and WhatsApp to email and the app.

**A15** (app · `/admin/models`) · chapter: Model registry  
The Model registry tracks each scoring model: its stage, owner, accuracy and drift. Fraud model version three is the champion in production, while version four runs in shadow until it proves itself.

**A16** (slide · section · “Network and oversight”)  
And finally, the network and oversight.

**A17** (app · `/admin/network`) · chapter: Partner network  
Partner network lists every hospital, garage, surveyor, investigator and agency, with empanelment, cashless status and a risk score. CityCare Hospital, for example, scores sixty-two and has its cashless service suspended.

**A18** (app · `/admin/audit`) · chapter: Audit explorer  
The Audit explorer keeps a record of every action, newest first: when it happened, who or what did it, and what was done.

**A19** (app · `/admin/audit`)  
It can be filtered by action, here changes to claim status, showing which claim and why. And exactly what's shown can be exported for a regulator or an internal review.

**A20** (app · `/admin/health`) · chapter: System health  
System health brings together the controls that matter in an incident. Each automated decision point, such as straight-through claims or automatic renewal debits, can be paused on its own, and right now all three are running.

**A21** (app · `/admin/health`)  
Further down, open work is shown queue by queue, and declared catastrophes are tracked here. One is active today: the west-coast monsoon floods.

**A22** (slide · summary · “Everything under control”) · chapter: Summary  
That's the Control Console: the dashboard, the AI Analyst, users and roles, access reviews, the rules studio, thresholds, templates, the model registry, the partner network, the audit explorer and system health.

**A23** (slide · closing · “Abhaya Control Console”)  
Abhaya Control Console. Change with confidence, and prove it.
