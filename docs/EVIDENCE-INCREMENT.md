# Evidence review increment

The third migration extends the existing intake flow with versioned fictional text documents. Each case has a business registration and inventory checklist. A new document revision preserves earlier text and verification. The assigned analyst may verify the latest unverified revision or request an updated checklist item with a reason. The request assigns the case to the original intake officer. Resubmission requires a revision newer than the request, closes the request and returns the case to the analyst queue. Analyst claim remains an explicit action.

## Boundaries

Document text is for synthetic demo records, 20–4000 characters. Titles accept 2–120 characters. Each checklist item has a 20-revision limit to bound detail responses. All case viewers with an operational role can read the text versions. Raw files, MIME checks, scanning, secure downloads and the more restricted byte-access policy in the planned Supabase specification belong to the private Storage increment.

The demo accepts one open replacement request per case. An analyst can make a further request after intake resubmits and the analyst claims the case. Original request reasons remain in the database. The currently open reason appears above the checklist. Historical case activity identifies request and resubmission events. A complete request-history and audit export view remains pending.

## Commands

Send the current case version and a distinct retry key through the existing command endpoint. Use the identical key and payload when retrying an uncertain response.

| Command | Payload | Allowed stage and owner |
| --- | --- | --- |
| `addEvidence` | `slot`, `title`, `content` | Assigned intake, draft or needs evidence. Replacement must match the requested slot |
| `requestEvidence` | `slot`, `reason` of 20–2000 characters | Assigned analyst, in review |
| `resubmitEvidence` | Empty object | Assigned intake, needs evidence, with a new requested revision |
| `verifyEvidence` | `evidenceId` | Assigned analyst, in review, latest unverified revision only |

Slot codes are `registration` and `inventory`. The detail projection returns role-derived actions, revisions and the current request. The queue accepts `needs_evidence` as a stage filter. Private helpers supporting older intake operations are revoked from client roles.

## Reproduce the workflow

Apply all migrations in filename order to the intended disposable Supabase project. Follow the [browser setup](DEVELOPMENT-SETUP.md#open-the-browser-workspace), then open the analyst’s claimed case. Expand **Request missing or updated evidence**, choose Inventory statement and describe the missing month. Switch to the intake session, refresh, add the requested fictional statement, and select **Resubmit for review**. Switch to analyst, claim the case again, expand the statement to inspect its text, then verify it. Make another request and add a replacement to observe that the earlier revision stays available and the new revision starts unverified.

The [hardening backlog](HARDENING-BACKLOG.md) still owns actual Supabase integration, concurrency, private binary uploads, recovery and release evidence. The text workflow establishes version and handoff behavior for that next increment.
