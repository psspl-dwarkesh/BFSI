# Supabase data and authorization

## Schema outline

Use UUIDs for identities, `timestamptz` for time, explicit status constraints and workspace-scoped composite foreign keys for relationships between tenant records. Amounts use positive `bigint` minor units with ISO currency. API DTOs represent minor units as decimal strings to preserve precision. Use `en-IN` and INR formatting in the demo. A case row is the canonical snapshot of workflow status and ownership. Immutable submissions, decisions and events preserve prior facts.

| Relation | Important columns and constraints |
| --- | --- |
| `workspaces`, `profiles` | `workspaces(id, slug unique, name, kind, expires_at)` and `profiles(user_id, display_name)`; user ID points to `auth.users`. Do not expose global user enumeration |
| `memberships`, `membership_roles`, `invites` | `(workspace_id,user_id)` primary key for membership plus status. Role grants have composite uniqueness and constrained capability values. Invitations store expiration and a hashed one-time token |
| `cases` | `id`, `workspace_id`, `case_ref` unique per workspace, `status`, `version`, `product_code`, `applicant_name`, `purpose`, `amount_minor`, `currency`, `intake_user_id`, `current_assignee`, `stage_entered_at`, `due_at`, `updated_at`. Draft may omit required business fields. Explicit cases product seed supports `working_capital` |
| `checklist_items`, `evidence_requests` | Unique checklist code per case. Two required items for approval in demo: synthetic business registration and inventory statement. Requests reference item, reason, actor, opened/closed timestamps and a satisfying version; one open request per item |
| `documents`, `document_versions`, `upload_intents` | Document per checklist item and increasing version per document. Store workspace, uploader, opaque unique object key, declared/verified media type, size, integrity metadata and lifecycle state. Current version pointer belongs to that same document. Upload intents bind actor, case, requested slot and expiration |
| `evidence_reviews` | Reference actual version, assigned analyst, result, reason if rejected and time. Append change events and keep old version checks |
| `assessments`, `assessment_evidence` | Draft or immutable submitted revision, author, outcome, reason and timestamp, with exact evidence-version association. Each submitted revision belongs to case and workspace; use deterministic current submitted revision |
| `decisions` | One row per case with approver, linked submitted assessment, final enum, reason, rationale and timestamp. Verify all cross-record workspace IDs and author independence in command |
| `case_events`, `workspace_events` | Stable ID, actor role and ID, event type, target, previous/new state, entity version, request ID, timestamp, allowlisted typed metadata. Restrict writes to command routines and prohibit updates/deletes by business users |
| `command_receipts` | Unique `(workspace_id,actor_id,command,idempotency_key)`, normalized request hash, successful serialized response and timestamps. Retention covers the defined retry window and cleanup is environment-specific |
| `demo_sessions` | Internal workspace mapping, binding hash, role subject refs, created and expiry time. Internal infrastructure access only |

Create tenant-prefixed indexes for queue filtering/sorting `(workspace_id,status,updated_at,id)`, due views `(workspace_id,status,due_at)`, assignments, case ref, version histories and audit date/case filters. Review query plans using both empty and realistic multi-tenant fixtures. A database sequence or locked workspace counter allocates unique references. Keep JSON for event metadata, with defined projections for views and exports.

## Permissions matrix

All rows apply to an active membership inside the selected workspace. In the demo, operational members can read permitted case summaries and case details workspace-wide. Role permissions are checked again for notes, bytes and exports. Auditor scope is read-only and excludes raw document bytes and unrelated personal details.

| Capability | Intake | Analyst | Approver | Auditor | Admin-only membership |
| --- | --- | --- | --- | --- | --- |
| Case list and detail | Yes | Yes | Yes | Masked | No |
| Evidence bytes | Own assigned cases in draft or needs evidence | Own assigned review | Own assigned decision | No | No |
| Create, submit, upload or resubmit | Own case and valid stage | No | No | No | No |
| Claim/verify/recommend in review | No | Eligible claim, then assigned case | No | No | No |
| Claim/return/decide | No | No | Eligible independent claim, then assigned case | No | No |
| Audit events and masked audit CSV | Allowed operational case activity, no CSV | Same | Same | Yes | Workspace admin events only |
| Reports | Workspace aggregates in allowed views | Same | Same | Masked aggregates | No |
| Invite and role administration | No | No | No | No | Yes |

Membership grants can combine. Role capability unions still obey per-command assignment, stage and the same-user separation between recommending and deciding. Lock the relevant membership/workspace during last-admin changes. On membership removal, re-check next access or byte request. Already delivered bytes cannot be recalled.

## Trust boundaries and transactions

1. Turn on RLS for exposed tables, explicitly set schema/table/function privileges and test the public `anon` and `authenticated` paths. Keep internal tables and base data with mixed visibility in a non-exposed schema. Use restricted views or functions that return role-specific projections. A row policy alone does not protect a column. [Supabase API security](https://supabase.com/docs/guides/api/securing-your-api)
2. For signed-in reads, use the user-bound Supabase client and enforce membership in projections and policies. Never trust editable user metadata for RBAC. Constrain function execute grants, revoke public execution and set a fixed `search_path` with schema-qualified references for any privileged function. Verify `auth.uid()`, scope and capability inside each reachable command routine. Deny generic table mutation grants.
3. Commands reserve or lock a receipt, check for identical replay or conflicting hash, lock the target, compare version, validate actor and transition, and commit domain state plus audit plus receipt together. A concurrent different decision on the same version loses. Returning a saved receipt still requires active scoped membership. Publishing side effects later would require an outbox and processor deduplication.
4. A private bucket stores `{workspaceUUID}/{caseUUID}/{versionUUID}`. Reserve via `beginEvidenceUpload`, upload to that single key with no overwrite, and enforce the 10 MiB policy and accepted MIME set. Finalize after actual byte/metadata verification and case/version checks. Hosted uploads intended for demos use vetted fixture files or quarantine pending validation. End-user uploads for a future pilot require a malware screening and retention policy. Keep pending versions invisible as evidence. Clean up expired/abandoned objects with an internal scheduled job and reconcile missing blobs. Downloads prefer a reauthorized proxy when immediate revocation matters. Signed delivery is bearer access for its brief lifetime, so bound it and confirm both allowed preview type and current access before issuing. [Supabase Storage access](https://supabase.com/docs/guides/storage/security/access-control)
5. Log case and admin mutations, export requests and permitted evidence access with actor, target and time. Record failures in operational telemetry without leaking input or object URLs. Mask identifiers in CSV, neutralize spreadsheet formulas and verify export limits. Use staged audit exports above 1,000 rows only after a separate export job exists. For the demo require users to narrow the filter.

## Migrations, seed and regression checks

Apply migrations in order for tenant and auth tables, case/evidence and indexes, assessment/decision and events, RLS/grants, Storage and command functions. Keep schema and policies in SQL source control. Seed through privileged local tooling with stable scenario IDs and branded synthetic PDF/PNG files, audit history, all demo persona scopes and a second workspace. Treat public fixtures as explicit safe DTOs excluded from private DB type imports. Generated types and schema tests run against a fresh local reset. Test mismatched tenant keys, cross-tenant direct reads, direct unauthenticated function calls, role incompatibility, stale version, identical replay, changed replays, two simultaneous decisions, revoked membership, hidden filenames, masking and successful role journeys.
