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
| 2 | **Done 15 Dec:** the settings block is gone; the clock shift shows only when demo mode is on, and the catastrophe controls stay. "Platform settings" on admin health shows "demo mode", "seeded at", "last tick", clock offset | `/admin/health` | Remove the block. Hide the clock form unless presenting | Keep the catastrophe switch (A8 needs it) |
| 3 | **Done 14 Dec:** removed, with the commission totals that showed twice. Disabled "Start a claim" and "Start a renewal" buttons, and "Read-only" notes | `/p/assist` | Remove | None |
| 4 | Seeded numbers that look made up: `PA-reg1`, `PA-payproc1`, `PA-preauthrule1`, `PA-appr1`, `PAY-STP1`, `PAY-PAYPROC1`, `PAY-PAID1` | Medical officer, hospital desk, payments | Renumber in the seed (PA-5101…, PAY-88001…) | Needs a re-seed, which wipes the live data. Your call |
| 5 | **Done 14 Dec for `/p` and `/ops`.** Kept the customer "Quick actions" on `/c` (start a claim, renew, find a hospital lead a customer home, and sit above the menu on a phone) and the two claim help links on `/c/claims`. "Quick links", "Your desks" and "Quick actions" cards repeat the side menu | `/p`, `/ops`, `/c`, `/c/claims` | Remove | None |
| 6 | Role switcher and clock chip in every header | All portals | Keep for presenting, switch off (demo mode off) for anyone reviewing it as a live system | None, it is a setting |

## Numbers shown more than once in the same portal

| Number | Shown on | Keep it on |
| --- | --- | --- |
| **Done 15 Dec:** `/ops` lost its tile on 14 Dec; `/ops/claims` drops the "N open" badge beside its tile (the header keeps "N in scope"); `/ops/dashboards` keeps its tile for the whole book. Open claims | `/ops`, `/ops/claims` (tile and badge), `/ops/dashboards` | `/ops/claims` for your scope, `/ops/dashboards` for the whole book |
| **Done 15 Dec:** the "Breached across scope" tile on `/ops/adjudication` and the "Breaching now" tile on `/ops/dashboards` are gone, with the count only the dashboard tile used; `/ops` lost its tiles and donut on 14 Dec. `/ops/claims` and the dashboards heat map keep it. At risk / breached | `/ops` (tiles and donut), `/ops/claims`, `/ops/adjudication`, `/ops/dashboards` | `/ops/claims` and the dashboards heat map |
| **Done 15 Dec:** the tile is gone from `/ops/claims`, with the sum only it used; `/ops` lost it on 14 Dec. Claimed value of open claims | `/ops`, `/ops/claims`, `/ops/dashboards` | `/ops/dashboards` |
| **Done 15 Dec:** nothing more to cut. The dashboard tiles and the scorecard tile row went earlier today; the scorecard keeps the figure in its table, which is the page itself. The regulatory report (`/ops/reports`) keeps its median settlement time: that page is the filing, printed as a PDF, and the figure is nowhere else on it. Settlement time (4 different labels) | Dashboards, analytics, scorecard (tile and row), reports | `/ops/analytics` |
| **Done 15 Dec:** the dashboard tiles and the scorecard tile row are gone; the scorecard keeps the figures in its table, which is the page itself. Rejection rate, straight-through rate | Dashboards, analytics, scorecard (tile and row) | `/ops/analytics` |
| **Done 15 Dec:** the "Open grievances" tile is gone from `/ops/dashboards`, with the count only it used. The regulatory report keeps its grievance disposal figures (they are part of the filing) and the scorecard keeps its table rows. Complaints open or resolved | Grievances, dashboards, reports, scorecard | `/ops/grievances` |
| **Done 15 Dec:** nothing more to cut. The scorecard tile row went earlier today; its table rows stay, as the page itself. Renewal conversion, premium kept | `/ops/renewals`, scorecard | `/ops/renewals` |
| **Done 15 Dec for `/p/profile`:** the headline tiles are gone there. The scorecard keeps its own turnaround in hours. Open claims, awaiting action, paid this month, turnaround | `/p`, `/p/profile` (turnaround in days on one, hours on the other), `/p/payments` | `/p` |
| **Done 15 Dec:** removed from `/p`; `/p/payments` keeps it. Payments received trend | `/p`, `/p/payments` | `/p/payments` |
| **Done 15 Dec:** both tiles are gone from `/c/policies` in English and Hindi; it keeps yearly premium and people covered. The benefits page keeps its "Total cover": that is one policy's cover with bonus, not the total across policies, and the page is due to merge into policy detail. Active policies, total cover | `/c`, `/c/policies`, benefits page | `/c` |
| **Done 15 Dec:** removed from the policy cards on `/c` and `/c/policies` in English and Hindi, with the query only they used; policy detail keeps its "Cover used" card. Cover-used meter | `/c`, `/c/policies`, policy detail | Policy detail |
| **Done 15 Dec:** `/c/claims` lost its tile on 14 Dec and leads with the list; `/c` keeps the open-claim tracker the C2 blueprint asks for. Claims in progress | `/c`, `/c/claims` | `/c/claims` |
| **Done 15 Dec:** removed from `/admin`. "People with access" (means active users on one page, all users on the other) | `/admin`, `/admin/users` | `/admin/users` |
| **Done 15 Dec for `/admin`:** the tile is gone. Kept on `/ops/dashboards`: a claims manager pulls the switches there (requirement 10) and cannot open the control console. Kill switches | `/admin`, `/admin/health`, `/ops/dashboards` | `/admin/health` |

