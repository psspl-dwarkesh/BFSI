# Implementation status

## First backend slice

- Next.js App Router with TypeScript and pinned dependencies. Public landing shows a labelled worked example.
- Versioned HTTP route handlers for case queue, case detail, create and command execution.
- Supabase migration for workspaces, memberships, roles, intake cases, audit events and idempotency receipts. Business tables are private. Exposed RPCs enforce identity and membership before accessing them.
- Intakes can create, revise and submit their draft. An analyst can claim an unassigned submitted case. Mutations use version checks and record one event in the same database transaction. Queue reads allow stage filtering and keyset pagination.
- Password sign-in and sign-out use Supabase SSR HTTP-only cookies. The protected workspace picker lists active memberships. The signed-in queue offers status filters and paged results. Intake can create and edit drafts in the browser, and the server returns role-appropriate actions and recent case history.

## Verification on 3 December 2026

- The production Next.js build generated the public, account, workspace, liveness and case API routes. Lint and TypeScript checks passed.
- The embedded PostgreSQL suite passed seven checks, including membership listing, replay, stale-version rejection, role/tenant isolation and direct table denial.
- An HTTP smoke test ran the production build on loopback with a test Auth/PostgREST adapter backed by the actual migration. It passed landing, liveness, unauthenticated denial, cross-tenant denial, creation, replay, submit, queue, claim and persisted detail.
- A Chrome smoke test used the production build with a test Auth/PostgREST adapter and the checked-in SQL migrations. Separate intake, analyst and unrelated-workspace sessions verified sign-in, protected return path, create/edit/submit, claim, activity after reload, cross-tenant denial and sign-out. The production-mode session cookie was HTTP-only and secure on loopback. The case view reflowed without page overflow at 320 and 1920 CSS pixels. Visual review covered the 1440 px queue and 320 px case detail.

## Current limits

- Sign-in assumes existing test accounts. Invitations, recovery, membership administration and self-service demo provisioning are pending.
- Case history shows up to 30 events and identifies the viewer's own actions. Broader audit views, evidence upload, assessment, decisions, exports and presentation mode remain specification work.
- Browser demo roles, public owner identity and final branding are pending. The landing sample is static and separate from tenant data.
- Embedded PostgreSQL tests exercise the migration with a controlled Auth shim. A disposable Supabase stack run, actual concurrent connection checks and physical viewing tests remain open. See [H01 and H07](HARDENING-BACKLOG.md#research-and-hardening-backlog).

Use the [development setup](DEVELOPMENT-SETUP.md) to reproduce the first slice. Use the [H01–H10 backlog](HARDENING-BACKLOG.md) for the next handoff.
