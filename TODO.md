# To do

New items go at the bottom. Mark done items with `[x]`.

## Handover (14 Dec 2026)

The owner is away. Another session takes over and works through items 1 to 6. Choices made while the owner is away are
the defaults below. Each one is easy to change later.

| Item | Default |
| --- | --- |
| 1 | Build the "paste a Google Maps link" flow. Keep the current pins until the owner sends the real links |
| 2 | Cashless, Reimbursement, Both. Leave out the "maybe" extras |
| 4 | Ops manager adds operations staff. The role still needs an approval, now from the one admin |
| 5 | One admin login does every admin job. Changes that need a second person go to the ops manager to approve, so rule 4 still holds. The compliance auditor becomes a read-only view inside admin |
| 6 | Write the keep/cut list here first. Remove only what is clearly irrelevant. List anything unsure here, don't remove it |

Ground rules:

- Never run `npm run db:seed`. The live site uses the same database, and seeding wipes it. Migrations must only add
  things.
- Run `npm run check` and test in the browser at http://localhost:3000 (phone and desktop width, Hindi, dark theme),
  as `CLAUDE.md` asks, before each push.
- The owner asked (14 Dec) for work to go to `main`, which is the live site. Push only after `npm run check` passes
  and the change works in the browser: `git push origin HEAD:main` and `git push origin HEAD`. After a push, open the
  live site and check the page you changed.
- Two sessions share this folder. Each one stages only its own files (`git add <paths>`, never `git add -A`) and does
  not commit the other one's half-finished work.
- Do not commit `all_44_shots_grid.jpg` or `tajpouria_reverse_engineering.md`.
- Tick items here as they land, and write anything left unfinished under the item.

Who does what:

| Session | Items |
| --- | --- |
| Portal features and requirements review | Finish the pre-authorisation work, then 1 and 2 |
| Partner locations, ops manager todos | 5, then 3 and 6 as a loop of small improvements, each tested and pushed. Took over 4 on 14 Dec while the other session was idle |

---

## 1. Partner location from a Google Maps link

- [x] Partner can set their own location (15 Dec, from `/p/profile`)
- [x] Customers see that pin on the network map (15 Dec, once the network admin approves it)

**Done 15 Dec:** a hospital or garage desk pastes a Google Maps link on `/p/profile`, or taps "Use my current
location". The pin is read on the server (`adapters/maps-link.ts`, tested): long links straight away, short links
`maps.app.goo.gl` opened on the server, following redirects only through Google's map hosts. The partner sees it on a
map ("Is this you?") and sends it. The network admin sees it on `/admin/network` beside the current pin, with how far it
moved, and approves it or keeps the current pin with a reason the partner sees. Only then does `/c/network` show it.
There is no partner self-registration in the app, so "when registering" is the network admin's new "Register a
hospital or garage" form on `/admin/network`, which also takes a Maps link. New partners start in the pipeline, off the
map. The current pins stay until the owner sends the real links. No database change: the pending pin and services live
in `partners.details` (`domain/network.ts`).
Checked on the live site on 15 Dec: the hospital desk sent a pin from a Maps link (at its current place, so nothing
moved), the Administrator saw it on `/admin/network` ("Moved by 0 m") and approved it. Short `maps.app.goo.gl` links are
covered by tests only.

**Today:** Each partner already has an address and a map pin (`lat`, `lng` on `insure.partners`), but the pins only come
from the seed data. Nobody can add or change a location in the app.

**Flow:**

1. When registering, or later from the partner profile (`/p/profile`), the partner pastes a Google Maps link to their
   place. They can also tap "Use my current location" on a phone.
2. We read the pin from the link and show a small map preview: "Is this you?" The partner confirms.
3. The network admin sees the new or changed location and approves it, so a partner cannot move their pin to look
   closer to customers.
4. The customer network map (`/c/network`) shows the pin. "Directions" opens Google Maps.