## Blocks repeated across pages

| Block | Where | Suggested |
| --- | --- | --- |
| **Done 14 Dec:** only on `/p`; the four desks it was alone on (estimates, repairs, surveys, pre-authorisation) now run full width. Desk guide (help card) | All 12 partner pages | Keep on `/p` only |
| **Done 15 Dec:** `/p/profile` now holds the partner details, map pin, services, rate cards, scorecard and bank account; the headline figures and recent activity are on `/p` only. Partner headline figures and recent activity | `/p` and `/p/profile` | Keep on `/p` |
| **Done 15 Dec:** garage insights had already gone with the 14 Dec desk clean-up; agent insights now show only on the renewal worklist, and the customer book runs full width. Garage insights, agent insights | Two pages each | One page each |
| **Done 15 Dec:** one per portal. Removed from `/ops/claims`; `/ops` (My queue) keeps it. `/p/profile` lost it earlier today, so `/p` has the partner one, and `/c` the customer one. Recent activity | `/ops`, `/ops/claims`, `/p`, `/p/profile`, `/c` | One per portal |
| **Done 14 Dec:** removed from help, notifications and policy changes. Kept where it is part of the task: both payment forms, the profile security tips, the privacy page, the assistant's greeting and `/report` (no footer there). "We never ask for your OTP" | Customer footer plus 6 places | Footer and sign-in only |
| **Done 15 Dec:** kept on `/ops/claims`; `/ops/adjudication` now runs its queue full width. Status, line and type side charts | `/ops/claims` and `/ops/adjudication` | One page |
| **Done 14 Dec:** `/ops` keeps only your own work; fraud and retention lead with their queues at full width; `/c/claims` and `/c/notifications` lead with their lists (tiles, donut and channel chart gone); payments and approvals had none left. Donut charts that repeat a tile next to them | `/ops`, retention, fraud, payments, approvals, `/c/claims`, `/c/notifications` | Remove the donut |
| **Done 15 Dec:** the six tiles are gone; the page, its tables and exports stay. Headline tile row that repeats its own table | `/ops/scorecard` | Remove the tiles. Keep the page (the client asked for it, and a test reads it) |
| **Done 15 Dec:** removed, with the read model only they used. Three 90-day tiles | `/ops/dashboards` | Remove (they copy `/ops/analytics`) |

