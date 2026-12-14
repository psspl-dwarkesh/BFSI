# Pages and metrics removed from the portal

What was taken out so the portal reads as a working product, and why. Earlier removals (14 and 15 Dec, first pass)
are recorded in [CLEANUP-LIST.md](CLEANUP-LIST.md); this list covers the 15 Dec audit of every page in all four
portals. Nothing here was deleted from the database: these are screens, cards and figures.

## Customer portal (`/c`)

| Removed | Where | Why |
| --- | --- | --- |
| "Messages from us" tile | Claim page | Counted this claim's messages but opened all notifications |
| "Payments" count and "Bank accounts" count tiles | `/c/payments` | Counts nobody acts on; the lists below show the same |
| "Consents on", "People with access", "Recent devices" tiles | `/c/profile` | Counts with no use; each section below shows the detail |
| "Members covered" and "Declarations" tiles | `/c/disclosures` | Repeated the list underneath |
| "Total quoted premium" tile | `/c/renew` | Added health and motor quotes together, which means nothing to a customer |
| "All complaints" tile | `/c/grievances` | Open, resolved and next reply due already say it |
| Escalation ladder on every complaint card | `/c/grievances` | Identical on every card; each card now says who has it and offers escalation when allowed |
| "Wording version" row | Policy page | An internal code; the benefits note keeps the version in a sentence |
| "Cover used" card on motor policies | Policy page | Motor IDV is not drawn down by claims; the card stays for health |
| Coverage checks page before a decision | `/c/claims/[no]/coverage` | Showed unmet rules and an out-of-pocket estimate before we decided; it now opens with the decision |
| Promises with no control behind them | Profile, renewal payment, payments | "OTP to change mobile", "let a family member track claims", "pause or cancel auto-debit at any time", "add an account": each now says how to ask for it, or is gone |
| "AI insights" name | Menu, claim page, help | Renamed "Assistant": it answers from the customer's own records |

## Partner portal (`/p`)

| Removed | Where | Why |
| --- | --- | --- |
| Discharge tab | `/p/preauth` | The same requests are on `/p/discharge` |
| Internal risk score | `/p/profile` | Our fraud and risk measure of the partner; not for the partner to see |
| Rate cards table | `/p/profile` | Showed a version and a line count, never the rates |
| "Upcoming renewals" card for agents | `/p` | The renewal worklist is the place for it |
| Claims trend and claim mix for surveyors and investigators | `/p` | Not their work, and undercounted for older months |
| "Health / Motor" tile | `/p/book` | The worklist already splits by line |
| Fraud outcome, category and note before the case closes | `/p/cases` | An investigation decision the agency must not see before a manager approves it |
| Internal claim states ("Rejection recommended", "Under investigation") | Discharge, estimates, repairs, assist, home | Partners now see the customer's wording |
| "Premium at risk" label on likely renewals | `/p/worklist` | Most of them are not at risk; the column is now "Premium" |
| Unused scorecard card code | `/p` | Nothing showed it |

## Operations workbench (`/ops`)

| Removed | Where | Why |
| --- | --- | --- |
| "Batches" card | `/ops/payments` | Nothing could create a batch; payments are released one by one |
| "With and without automation" group | `/ops/renewals` | An experiment readout, not work for the renewal team |
| "Total" tile and "All complaints by status" chart | `/ops/grievances` | Open, resolved and the queue already show it |
| "Approved so far" tile and "Requests by hospital" chart | `/ops/medical` | An all-time sum; the medical officer works the 1-hour and 3-hour clocks |
| "Claimed in queue" tile | `/ops/adjudication` | Added rupees across claims at different stages; nobody acts on it |
| "Open claims by status" and "by line" charts | `/ops/claims` | The manager dashboards show both |
| "Claimed" row in each recommendation | `/ops/approvals` | Always the same before and after |
| "Confirm every definition against the current IRDAI circular" | `/ops/reports` | Read as unfinished |
| Decision forms a claim's status does not allow | `/ops/adjudication` | A claim waiting for documents shows a note instead of a form that would fail |
| "Mark done" on requests the team cannot apply | `/ops/requests` | Only nominee changes are applied by the portal; others close with a note, so no customer is told a change was made when it was not |

**Kept on purpose:** `/ops/scorecard` (the client asked for the value scorecard); `/ops/dashboards` and `/ops/analytics`
overlap and could become one "Claims performance" page later.

## Not removed, but added so a flow no longer stops

| Flow | What was missing | Where |
| --- | --- | --- |
| Appeals | No page listed appealed claims or let anyone decide them | `/ops/approvals` |
| Cashless denial | A recommended denial waited for ever; the manager now confirms or returns it | `/ops/approvals` |
| Failed payment | Could not be reissued | `/ops/payments` |
| Renewal referral | Underwriters had no way to decide a renewal referred to them | `/ops/underwriting` |
| Retention | First contact never stopped the clock; cases could not be closed | `/ops/retention` |
| Fraud case | No way to assign a field agency | `/ops/fraud` |
| Claim 360 | Reopen a claim, change its lane | `/ops/claims/[no]` |
| Configuration | Thresholds and templates can be edited; the claims manager sees each changed value before approving | `/admin/thresholds`, `/admin/templates`, `/ops/approvals` |
| Access reviews | Start a review; only your own lines show buttons | `/admin/access` |
| Customer | Withdraw a claim, reply to and escalate a complaint, change a nominee | `/c` |
| Role menu | Every role is one click away, not only six | All portals |

## Control console (`/admin`) and public pages

| Removed | Where | Why |
| --- | --- | --- |
| "Ask the console" from the menu | `/admin` menu | A keyword matcher that answered some questions wrongly; the page still opens by its address |
| Active role assignments donut, audit events tile, audit activity chart | `/admin` | The Users and Audit pages show the same |
| Sign-in security (MFA) meter and "No MFA" chip | `/admin`, `/admin/users` | The value was a constant, always 100% |
| Domain events, kill switches defined, event volume, busiest event types, work-queue depths | `/admin/health` | Engineering internals; queue depths are on the operations dashboards |
| Migration file name, environment variable names, timeout in ms | `/admin/health` | Now says "Connected" or "Not connected" |
| Five summary tiles, outcomes donut, campaign meters, recent decisions, pending grants by role | `/admin/access` | All said the same thing; one summary card and the queue remain |
| "Distinct actions" and "Distinct actors" tiles | `/admin/audit` | Counts nobody acts on |
| "Automated decisions" card | `/admin/models` | Code references, engineering material |
| Static "Lifecycle" card | `/admin/rules` | The lifecycle shows on each item |
| "Waiting for you" tile | `/admin/users/import` | With one admin it was always 0 |
| "New template authoring is not available in this console" | `/admin/templates` | Templates and thresholds can now be edited |
| "2 product lines" and an invented role count | `/sign-in` | Now real counts, or gone |
| "Eight screens" and counters taken from code | `/` | Now counted from the portal |