**Note:** Short links (`maps.app.goo.gl/...`) have to be opened on the server to find the real address and pin.
Long links (`google.com/maps/...@lat,lng`) can be read straight away.

**You will send:** the Google Maps links for the partners.

---

## 2. More than one kind of partner on the map

- [x] Partner picks which services they offer while registering (15 Dec: on the register form and on `/p/profile`)
- [x] Map can filter by those services (15 Dec: "Any service / Cashless / Reimbursement" on `/c/network`)

**Done 15 Dec:** Cashless, Reimbursement or Both, without the "maybe" extras. Partners set up before this offer
cashless, as the map showed. A partner that does not offer cashless shows no cashless status on the map. The filter
was checked on the live site at phone width, in Hindi and in the dark theme.

**Today:** The map shows only hospitals and garages, and only one service: cashless (live or suspended).

**Options to add at registration:**

| Service | Meaning |
| --- | --- |
| Cashless | We pay the hospital or garage directly. The customer pays nothing up front |
| Reimbursement | The customer pays, then claims the money back from us |
| Both | Offers either |

Maybe also (to decide): 24x7 emergency, ambulance, pick-up and drop for garages.

---

## 3. Clean up the create, update and delete pages

- [x] Remove metrics that do not help on pages where people add, change or remove things (done 14 Dec, all pages below)

Those pages should be just the form or list, and the action. Pages to check first:

- Admin: ~~users~~, ~~rules~~, ~~thresholds~~, ~~templates~~, ~~network~~, ~~plans~~ (done 14 Dec: tiles and donuts removed; rules keeps its lifecycle card, the config pages keep recent changes)
- Ops: ~~team~~, ~~approvals~~, ~~payments~~ (done 14 Dec: tiles and charts removed; team copy now names the one administrator)
- Partner: ~~pre-authorisation~~, ~~discharge~~, ~~estimates~~, ~~repairs~~, ~~surveys~~ (done 14 Dec: tiles and side charts removed; discharge keeps its billing summary)
- Customer: ~~start a claim~~ (done 15 Dec: the "Your policies" card beside the form repeated the policy chosen in the
  form, and showed any status other than active as a raw code; "What happens next" stays), ~~update health details~~
  (done 15 Dec: the "In a waiting period" and "Under review" tiles repeated the list below; members read "Self", not
  the code "self"; the subtitle no longer says "waiting-period clocks")

---

## 4. Operations manager runs the team

- [x] Ops manager can add operations staff (at `/ops/team`; the administrator approves the role)
- [x] Work out how a manager assigns claims and people to the team (steps 1 to 3 below, plus automatic assignment)
- [x] Rules the manager sets for automatic assignment (step 4, 15 Dec). Each rule is live configuration: the manager drafts
  it and the administrator tests and approves it

**Done 15 Dec, step 4:** the claims manager drafts assignment rules on `/ops/team` ("Motor claims in the west region
go to these people"), as configuration `rule_set/claim_assignment`. The administrator tests it on `/admin/rules` (a
replay of the last 30 days of claims), approves and schedules it; the author can never approve their own. Once live,
a new claim goes first to the people of the narrowest rule that fits, under every existing check (active, line,
region, no conflict, not the filer), then to the whole team, then to the manager's queue. The decision record stores
the rule set version and the matched rule. Rules match on region (for example `west`), not city. Until the first
version is approved, assignment works as before. Tested in `tests/assignment.test.ts`. On the live site `/ops/team` shows the card (a fix on 15 Dec: it read a region
from claims, which have none). No draft has been sent and approved on the live site yet.

**Today:** The claims manager adds a team member at `/ops/team` and the administrator approves the role. Claims are
assigned automatically when they come in.

**Done 14 Dec:** step 1, and step 3 on the claim page. The team table shows each person's open claims. On a claim, the
manager's "Assign to" list offers only active staff who handle that line and region, with no conflict, least busy
first, and `reassignClaim` refuses anyone else on the server (`domain/claims/assignment.ts`, tested). Next: step 2, the
queue of unassigned and overdue claims with assign in place.

