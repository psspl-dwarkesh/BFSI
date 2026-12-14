# What repeats or looks unfinished: the list to choose from

Nothing on this list has been removed. Tick what you want gone and it can be done page by page. "Risk" says what else
points at the thing, so nothing breaks when it goes.

Sources: a read of every page in the four portals, plus a full run of one claim through every portal on 14 Dec 2026.

## Already fixed (14 Dec, during the end-to-end run)

| What | Where |
| --- | --- |
| A hospital could not start a cashless claim at all. Now: find the patient by e-card, send the request | `/p/preauth` |
| Bill reasons showed raw code like `{"en":"We paid…","hi":"…"}`, and categories showed `non_medical` | Customer settlement, hospital discharge, ops claim and adjudication pages |
| The discharge list offered claims that were already paid or never authorised (submitting gave an error) | `/p/discharge` |
| Requests waiting on the medical officer were not counted as "awaiting decision" and had no clock | `/ops/medical`, `/p/preauth` |
| Hospital screens showed the policyholder's name instead of the admitted patient's | `/p/preauth`, `/p/discharge` |
| Every decision form on the medical officer page shared the same field ids, so labels pointed at the wrong form | `/ops/medical` |
| "Approved today" counted every approval ever made | `/p/preauth` |
| Room categories showed as `single_private` | `/p/preauth` |

## Top picks (most visible, least risk)

| # | What | Where | Suggested | Risk |
| --- | --- | --- | --- | --- |
| 1 | **Done 14 Dec:** it now starts as the small "Watch overview" button and opens only when clicked. The walkthrough video panel opened over every portal page and covers buttons (it covered **Release** on payments during the run). Its chapters are out of date | All portals (`src/ui/walkthrough/WalkthroughPlayer.tsx`) | Start it minimised, or show it only when presenting | None |
| 2 | "Platform settings" on admin health shows "demo mode", "seeded at", "last tick", clock offset | `/admin/health` | Remove the block. Hide the clock form unless presenting | Keep the catastrophe switch (A8 needs it) |
| 3 | **Done 14 Dec:** removed, with the commission totals that showed twice. Disabled "Start a claim" and "Start a renewal" buttons, and "Read-only" notes | `/p/assist` | Remove | None |
| 4 | Seeded numbers that look made up: `PA-reg1`, `PA-payproc1`, `PA-preauthrule1`, `PA-appr1`, `PAY-STP1`, `PAY-PAYPROC1`, `PAY-PAID1` | Medical officer, hospital desk, payments | Renumber in the seed (PA-5101…, PAY-88001…) | Needs a re-seed, which wipes the live data. Your call |
| 5 | **Done 14 Dec for `/p` and `/ops`.** Kept the customer "Quick actions" on `/c` (start a claim, renew, find a hospital lead a customer home, and sit above the menu on a phone) and the two claim help links on `/c/claims`. "Quick links", "Your desks" and "Quick actions" cards repeat the side menu | `/p`, `/ops`, `/c`, `/c/claims` | Remove | None |
| 6 | Role switcher and clock chip in every header | All portals | Keep for presenting, switch off (demo mode off) for anyone reviewing it as a live system | None, it is a setting |

## Numbers shown more than once in the same portal

| Number | Shown on | Keep it on |
| --- | --- | --- |
| Open claims | `/ops`, `/ops/claims` (tile and badge), `/ops/dashboards` | `/ops/claims` for your scope, `/ops/dashboards` for the whole book |
| At risk / breached | `/ops` (tiles and donut), `/ops/claims`, `/ops/adjudication`, `/ops/dashboards` | `/ops/claims` and the dashboards heat map |
| Claimed value of open claims | `/ops`, `/ops/claims`, `/ops/dashboards` | `/ops/dashboards` |
| Settlement time (4 different labels) | Dashboards, analytics, scorecard (tile and row), reports | `/ops/analytics` |
| Rejection rate, straight-through rate | Dashboards, analytics, scorecard (tile and row) | `/ops/analytics` |
| Complaints open or resolved | Grievances, dashboards, reports, scorecard | `/ops/grievances` |
| Renewal conversion, premium kept | `/ops/renewals`, scorecard | `/ops/renewals` |
| Open claims, awaiting action, paid this month, turnaround | `/p`, `/p/profile` (turnaround in days on one, hours on the other), `/p/payments` | `/p` |
| Payments received trend | `/p`, `/p/payments` | `/p/payments` |
| Active policies, total cover | `/c`, `/c/policies`, benefits page | `/c` |
| Cover-used meter | `/c`, `/c/policies`, policy detail | Policy detail |
| Claims in progress | `/c`, `/c/claims` | `/c/claims` |
| "People with access" (means active users on one page, all users on the other) | `/admin`, `/admin/users` | `/admin/users` |
| Kill switches | `/admin`, `/admin/health`, `/ops/dashboards` | `/admin/health` |

## Blocks repeated across pages

