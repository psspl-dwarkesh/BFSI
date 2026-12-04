# Product website and welcome pages

## Routes and entry points

| Route | Opening and hero family | Page structure and primary action |
| --- | --- | --- |
| `/` | Split editorial hero. Left copy and actions, right a readable case file with current evidence, owner, stage and a printed-file edge | Header → hero → four-step case story → role perspectives → controls with proof → final entry → footer. Primary **Explore the sample case** goes to `/demo`. Secondary **Sign in** goes to `/sign-in`. |
| `/workflow` | Wide artifact below headline and action | Intro → four lifecycle sections (Intake, Evidence, Assessment, Decision) → linked audit example → **Explore the sample case**. Each section shows actor, artifact, transition and one valid exception. |
| `/roles` | Left heading and a compact role picker aligned to the right | Start with analyst. Switch Intake, Analyst, Approver, Auditor to see queue, required context and good outcome for the same case. Lead to the corresponding scene on `/demo`. Include admin in a short permissions section. |
| `/trust` | Quiet text-first opening with a labelled decision trace | Explain what the user can observe about role access, review separation, evidence versioning and audit; show the stage of implementation and link to demo evidence. Publish only supported claims. Primary **See the decision trail** goes to `/demo?step=decision`. |
| `/demo` | Short welcome with a case strip and clearly labelled sample mode | Select any of four read-only scenes or play them in order. Provide **Open demo workspace** once isolated role sessions work. Select a demo role in a focused form with expected task, lifetime and sample-only notice. |
| `/present` | Presentation cover with safe margins and a small scene indicator | Read-only public fixture, speaker-selected step, keyboard and visible controls. Shareable per-step URL. Mobile stacks the exhibit. |
| `/sign-in` | Single form beside a small case graphic on wide screens | Focusable input, recovery path and indication of workspace access requirement. Return only to an allowed same-site path after authentication. Use a separate action for the demo. |
| `/auth/callback`, `/auth/recovery` | Utility views | Validate the Auth callback, handle expired or already used links and provide one clear recovery action. Keep out of indexing. |

Header uses a wordmark linked home, Workflow, Roles, Trust and Sign in. On narrow layouts a button labelled Menu triggers an accessible disclosure. Footer includes Workflow, Roles, Trust, Presentation and Sign in. Publish a support path and policy pages when approved owner copy, contact and data handling details are available. Browser back restores the last selected scenario. Route changes put focus at the new main heading. Static pages define page-specific title and description. Operational, account and demo-session pages use private caching rules and appropriate indexing controls.

## Homepage composition

**H1** `Every decision has a record.` **Body** `Review lending cases, resolve evidence gaps and see who made each decision from one shared case file.` **Buttons** `Explore the sample case` and `Sign in`.

At desktop, prioritize text with a 5/7 grid. The wide drawing at right is built from real HTML labels over decorative geometry and a tailored product preview. Show `LC-1042`, `Tamarind Office Supply`, `₹18,00,000`, and `November inventory statement requested` with `Illustrative case` visible. At 390 px the content order is heading, body, actions, compact case preview. The four-step story below the hero starts with one descriptive link and an ordered sequence, with a vertical treatment on phones. The homepage uses one restrained visual field behind the case illustration and a light content canvas below it.

| Hero option | Strength | Decision |
| --- | --- | --- |
| Split copy and file | Distinct editorial identity with useful proof in the first viewport | Proposed home direction. Proceed after 390 px and 1440 px static comparison |
| Centered text with wide workflow below | Useful for four parallel stages and familiar in slides | Use on Workflow and the presentation cover |
| Full-bleed case artifact | Can make evidence visually memorable | Use for the presentation exhibit. It needs more space than the home copy allows |

## Shared sample sequence

| Step | What the visitor sees | Interaction and final feedback |
| --- | --- | --- |
| `intake` | Sample file and checklist, amount and original October inventory statement | Open the evidence card. Show why the first file was present |
| `evidence` | Analyst request and November version | Compare October and November labels, status and dates. Show the replacement alongside the original |
| `review` | Analyst recommendation and details of the evidence considered | Expand the verification and the rationale. Keep the stage stable on close |
| `decision` | Independent review and case timeline | Expand the decision row. Show who recorded it, what evidence the decision used, and simulated outcome |

Use ordinary links for scene navigation when URL/history matter. Keep content readable without motion and use no auto-advance. Step changes may fade over 160 ms while preserving geometry. A visitor who prefers reduced motion sees the final state immediately. On public pages the data comes from a static synthetic projection. The authenticated sandbox starts before the evidence request, uses real Supabase writes and displays the case state as recorded there.

## Trust and conversion checks

- Repeat the main CTA after the worked case, with copy `Try the sample case`. Signed-in users entering the live workspace return to their authorized workspace picker or role home.
- Show each role as a sequence of meaningful work. Example `Credit analyst · Resolve outdated evidence · Submit recommendation`. Use real data states as proof instead of generic feature badges.
- Put `Sample data` beside fabricated records and explanatory metrics. Use `Simulated decision` in the decision scene. The Trust page can demonstrate an expected control with fixture evidence and link to the corresponding verified test when available. Publish only approved organization and customer marks.
- The marketing bundle renders its text and initial case at page load. Lazy-load optional media after user action, reserve image geometry and optimize the largest above-the-fold image if an image becomes necessary.
- Prototype design target is WCAG 2.2 AA. Measure label visibility, focus, 320 px reflow, device zoom and real button/route behavior through the acceptance plan. [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