**Done 14 Dec, step 2:** `/ops/team` opens on "Claims waiting for a person": open claims in the manager's lines and regions
that nobody holds, that are past their promise date, or whose holder is switched off. Each row has the people who may
take it (least busy first) and a reason box; the server rule above checks it again.

**Done 14 Dec, automatic assignment:** new claims are now given out under the same rule (`pickAutoAssignee`, rule
`rule:ASSIGN@2026.12`, listed in the model registry's automated decisions): a processor on the line and region, never someone with a declared conflict or whoever filed the
claim, senior processor first for complex and suspicious claims, then approval limit, then fewest open claims. The old
fallback that ignored region and conflicts is gone: when nobody fits, the claim waits in the manager's queue. Each
automatic assignment is audited with its rule and inputs. Next: step 4, rules the manager sets, for example "motor
claims in Pune go to this group".

**Flow to work out:**

1. Manager sees the team: who is on it, what they handle (health or motor), their approval limit, how many open claims
   each has.
2. Manager sees unassigned and overdue claims in one queue.
3. Manager assigns or moves a claim to a person, with a short reason. The person gets it in their worklist.
4. Manager can set rules for automatic assignment, for example "motor claims in Pune go to this group".

---

## 5. One admin only

- [x] 5a. Ops manager is the second person for admin changes (14 Dec). `/ops/approvals` has an "Admin changes" section:
  config changes the admin wrote and tested, and roles the admin granted. Approve, or send back / refuse with a reason.
  A role the admin grants now goes to the ops manager. A role the ops manager adds still goes to the admin.
- [x] 5b. Policyholder import batches now go to the ops manager's Approvals too, shown as a summary (file, rows
  ready, rows with problems, source); customer details stay masked. Rate card approval tasks go to the ops manager
  (there is no rate card screen yet). Champion model promotion is endorsed by the compliance auditor, as before.
  Not tested by approving a real batch: that would create customers on the live database.
- [x] 5c. Merge all admin accounts into one admin with every admin function. Keep the compliance auditor as a separate
  read-only login: it reads every record in every portal, so folding it into the admin would give the admin that too.
  - Code is on `main` (14 Dec): the two separation-of-duties pairs one person now holds are removed, sign-in cards,
    landing link, config catalogue, seed and video scripts point at the one admin. It works before and after the data
    change below.
  - **Applied 15 Dec, with the owner's approval:** `supabase/migrations/20261215000100_one_admin.sql` (the 14 Dec file
    was lost before it was committed and was rewritten). The user admin account is now Administrator
    (`admin@abhaya.example`) with every admin role, including its Supabase Auth sign-in email; open tasks, pending
    access reviews and model ownership moved to it; the other seven admin accounts are switched off. Checked on the
    live site: the Administrator card signs in and opens `/admin/network`.

**Today:** There are nine admin logins: users, security, rules, thresholds, templates, network, models, integrations and
the compliance auditor.

**To decide:** Some changes need a second person to approve them (rule 4 in `CLAUDE.md`: configuration, payee
changes, rejections). With one admin, who approves?

- The ops manager approves admin changes, or
- Admin changes go live without a second approval.

Also decide whether the compliance auditor stays as a separate read-only login.

---

## 6. Make it feel like the real working portal

- [x] Go through every portal and keep all the major features (15 Dec)
- [x] Remove anything irrelevant or cluttered (15 Dec: every no-risk row of `docs/CLEANUP-LIST.md`)

- [x] One page per policy (15 Dec): the benefits in plain words (what is covered, who, waiting periods, limits,
  add-ons, what is not covered) now sit on the policy page under "Policy details", with Print. The old benefits address
  sends people to that section, and the shorter "Covered members" card and repeated cover rows are gone. Say if you
  would rather keep the two pages apart: it is one commit to undo.
