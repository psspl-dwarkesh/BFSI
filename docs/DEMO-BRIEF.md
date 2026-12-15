# Demo brief: five people, page by page

A short guide for presenting the live site (https://abhaya-insurance-prakash-infotech.vercel.app). Tested end to end on
15 Dec 2026 with claims CLM-104301 (people path) and CLM-104302 (fast path). For the longer guide see
[DEMO-GUIDE.md](DEMO-GUIDE.md); for every page in detail see [PORTAL-WALKTHROUGH.md](PORTAL-WALKTHROUGH.md).

## The five people

Click a card on **Sign in**, or use **Switch role** in the header of any portal.

| Person | Portal | Shows |
| --- | --- | --- |
| Priya Patel, policyholder | Customer `/c` | Her cover, claims, money paid, renewal, Hindi |
| Anita Rao, hospital insurance desk | Partner `/p` | Cashless request, discharge bill, payments to the hospital |
| Sanjay Gupta, claims processor | Operations `/ops` | His own queue and the claims file |
| Arjun Reddy, claims manager | Operations `/ops` | Approvals, disputes, team, dashboards, payments view |
| Administrator | Admin `/admin` | Rules, thresholds, templates, users, network, audit trail |

Two steps belong to specialists who are not on the cards. Open them with a link when you need them:

- Medical officer (Dr. Kavita Shah): `/sign-in?as=ops-medical`. Needed only when the rules send a request to a person.
- Finance officer (Pooja Agarwal): `/sign-in?as=ops-finance`. Releases payments (see "Know before you present").

## The 10-minute story: one cashless claim

1. **Anita, Pre-authorisation** (`/p/preauth`). Type `ECARD-5001-1`, press **Find the patient**, pick Aarav Sharma,
   pick **Dengue fever medical management**. Stay (4 days) and estimate (₹45,000) fill in by themselves: leave them.
   Type a diagnosis and plan, press **Send cashless request**. Result: "Cashless authorised" in seconds.
   *Say: the card finds the policy; the rules approve inside the package; a machine never refuses.*
2. **Anita, Discharge & billing** (`/p/discharge`). Final bill ₹45,000, room rent ₹3,000 a day, 4 days. Lines: Room
   rent ₹12,000 (4 days), Medicines ₹33,000. Open **Confirm and submit the final bill**, press **Request discharge
   authorisation**. Result: "Discharge authorised" at once (tested on CLM-104302).
   To show a deduction, add a line of Non-medical items ("Attendant food and toiletries", ₹2,000) and lower Medicines
   to keep the total. That line is settled at ₹0 with the policy clause named. On CLM-104301 this bill went to a
   medical officer, so have the medical officer link ready.
3. **Payment.** Pooja (`/sign-in?as=ops-finance`), **Payment operations**, **Release**, **Release now**. Status turns
   Paid with a bank reference. *Say: whoever creates a payment can never release it, checked on the server.*
4. **Priya, Claims** (`/c/claims`). Open the claim: timeline to Paid. **Settlement**: every line, paid and deducted,
   with the clause. If the bill had a deduction, press **Question this line** on it, write why, **Send for review**.
5. **Arjun, the claim file** (`/ops/claims/CLM-...`). **Deduction disputes**: pick **Deduction stands** or a refund,
   write the answer, **Send answer**. Priya sees the answer on her claim.
6. **Administrator, Audit explorer** (`/admin/audit`). Every step with who did it, rule or person, and "Chain
   integrity: Intact".

Use a different e-card each run on the same day (`ECARD-5001-1`, `ECARD-5003-2`, `ECARD-5004-1`, `ECARD-5002-1`). Two
cashless claims on one policy within 24 hours are flagged as a possible duplicate, which goes to a person.

**People path:** pick "Other treatment (no agreed package)" with an estimate like ₹60,000. The request goes to a
medical officer with the reasons listed. Decide it as Dr. Kavita Shah on **Medical officer** (`/ops/medical`).

## Page by page

### Public (no sign-in)

| Page | One line to say |
| --- | --- |
| `/` Welcome | Four doors: customers, partners, operations, admin |
| `/report` Report an accident | Anyone can report a claim without an account |
| `/transparency` Service record | Our claim and complaint figures, in public |
| `/sign-in` Sign in | Password or one-click role cards |

### Customer: Priya (14 pages)

| Page | One line to say |
| --- | --- |
| Dashboard `/c` | Cover, open claims, next renewal and messages on one screen |
| Policies `/c/policies` | Each policy with benefits in plain words, waiting periods, print |
| Plans `/c/plans` | Compare plans and buy online |
| Claims `/c/claims` | Every claim with "Paid ₹X of ₹Y"; open one for its timeline and settlement |
| Start a claim `/c/claims/new` | Upload a bill photo: the form fills from the photo |
| Renew `/c/renew` | Renewal offer with the reason for any premium change |
| Find a hospital or garage `/c/network` | Map of network partners, filter by cashless or reimbursement |
| Payments & mandates `/c/payments` | Premiums paid and auto-pay mandates |
| Assistant `/c/assistant` | Answers only from her own records, hands over to a person |
| Policy changes `/c/requests` | Correct a detail, add a member, change nominee, cancel |
| Complaints `/c/grievances` | Raise and track a complaint, escalate when allowed |
| Notifications `/c/notifications` | Every message we sent, by channel |
| Profile & consent `/c/profile` | Contact details, language, consents, devices |
| Help & guides `/c/help` | How cashless, reimbursement and motor claims work |

Switch to **हिन्दी** at the top (in the menu on a phone) to show the whole customer portal in Hindi.

### Partner: Anita, hospital desk (5 pages)

| Page | One line to say |
| --- | --- |
| Dashboard `/p` | Today's admissions, requests waiting and money due |
| Pre-authorisation `/p/preauth` | Raise cashless requests, answer queries, ask for an enhancement; 1-hour clock |
| Discharge & billing `/p/discharge` | Final bill line by line; 3-hour clock; see what was paid and why |
| Payments `/p/payments` | Money paid to the hospital with bank references |
| Partner profile `/p/profile` | Location from a Google Maps link, services offered (cashless, reimbursement) |

### Operations: Sanjay, claims processor (3 pages)

| Page | One line to say |
| --- | --- |
| My queue `/ops` | Only his work: assigned claims, recent activity, tasks |
| Claims `/ops/claims` | All claims in his scope with search and filters |
| Adjudication `/ops/adjudication` | Claims waiting for a decision, with the rules' suggestion |

### Operations: Arjun, claims manager (16 pages)

| Page | One line to say |
| --- | --- |
| My queue `/ops` | His own work and tasks |
| Customer 360 `/ops/customers` | One customer's policies, claims and contacts together |
| Claims `/ops/claims` | Every claim; open one for the full file (Claim 360) |
| Adjudication `/ops/adjudication` | Decisions waiting |
| Approvals `/ops/approvals` | Second approver for claim recommendations, appeals, cashless denials and every admin change |
| Fraud alerts `/ops/fraud` | Claims the fraud model flagged, for a person to look at |
| Retention `/ops/retention` | Customers likely to leave at renewal, with the claim that may explain it |
| Payment operations `/ops/payments` | Payments and reconciliation breaks (finance releases) |
| Service requests `/ops/requests` | Policy change requests from customers |
| Grievance desk `/ops/grievances` | Complaints with their regulatory clocks |
| Renewal campaigns `/ops/renewals` | Renewal outreach by segment |
| Manager dashboards `/ops/dashboards` | Queues, breaches and kill switches for automation |
| Claims analytics `/ops/analytics` | Time to pay, rejection reasons, straight-through rate |
| Value scorecard `/ops/scorecard` | Claims, servicing, operations and renewal figures in four tables |
| Regulatory report `/ops/reports` | The figures the regulator asks for |
| Team & access `/ops/team` | Who is on the team, unassigned claims, add staff, assignment rules |

### Admin: Administrator (11 pages)

| Page | One line to say |
| --- | --- |
| Overview `/admin` | What changed, what waits for approval, system state |
| Users & roles `/admin/users` | Grant or remove a role; the claims manager approves |
| Access reviews `/admin/access` | Periodic check that everyone still needs their access |
| Import policyholders `/admin/users/import` | Upload a file; problems shown per row; approved by a second person |
| Rules studio `/admin/rules` | Draft a rule, test it on the last 30 days, send for approval |
| Thresholds `/admin/thresholds` | Limits such as auto-approve and auto-pay ceilings |
| Message templates `/admin/templates` | SMS, email and WhatsApp wording in English and Hindi |
| Model registry `/admin/models` | Every model and rule set with version and owner |
| Partner network `/admin/network` | Register partners, approve location changes, switch cashless on or off |
| Audit explorer `/admin/audit` | Every action, append-only and hash-chained |
| System health `/admin/health` | External systems and their status |

## Know before you present

- **Payments.** No card person can release a payment: finance is kept apart from claims by design. A fast-path
  payment up to ₹1 lakh to a verified account releases itself: on 15 Dec, CLM-104303 went from pre-auth to Paid with
  nobody touching it (PAY-88106). A payment that needs a person waits for Pooja (`/sign-in?as=ops-finance`). The
  old reconciliation break on the hospital account (PAY-104209) was confirmed with the bank's reference and resolved.
- **One red row on the hospital desk.** PA-104201 (Priya, ₹1,40,000) shows "Breached". It is a seeded example of a
  missed 1-hour promise. Point at it as the breach view, or decide it as the medical officer before the demo.
- **Pre-filled fields.** Picking a package fills stay and estimate. Typing into those boxes adds to the number already
  there. Clear the box first if you change it.
- **Everything is saved.** The live site and local copies share one database. Each run adds a real claim.
