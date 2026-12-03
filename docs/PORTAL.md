# Portal screens and business rules

All operational routes below require a session and active workspace membership. `workspace` is a slug in the URL. Server code resolves it to a stable UUID and checks membership per request. `caseRef` is readable and unique within the workspace. Navigation uses the user’s active capabilities. Bookmarks resolve the same way as menu links.

## Route inventory

| Route relative to `/app/[workspace]` | Layout and exact interactions | Required states |
| --- | --- | --- |
| `/home` | Role greeting, selected workspace, next required action, up to three queue totals with definitions, assigned items, recent activity. Queue totals link to prefiltered results. | New user with permitted views, no work, populated, error, membership removed |
| `/cases` | Search by exact or prefix case ref and literal applicant-name fragment. Filters for state, assigned-to-me, team queue and due state plus URL sort/cursor. Default newest updated, stable ID tie break. For active user, show ref/applicant, stage, next action/owner, age and due. Select a row to open detail. | Loading, no cases, filters yield zero, failure with retry, pagination, mobile stacked rows |
| `/cases/new` | Save draft, then submit for review when valid. Applicant name, product, amount, purpose, optional intake note and evidence checklist. Resume drafts from the queue. | Invalid amount, missing fields, retry, saved draft, duplicate submit handled once |
| `/cases/[caseRef]` | Header with state, owner and next action. Tabs `?tab=overview`, `evidence`, `assessment`, `decision`, `activity`. Show signed-in user time zone and latest successful refresh. Sticky action area only when the user can take the next action. | Forbidden or missing record, dirty form, conflict, terminal state, empty optional sections |
| `/audit` | Case-linked event table filtered by case ref, kind and date. Auditor can request CSV of the permitted slice. | Missing access, empty window, stale result, export failure |
| `/reports` | Aggregate count by state and overdue active count. Show snapshot time, filtering, definition, selected period and drilldown. Show data as a table when chart is unavailable. | Zero vs unavailable, slow query, unknown date range, no export permission |
| `/settings/members` | Admin list, invite, expire pending invite, grant/revoke capabilities after confirmation. Roles take effect on next authorized request. | Duplicate membership, expired invite, last-admin guard, removal of current workspace access |

`GET /app` resolves one authorized workspace or shows a workspace picker. If no memberships exist, give account exit and a clear access-recovery message. Use keyboard-accessible global case search only after the targeted search contract works and verify focus returns. Version one search remains within the current workspace.

## Case detail behavior

| Tab | View and interactions | Validation and resulting behavior |
| --- | --- | --- |
| Overview | Applicant, product, currency, amount, purpose, assigned owner, due time, last action. Intake edits draft or answers an evidence request. Eligible actors claim available work. | Name 2–120 characters, purpose 10–1000, note max 2000. For the prototype accept ₹0.01 to ₹1,00,00,000.00 and at most two fractional digits, then convert to minor units. This is a data-entry limit. Drafts can omit fields. Submission requires name, supported product, valid amount and purpose. |
| Evidence | Checklist and per-item versions with uploader, time, source and status. Add a new version, preview approved file type, explicitly download, request replacement, verify or reject an item. | PDF, JPG, PNG up to 10 MiB. Validate content signatures and use server-recorded receipt. Analyst verifies the specific current version. If replaced, older verification stays historical. Approval looks at the recommendation snapshot. |
| Assessment | Assigned analyst records summary, structured recommendation `approve` or `decline`, reason code with rationale, and which evidence versions support it. Save draft, then submit. | Rationale 20–2000 characters. Submission requires verified current checklist versions or an allowed exception explicitly justified by the analyst. Demo policy requires both evidence items for `approve`, and permits missing evidence for `decline` with reason `insufficient_evidence`. |
| Decision | Assigned approver sees recommendation, snapshot versions and differences versus current checklist. Confirm a simulated approval or decline, or return for reassessment. | Any decision needs a reason code and 20–2000 character rationale. Return needs an explanation. Approval requires an approval recommendation and verified snapshot evidence. Return the case for reassessment when an approval requires a revised recommendation or evidence. Decline can override an approval recommendation with a rationale. |
| Activity | Chronological case timeline including state, owning role, actor, UTC-derived time and evidence version where relevant. | Operational views show allowed event details. CSV masks actor identifiers per workspace rules and excludes raw notes. Entries carry stable IDs so activity is reconcilable with audit. |