- [x] The policy page's four tiles (sum insured, premium, bonus, cover ends) repeated the cards right under them, so
  they are gone; "With us since", which only the tile hint carried, is now a row in Policy details (15 Dec).
- [x] Customer home: Quick actions no longer repeat "Start a claim" (the header button) or "Renew" (the renewal card's
  buttons); it keeps the hospital or garage finder and the health details update (15 Dec).
- [x] Policies list: add-ons read by name ("OPD cover", "ओपीडी कवर") instead of the raw code "opd" (15 Dec).
- [x] Hospital and garage finder: the four count tiles are gone, so the filters and map open on the first screen. The
  list already shows the count per city (15 Dec).
- [x] Consumables add-on: a health plan lists hospital items (gloves, syringes, PPE kits) and a motor plan lists repair
  items (nuts, bolts, oils, coolant), instead of both seeing "nuts, bolts, oils, gloves and syringes". Same on the
  compare page, the policy page and the policy schedule PDF (15 Dec).
- [x] Payments and mandates: the two tiles (paid so far, active mandates) repeated the table and the mandates section
  right below them. They are gone; with two or more payments the table ends in a "Paid to you so far" total row
  (15 Dec).
- [x] Profile: the lone "Preferred channel" tile repeated the language and channel form below it and is gone. Login
  devices say "Signed in with a one-time code" instead of the raw code "otp" (15 Dec).
- [x] Claims list: a settled claim says what we paid against what was claimed ("Paid ₹12,400 of ₹12,400"), from
  payments the bank has confirmed. A payment still on its way is not counted (15 Dec).
- [x] Help and guides: the motor step no longer says "from the app (guided capture)", there being no app; it says the
  customer marks the damaged parts when starting the claim. The Hindi cashless step says "go to the insurance desk",
  as the English does (15 Dec).
