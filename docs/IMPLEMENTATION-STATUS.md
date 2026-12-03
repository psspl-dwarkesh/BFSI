# Implementation status

## First backend slice

- Next.js App Router with TypeScript and pinned dependencies. Public landing shows a labelled worked example.
- Versioned HTTP route handlers for case queue, case detail, create and command execution.
- Supabase migration for workspaces, memberships, roles, intake cases, audit events and idempotency receipts. Business tables are private. Exposed RPCs enforce identity and membership before accessing them.
- Intakes can create, revise and submit their draft. An analyst can claim an unassigned submitted case. Mutations use version checks and record one event in the same database transaction. Queue reads allow stage filtering and keyset pagination.

## Verification on 3 December 2026

- Production Next.js build generated the landing, liveness and case API routes.
- The committed embedded PostgreSQL suite passed all six checks, including replay, stale-version rejection, role/tenant isolation and direct table denial.
- An HTTP smoke test ran the production build on loopback with a test Auth/PostgREST adapter backed by the actual migration. It passed landing, liveness, unauthenticated denial, cross-tenant denial, creation, replay, submit, queue, claim and persisted detail.

## Current limits

- The intake slice accepts Auth bearer tokens. Browser login, cookie-based workspace routes and a persistent case UI are pending.
- Activity is recorded in SQL. A user-facing timeline, evidence upload, assessment, decisions, exports, admin UI and presentation mode remain specification work.
- Browser demo roles, public owner identity and final branding are pending. The landing sample is static and separate from tenant data.
- Embedded PostgreSQL tests exercise the migration with a controlled Auth shim. A disposable Supabase stack run, actual concurrent connection checks and physical viewing tests remain open. See [H01 and H07](HARDENING-BACKLOG.md#research-and-hardening-backlog).

Use the [development setup](DEVELOPMENT-SETUP.md) to reproduce the first slice. Use the [H01–H10 backlog](HARDENING-BACKLOG.md) for the next handoff.
