# Delivery phases and acceptance

## Build sequence

| Phase | Deliverable and file areas | Depends on | Exit evidence |
| --- | --- | --- | --- |
| 0 · Concept and visual comparison | Review the core requirement, decide intended workflow and demo audience, compare three static hero compositions, validate synthetic case and approved labels. Record material decisions in `docs/PRODUCT.md` and `docs/WEBSITE.md` | Source brief | Agreed vocabulary and sample flow plus a reviewer can identify the public entry and portal next action at 390 and 1440 |
| 1 · App and UI foundation | Scaffold Next.js and relevant package/CI config. Establish route groups, token styles, nav, form and feedback primitives. Set up local Supabase and typed clients. Create individual phase documentation only as implementation facts appear | Phase 0 concept, Supabase choice | Local build, lint/typecheck, first CSS state checks, Auth cookie round trip, two tenants created safely |
| 2 · Public product, role tour and presentation | Implement site routes, shared synthetic figure, workflow content, role previews, presentation scenes and metadata. Add approved fixture assets and linked navigation | Phases 0–1, stable fixture | A visitor follows the story and reaches sign-in. Each area reports whether it uses sample data. Layout checks include phone, desktop, TV viewport and print |
| 3 · First full case slice | Implement memberships, case schema, evidence/upload path, transitions, reviewer ownership, assignment, write enforcement and case trail. Build private workspace routes, queue, active case, and role actions. Add test fixtures in `supabase/` and browser journeys in `tests/` | Phase 1 foundations. Phase 2 can progress independently with shared fixture contract | `LC-1042` completes across four roles using real database persistence. Reopen with bookmark and refresh, validate identical retry and a racing second decision |
| 4 · Depth and demo sessions | Audit, permission-scoped reports and exports, private member admin, invite/revoke, isolated writable demo provisioning and reset, expired-session and storage recovery | Phase 3 | `LC-1043` return path, `LC-1044` partial draft, `LC-1045` closed history, audit CSV checks, admin role separation and two independent sandbox sessions |
| 5 · Release and walkthrough | Check preview deploy, data and link integrity, accessible interaction, zoom, screenshot matrix, public claims and feature labels. Rehearse keyboard and actual TV where available. Record evidence and unresolved production prerequisites | Scenarios and routes relevant to demo are complete | Reproduce a clean build and verified demo from a fresh seed. Publish only capabilities and evidence that passed checks |

The first implementation slice is the shared fixture, login and tenant isolation followed by the case overview and one transactional stage change. Keep public copy and portal stored sample data linked to that fixture with a consistency check. Scope values that would model real lender policy, pricing or eligibility require separate business decisions.

## Acceptance scenarios

| ID | Scenario | Expected assertion |
| --- | --- | --- |
| A01 | Start at `/`, follow Workflow and Roles, choose `/demo?step=evidence`, go back and forward, sign in | Links resolve, scene state persists through history, public copy is readable from initial render, Auth entry remains reachable with keyboard |
| A02 | Compare home, role preview and presentation from 320 CSS px through TV widths | Same case facts and sample label. CTA visible or immediately reachable. No viewport-wide overflow. Focus and print remain useful |
| A03 | Intake saves incomplete `LC-1044`, refreshes, corrects and submits | Draft persists, required-field errors are announced, submission enters review queue once |
| A04 | Analyst claims `LC-1042`, requests November file, intake sends new version and analyst verifies | Owners, stage and due target update. Original file and verification history stay accessible as permitted. Resubmission is blocked until requirement is satisfied |
| A05 | Two analysts or approvers attempt the same representative command | Version check yields one successful action. Retry after uncertain response replays the result once with identical key and input. Mutated replay returns conflict |
| A06 | Analyst recommends `LC-1042`, independent approver decides and Auditor opens trail | Status matches queue, case and audit. Decision stores immutable assessment and linked evidence, event order and actor are correct |
| A07 | Same actor with both Analyst and Approver tries to decide own recommendation. Wrong tenant tries direct URL, RPC and evidence read | Same-actor command fails. No data or bytes leak across tenant on app or database endpoints. Role changes enforce permissions on the next request |
| A08 | Return `LC-1043` for reassessment and submit a new recommendation | Original recommendation remains traceable and only the new revision may be acted on |
| A09 | Send wrong file type/size, fail upload mid-way, expire private delivery and try browser back | Clear upload feedback, no phantom effective version, recoverable retry and current permissions before bytes can be read |
| A10 | Filter reports, drill into queue, export permitted audit CSV, try malicious spreadsheet text and oversized export | Same metric semantics and snapshot disclosure, masked permitted fields only, formula-like cells safe, rows bounded |
| A11 | Suspend DB connectivity, remove workspace membership, and let a demo expire | Each flow gives a specific recovery state. Public synthetic tour works. Private case data never reappears as fallback. No leftover access upon reset or expiry |
| A12 | Compare legal/brand/content assets and stress with long names, keyboard, screen reader, coarse pointer, reduced motion and forced colors | Approved labels and assets, displayed next action is obvious, status works without color, dialog focus and errors announced, present route remains readable |

## Traceability from the brief

| Requirement | Evidence expected at implementation handoff |
| --- | --- |
| R01 | Core requirement and original message, unchanged reference copy and docs index |
| R02 | Research evidence, reference-to-decision table and adopted visual patterns |
| R03 | Role views, transition gates, field contracts, scenario and error states. A03–A11 |
| R04 | Component inventory, app boundaries, schema and command/permission checks. A05–A11 |
| R05 | Public routes, hero comparisons and demo journey. A01–A02 |
| R06 | Design tokens, distinct logo and asset directions, gradients and review. A02, A12 |
| R07 | Relative units, breakpoint rules, breakpoint and actual-room check results. A02, A12 |
| R08 | Readable Claude handoff, ordered dependencies and scoped acceptance results |
| R09 | Honest claims, real persisted flows, permissions and evidence. A04–A12 |

## Verification commands and review artifacts

Have the implementation expose `npm run check` for lint/type checks and unit suite, `npm run test:db` for local Supabase/RLS tests, `npm run build` for the production build and `npm run e2e` for Playwright against a seeded preview. Use a local Supabase reset only against its intended disposable project. Core Web Vitals targets are LCP ≤ 2.5 s, INP ≤ 200 ms and CLS ≤ 0.1 at field p75, split by device type. Record actual lab settings and measurements separately until adequate field data exist. [Web Vitals](https://web.dev/articles/vitals)

Keep a signed-in recording or screenshots of queue, evidence revision and final trail, a public home/demo screenshot at phone and desktop and one TV/projector exhibit with measured viewport. Collect a clean build log and a matrix of role authorization checks. The handoff reports whether each acceptance item passed, failed, was deferred by scope, or depends on hardware or an environment. The present deliverable is the build specification.
