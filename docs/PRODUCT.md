# Casefile product concept

Casefile is the working name for an internal lending operations workspace. Intake officers, credit analysts and approvers work on the same case file, with the evidence, outstanding work and decision history in view. Teams can trace which documents were used, who owned the handoff and what was decided. The public site introduces this flow with a synthetic file before visitors enter a demo workspace.

## People and jobs

| Role | Primary job | Landing view | Meaningful success |
| --- | --- | --- | --- |
| Public visitor | Understand the product and inspect a sample | Website `/` | Sees a labelled fixture and enters demo or sign-in intentionally |
| Intake officer | Prepare and correct cases for review | Work queue, My intake | Creates a case, uploads a revision, resubmits after a request |
| Credit analyst | Validate evidence and prepare an assessment | Work queue, Review | Flags stale evidence, records rationale and submits a recommendation |
| Approver | Decide from independently prepared evidence | Work queue, Decisions | Reviews evidence and saves a decision or returns it with a reason |
| Auditor | Trace a case or an authorized activity scope | Audit | Reconstructs case events and downloads only an approved, masked export |
| Workspace admin | Manage memberships and scoped assignments | Settings | Adds or removes workspace access and can see the administration history |
| Presenter | Show the story from a distance | `/present` | Walks through four synthetic case scenes using a clicker or keyboard |

Presenter is a public sample surface. Workspace admin is a separate capability. It grants no implicit case access, even when it coexists with an operational role.

## First scenario

`LC-1042` is a ₹18,00,000 working-capital request from fictional Tamarind Office Supply. The supplied inventory statement is from October. The analyst requests the November version, the intake officer supplies it, the analyst marks the new version verified and recommends approval, and an independent approver saves a simulated approval. The auditor sees the request, replacement, verification, recommendation, and decision in order, linked to the versions used. Use the same ID, amount, applicant name and document names across surfaces. Authenticated resets start with the October version ready for review. The public preview can show a scripted outcome from a static fixture.

Show two additional states with synthetic files. `LC-1043` is ready for an independent decision and can be sent back for reassessment. `LC-1044` is draft intake with no evidence and incomplete applicant data. Add `LC-1045` as a decided file to exercise filters and reporting. A second synthetic workspace has a separate case and users for isolation tests.

## Goals and boundaries

- Every active case exposes its owner, state and next action. The queue and detail agree after a write.
- A visitor can complete the public scenario and reach a functioning sandbox. A signed-in user can refresh and resume a saved case.
- The person who submits the recommendation and the person who decides differ, including when one individual has both roles. Protect the rule in the transaction.
- Users can retrieve the evidence version behind a recommendation and decision. A new upload starts a new version, leaving history intact.
- Prototype coverage includes internal intake, evidence, recommendation, decision, activity, search, basic reporting and membership. The simulated approval produces no offer, funds transfer or borrower notification.
- A future rollout would need a named operator, policy, jurisdiction, privacy model, provider contracts, data residency and retention controls, and independent operational validation. The demo uses synthetic people, files and funds only.

## Decisions that affect scope

| Decision | Demo default | Reopen when |
| --- | --- | --- |
| Product and market | Casefile, internal small-business lending, INR, `en-IN`, Asia/Kolkata display | The business owner names a product, market or role set |
| Identity | Private role accounts through Supabase Auth and isolated demo sessions | A sponsor provides organization identity or onboarding policy |
| Verification | Analyst records a manual document verification scoped to its version | A provider and a verified decision policy are available |
| Decision type | Human simulated approval and decline with recorded rationale | A workflow owner defines additional dispositions and controls |
| Platform | One app, Supabase, generic Node-compatible deployment, demo first | Hosting, geography, integrations or client-specific ownership are confirmed |
| Role lists and service levels | Workspace queue visible to members by business need, explicit assignment before write, internal 48-hour example target | Branch-level rules, assignment rules and service calendars are supplied |
| Naming and claims | Casefile is an uncleared working name. Use approved owner identity before public promotion | Brand, proof, product ownership and contact details are provided |