## Pages that overlap

| Page | Overlaps with | Suggested | Risk |
| --- | --- | --- | --- |
| **Done 14 Dec:** tiles and both charts gone; it shows your assigned claims, recent activity and your tasks. `/ops` "My queue" | `/ops/claims` shows the same six numbers | Make `/ops` only your own tasks and claims | Low |
| **Done 15 Dec:** the benefits sections are on policy detail; both links point there and the old address redirects to `#benefits`. `/c/plans/benefits/[policy]` | Policy detail | Merge into policy detail | Three links point to it; change them first |
| **Done 15 Dec:** removed in English and Hindi; the page now lists the plans we sell and your applications. `/c/plans` "Your plans" | `/c/policies` | Remove the section | None |
| **Done 15 Dec:** gone from the menu; the page still opens by its address. `/admin/plans` | The plan catalogue card on `/admin/rules` | Hide from the menu | Only the menu links to it |
| **Done 15 Dec:** renamed "Ask the console" in the menu, page title and chat, and in the admin video script. `/admin/assistant` "AI insights" | Keyword matching, labelled AI | Rename or hide | Only the admin video links to it |
| **Done 15 Dec:** the page and its refresh route answer "not found" in production. `/design-system` | Developer page, admin sign-in, nothing links to it | Block in production | None |

## Wording that reads as unfinished

| Text | Where | Suggested |
| --- | --- | --- |
| **Done 14 Dec:** "N% over guided estimate", plain badge, and the same words in the assessment note. "vs AI" badge with a dashed style | `/p/estimates` | "vs assessed estimate" |
| **Done 14 Dec:** "Order and next steps come from the renewal score." "model suggestions" | `/p/worklist` | "suggested by the renewal score" |
| **Done 14 Dec.** "weight N" | `/ops/retention` | Remove |
| **Done 14 Dec:** "Claim thresholds", "Plan catalogue", "Live version 1 holds: Plans, 5 entries", template keys as "Account · bank changed". Raw keys as titles ("threshold / claims", "Live body keys", "(empty)") | Admin rules, thresholds, templates, overview feed | Plain names |
| **Done 14 Dec:** reworded to "as reported by the model owner" and "Automated decisions"; the tiles and side charts are gone and governance gaps show as one warning. "not computed here yet", "Decision makers in the code" | `/admin/models` | Remove or reword |
| **Done 14 Dec:** the claim page names the rules, cover rules and wording ("Pre-authorisation rules, version 2026.11", authority "Automatic, within the approval rules"); the scorecard definition drops the code. "rule:PREAUTH" and raw version strings | Scorecard, ops claim page | "Pre-authorisation rules, version …" |
| **Done 15 Dec:** reasons use the settlement-sheet labels (`src/server/engines/reason-codes.ts`), other codes in words; the CSV export keeps the code. Raw reason codes | `/ops/analytics` | Plain labels |
| **Done 14 Dec.** "Disclosure health-check" (Hindi says "update health details") | `/c/disclosures` | "Update health details" |
| Landing hero counts the software ("4 portals", "8 core screens") | `/` | Keep for presenting, replace for anyone else |
| **Done 14 Dec:** both say "Payments" and "My queue". Nav says "Payments", page says "Payment advice"; nav says "Dashboard", page says "My queue" | `/p/payments`, `/ops` | Make them match |
| **Done 15 Dec:** `/ops/claims` opens with the search filled in with that policy number. The `?policy=` link from requests is ignored | `/ops/requests` to `/ops/claims` | Make it filter, or remove the link |

## Questions for you (not clutter, but decisions)

1. **Refund on a cashless claim goes to the hospital.** When the manager overturns a deduction the patient already
   paid at discharge, the top-up payment goes to the hospital's account, not the patient's. Should it go to the
   patient?
2. **Re-seed for clean numbers** (item 4 above) wipes the shared live database. Do you want that before the demo?