- [x] Home: "Recent activity" drew the newest message as an unfinished step (a hollow ring, read out as "Current
  step"), so "CLM-104218: Closed" looked in progress. Every item is a past event and is drawn as one (15 Dec).
- [x] Side menu: a page the menu does not list (health details, admin plans, admin assistant) lit up "Dashboard". A
  portal's home link now matches only the home page (15 Dec).
- [x] Policies list: the premium and people-covered totals show only with two or more policies; with one they
  repeated its card word for word. "1 health, 0 motor" now reads "On 1 health policy" (15 Dec).
- [x] Service record (public): complaints resolved reads "50%" in a tile like the other figures, not a score bar
  saying "50 Medium" (in English on the Hindi page too). "Approved or settled" is gone: it missed claims closed after
  payment, so it said 3 beside a settlement ratio of 7 of 8 (15 Dec).
- [x] Public pages (home, sign in, report an accident, service record): the browser tab title follows the page
  language, as the customer pages already did (15 Dec).
- [x] Report an accident (public form): an error no longer wipes what the person typed. The browser now stops a
  mobile number that is not 10 digits and a date after today, and the server refuses a future date too (15 Dec).
- [x] Update health details: an error keeps the member, condition and date instead of clearing them. The form asked
  for 2 letters while the server needs 3, so "BP" always failed; both now ask for 3. A diagnosis date after today
  is stopped in the browser and refused by the server. Start a claim was already safe: its fields are kept in
  state (15 Dec).
- [x] Buy a plan: a pricing error no longer resets the cover, add-ons, members, vehicle and nominee to their
  starting values. The form cancels React's reset, since success always moves on to the application (15 Dec).
- [x] Plan application: the health questions and cover choices forms keep the answers, condition details and
  agreements after an error, with the same guard. Not run in the browser: no sign-in account has an open
  application, and creating one would add data to the shared database (15 Dec).
- [x] Compare plans: the car damage row reads "Accident, collision, fire, explosion and more" instead of capitalising
  every word mid-sentence. The peril names keep their capitals where they stand alone in lists (15 Dec).
- [x] Policy page, Cover used: "Cover remaining" left out the bonus, so it said ₹4,57,000 under a total cover of
  ₹5,50,000, while the claim's own coverage check counts the bonus ("Cover left this year, including your bonus"). It
  now says ₹5,07,000, and the bar reads "Out of ₹5,50,000 cover, including your ₹50,000 bonus" (15 Dec).

Left open on purpose, for the owner: "Claims in progress" stays on `/c` (the C2 blueprint asks for the open-claim
tracker there), renumbering seeded records (needs a re-seed, which wipes the live data), the landing hero counts, the
role switcher and clock chip, and the two "Questions for you" at the end of the list.

On the hero counts (15 Dec): the landing and sign-in pages count the software (4 portals, 2 product lines, 32 roles,
8 core screens). The insurer's own figures would read better, but the live book is small: 2 network hospitals,
2 garages, 30 live policies, 20 claims, none paid yet. Shown on the front page, those look thin, and we only show real
numbers. Options: keep the counts for presenting; swap them for plain promises with no numbers ("cashless at network
hospitals and garages", "report a claim any time, no account needed"); or swap them for network and claim figures once
the book is larger. Your call.

Candidates seen so far:

- [x] The walkthrough video panel opened on every portal page and covered half a phone screen. Now it starts as the
  "Watch overview" button (14 Dec).
- [x] Wording that read unfinished on partner pages and in the menus: "vs AI", "model suggestions", and menu names
  that did not match their pages (14 Dec).
- [x] Raw configuration keys as titles in the admin console ("threshold / claims", "Live body keys") and "weight N"
  on retention (14 Dec).
- [x] Raw rule codes on the claim page and scorecard ("rule:PREAUTH@2026.11", "STP") now read as names, and the
  customer page "Disclosure health-check" is "Update health details" (14 Dec).
- [x] The customer's Plans page is for buying: the "Your plans" section that repeated Policies is gone (each policy page
  still links to its benefits), and the second "Compare" link under the header button is gone (15 Dec).
- [x] The customer side menu reads in Hindi when the customer picks Hindi: section names and all 14 links, each
  matching its page title, on desktop and in the phone menu (15 Dec).
- [x] The customer's role reads in Hindi in the header, side menu and account menu ("पॉलिसीधारक") (15 Dec). The role
  switcher keeps the job titles stored on each user record in English; it is a presenting tool (see item 6, row 6).
- [x] The value scorecard opens on its four tables (claims, customer servicing, operations, renewals and sales);
  the six headline tiles above them repeated rows of the same tables (15 Dec).
- [x] Manager dashboards drop the three 90-day tiles (median time to pay, rejection rate, straight-through rate)
  that copied claims analytics; a "Claims analytics" button in the header opens the full figures (15 Dec).
- [x] One recent-activity feed per portal: My queue, the partner home and the customer home. The claims list and
  the partner profile no longer repeat it, and the profile no longer repeats the home's headline figures (15 Dec).
- [x] "My queue" (`/ops`) shows only your own work: assigned claims, recent activity and your tasks. The six scope
  tiles, the status bar chart and the promise-clock donut were the same numbers `/ops/claims` shows (14 Dec).
- [x] Payment messages say "Interest for delay, if any: ₹0" instead of leaving a blank before the full stop, and
  retention names claims-to-renewal playbooks in words ("Claim still open", not RED_UNRESOLVED_CLAIM) (14 Dec).
  Messages sent before this keep their original text.
- [x] The customer's claims and notifications pages open on their lists: no tile row, donut or channel chart that
  counted the same claims and messages again (14 Dec).
- [x] Fraud alerts and retention open on their queues at full width: no tile row, and no side column of a donut and
  bar charts that counted the same alerts and cases again (14 Dec).
- [x] "We never ask for your OTP" no longer repeats on help, notifications and policy changes; the customer footer
  carries it on every page (14 Dec).
- [x] The desk guide card shows on the partner home only, not on all 12 partner pages (14 Dec).
- [x] Model registry: no tiles or side charts, plain wording, one "Governance gaps" warning when there is a gap
  (14 Dec).
- [x] 15 Dec, from `docs/CLEANUP-LIST.md`: "Platform settings" off `/admin/health`; repeated tiles off `/ops/dashboards`,
  `/ops/scorecard`, `/ops/adjudication`, `/admin` and `/p/profile`; side charts on `/ops/claims` only; agent insights on
  `/p/worklist` only; "Your plans" off `/c/plans`; `/admin/plans` out of the menu; "AI insights" is "Ask the console";
  `/design-system` not found in production; plain reason labels on `/ops/analytics`; the `?policy=` link now fills
  the search on `/ops/claims`. Kill switches stay on `/ops/dashboards`: the claims manager suspends them there and
  cannot open `/admin/health`.
- The rest come from `docs/CLEANUP-LIST.md` (the other session's list of what repeats or looks unfinished). This
  session works through its no-risk items and ticks them there.

The idea: this is how the real system works inside the company, shown in a form people can see. Do not write
"prototype" anywhere and do not change the look. The colours stay.

Go portal by portal (customer, partner, operations, admin) and list what to keep and what to cut before removing
anything.

---

## 7. Five people on the cards and in Switch role (15 Dec)

- [x] Sign-in cards and the header's **Switch role** list only Priya, Anita, Sanjay, Arjun and the Administrator. The
  compliance auditor card and the "Every other role" list (added on 15 Dec in 28d742f) are gone. Specialists still open
  from a link, for example `/sign-in?as=ops-medical` or `/sign-in?as=ops-finance`.
- Live check on 15 Dec: claims CLM-104301 (medical officer path, deduction disputed and answered) and CLM-104302 (rules
  authorised pre-auth and discharge) both reached Paid. Every menu page of the five people loads. See
  `docs/DEMO-BRIEF.md`.
- CLM-104301's first request (PA-5113) carries a mistyped estimate (₹4,50,00,45,000, 43 days) from that test. The
  medical officer authorised ₹45,000 with a note and the discharge bill replaced the claimed amount, so only the request
  row shows the typo.
- Vercel refused the deploy of 9a3f1b0 ("Deployment rate limited, retry in 24 hours"). The next push (e8a1fbd)
  deployed, and the live site shows the five people. Vercel does not retry a refused deploy by itself: push again or
  press Redeploy. Pushing every change to both `main` and a second branch builds twice and uses the daily limit twice
  as fast.

- [x] The hospital account's reconciliation break is cleared (you said yes on 15 Dec). Finance confirmed PAY-104209
  under the bank's own reference (IMPS331172548) and resolved the break, so CLM-104209 is Paid. A fast-path run after
  that (CLM-104303, ECARD-1, Meena Nair) went from pre-auth to Paid with nobody releasing the payment (PAY-88106).
- [x] **Ask the bank** (2504da2: finance asks the bank for its record of a sent payment, which confirms it and closes
  the break), rule names in words on My queue, and the partner label "Sent, awaiting bank confirmation" are live.
  Vercel refused 2504da2 and the two commits before it (rate limit); 0dfc361 deployed all of them. Checked live: My
  queue reads "by Pre-authorisation rules, version 2026.11".
- Presenter material for the 15 Dec demo: `docs/DEMO-SCRIPT.md` (60-minute script, fact-checked against the code), a
  4-slide deck (claude.ai artifact, and `demo-video/slides.html` as a fallback), and a narrated rehearsal video of
  about 25 minutes (`demo-video/abhaya-demo-rehearsal.mp4`, words per screen in `demo-video/NARRATION.md`).

Question for you:

- PA-104201 (Priya, ₹1,40,000) sits "Breached" on the hospital desk and the medical officer queue. Keep it as the breach
  example, or decide it?