Prototype reason codes are `evidence_reviewed` for approval, `insufficient_evidence`, `request_outside_sample_policy` and `review_outcome` for decline, and `needs_reassessment` for return. Show readable labels for the codes. Exception explanations are internal. On approval, show simulated status, confirmation time and actor. Read completed records without edit controls. Escaped text, long filenames and failed binary previews must preserve composition and maintain a usable retry or download action. Treat server timestamps as UTC and display local time with a zone label.

## Reporting definitions

State counts show the current state at the server snapshot for cases created in the selected local date range. Convert the range to inclusive start and exclusive end instants in UTC. Overdue means an active case from that same set with `due_at < asOf`. Exclude draft and decided files from overdue. Selecting a metric opens the queue with the same date and state filters. Show the snapshot time and recalculate results if the underlying cohort changes after navigation. The demo starts with all fixture dates selected.

## Transition table

Each write takes the expected case version and a retry key. No new stage is inferred from viewing a tab. Assignment follows the next responsible role. An unassigned authorized employee may claim a case for their eligible role. A reassignment requires current owner or an explicitly granted scoped queue-manager capability. Keep reassignment out of the first demo until the capability is specified.

| From → To | Command and actor | Side effects |
| --- | --- | --- |
| `draft` → `review_ready` | `submitIntake`, assigned intake | Validate core fields. Enter analyst queue, clear previous stage owner and set a 48-hour demo target |
| `review_ready` → `in_review` | `claimCase`, analyst | One analyst wins via version check, others get a refresh path |
| `in_review` → `needs_evidence` | `requestEvidence`, assigned analyst | Store checklist item, reason and request time. Assign to original intake. Preserve prior analyst for resubmission context |
| `needs_evidence` → `review_ready` | `resubmitEvidence`, assigned intake | Require a new finalized version for each open request. Close requests, requeue for analysts and reset the stage target |
| `in_review` → `decision_ready` | `submitAssessment`, assigned analyst | Freeze recommendation and its evidence set. Clear current assignee and put case in approver queue |
| `decision_ready` → `decision_ready` | `claimCase`, approver | Assign case while preserving stage. Recommendation author is ineligible to claim or decide |
| `decision_ready` → `review_ready` | `returnForReassessment`, assigned independent approver | Preserve prior assessment and record return reason. A new assessment and snapshot are required |
| `decision_ready` → `approved` or `declined` | `recordDecision`, assigned independent approver | Lock case, create one decision row, store snapshot and actor, clear active due target |

`createCase` assigns the creating intake officer and records `draft`. `saveDraft` updates that file in place. `beginEvidenceUpload` and `finalizeEvidence` manage upload lifecycle. Intake can upload in `draft` or `needs_evidence`; only allowed sample documents are shown in the first version. Analyst `verifyEvidence` and `rejectEvidence` execute during assigned `in_review`. `saveAssessmentDraft` is allowed only during the analyst’s active assignment. `requestEvidence` can be used after rejection and can request several checklist items in one transition. `review_ready`, `in_review`, `needs_evidence` and `decision_ready` each start an active stage target when entered, except claiming keeps the existing due time. `draft` and terminal states have no target. An overdue case is one whose active `due_at` is earlier than the server snapshot time.

## Recovery details

- Invalid fields show an error summary, focus the first invalid field and preserve the draft. A failed save keeps form values and explains the retry path.
- If a case moved while the user was editing, show newly saved stage and actor, keep unsaved text locally in that active page, and offer refresh. Resubmission revalidates the latest stage and role. The old idempotency key is used only for identical replay.
- A direct request for an inaccessible case returns the same 404 page as an unknown reference. A known case with an invalid action returns permission or business-state feedback without private fields.
- Where a demo action would send something externally, add a portal timeline event only. All writes and filenames remain within the synthetic workspace.