| Block | Where | Suggested |
| --- | --- | --- |
| **Done 14 Dec:** only on `/p`; the four desks it was alone on (estimates, repairs, surveys, pre-authorisation) now run full width. Desk guide (help card) | All 12 partner pages | Keep on `/p` only |
| **Done 15 Dec.** Partner headline figures and recent activity | `/p` and `/p/profile` | Keep on `/p` |
| Garage insights, agent insights | Two pages each | One page each |
| **Done 15 Dec:** `/ops` (My queue), `/p` and `/c`. Recent activity | `/ops`, `/ops/claims`, `/p`, `/p/profile`, `/c` | One per portal |
| **Done 14 Dec:** removed from help, notifications and policy changes. Kept where it is part of the task: both payment forms, the profile security tips, the privacy page, the assistant's greeting and `/report` (no footer there). "We never ask for your OTP" | Customer footer plus 6 places | Footer and sign-in only |
| Status, line and type side charts | `/ops/claims` and `/ops/adjudication` | One page |
| **Done 14 Dec:** `/ops` keeps only your own work; fraud and retention lead with their queues at full width; `/c/claims` and `/c/notifications` lead with their lists (tiles, donut and channel chart gone); payments and approvals had none left. Donut charts that repeat a tile next to them | `/ops`, retention, fraud, payments, approvals, `/c/claims`, `/c/notifications` | Remove the donut |
| **Done 15 Dec.** Headline tile row that repeats its own table | `/ops/scorecard` | Remove the tiles. Keep the page (the client asked for it, and a test reads it) |
| **Done 15 Dec:** a "Claims analytics" button in the header leads there instead. Three 90-day tiles | `/ops/dashboards` | Remove (they copy `/ops/analytics`) |

## Pages that overlap

| Page | Overlaps with | Suggested | Risk |
| --- | --- | --- | --- |
| **Done 14 Dec:** tiles and both charts gone; it shows your assigned claims, recent activity and your tasks. `/ops` "My queue" | `/ops/claims` shows the same six numbers | Make `/ops` only your own tasks and claims | Low |
| `/c/plans/benefits/[policy]` | Policy detail | Merge into policy detail | Three links point to it; change them first |
| **Done 15 Dec:** the policy page keeps the "Benefits in plain words" link. `/c/plans` "Your plans" | `/c/policies` | Remove the section | None |
| `/admin/plans` | The plan catalogue card on `/admin/rules` | Hide from the menu | Only the menu links to it |
| `/admin/assistant` "AI insights" | Keyword matching, labelled AI | Rename or hide | Only the admin video links to it |
| `/design-system` | Developer page, admin sign-in, nothing links to it | Block in production | None |

## Wording that reads as unfinished

| Text | Where | Suggested |
| --- | --- | --- |
| **Done 14 Dec:** "N% over guided estimate", plain badge, and the same words in the assessment note. "vs AI" badge with a dashed style | `/p/estimates` | "vs assessed estimate" |
| **Done 14 Dec:** "Order and next steps come from the renewal score." "model suggestions" | `/p/worklist` | "suggested by the renewal score" |
| **Done 14 Dec.** "weight N" | `/ops/retention` | Remove |
| **Done 14 Dec:** "Claim thresholds", "Plan catalogue", "Live version 1 holds: Plans, 5 entries", template keys as "Account · bank changed". Raw keys as titles ("threshold / claims", "Live body keys", "(empty)") | Admin rules, thresholds, templates, overview feed | Plain names |
| **Done 14 Dec:** reworded to "as reported by the model owner" and "Automated decisions"; the tiles and side charts are gone and governance gaps show as one warning. "not computed here yet", "Decision makers in the code" | `/admin/models` | Remove or reword |
| **Done 14 Dec:** the claim page names the rules, cover rules and wording ("Pre-authorisation rules, version 2026.11", authority "Automatic, within the approval rules"); the scorecard definition drops the code. "rule:PREAUTH" and raw version strings | Scorecard, ops claim page | "Pre-authorisation rules, version …" |
| Raw reason codes | `/ops/analytics` | Plain labels |
| **Done 14 Dec.** "Disclosure health-check" (Hindi says "update health details") | `/c/disclosures` | "Update health details" |
| Landing hero counts the software ("4 portals", "8 core screens") | `/` | Keep for presenting, replace for anyone else |
| **Done 14 Dec:** both say "Payments" and "My queue". Nav says "Payments", page says "Payment advice"; nav says "Dashboard", page says "My queue" | `/p/payments`, `/ops` | Make them match |
| The `?policy=` link from requests is ignored | `/ops/requests` to `/ops/claims` | Make it filter, or remove the link |

## Questions for you (not clutter, but decisions)

1. **Refund on a cashless claim goes to the hospital.** When the manager overturns a deduction the patient already
   paid at discharge, the top-up payment goes to the hospital's account, not the patient's. Should it go to the
   patient?
2. **Re-seed for clean numbers** (item 4 above) wipes the shared live database. Do you want that before the demo?
