# Implementation status

## First backend slice

- Next.js App Router with TypeScript and pinned dependencies. Public landing shows a labelled worked example.
- Versioned HTTP route handlers for case queue, case detail, create and command execution.
- Supabase migration for workspaces, memberships, roles, intake cases, audit events and idempotency receipts. Business tables are private. Exposed RPCs enforce identity and membership before accessing them.
- Intakes can create, revise and submit their draft. An analyst can claim an unassigned submitted case. Mutations use version checks and record one event in the same database transaction. Queue reads allow stage filtering and keyset pagination.
- Password sign-in and sign-out use Supabase SSR HTTP-only cookies. The protected workspace picker lists active memberships. The signed-in queue offers status filters and paged results. Intake can create and edit drafts in the browser, and the server returns role-appropriate actions and recent case history.
- Evidence now supports fictional text documents for business registration and inventory statements. Intake adds immutable revisions. The assigned analyst verifies a current revision or requests a replacement. Intake supplies a new revision and resubmits the case to the queue. Earlier revisions retain their verification history. Commands enforce current ownership, version checks, retry receipts and audit events.
- Hosted Supabase project `vuamnjuiuhzinhtamhox` now has all four migrations, two synthetic workspaces and six seeded role accounts. Local environment settings and generated login details are saved in ignored files. The public homepage loads its content from the public content RPC. Private case data remains behind membership checks.
- Database setup, checked migrations, connectivity and demo seed commands are available. GitHub CI and a manual hosted migration workflow are added. Vercel project `casefile-bfsi` is linked to `psspl-dwarkesh/BFSI` with production and preview API configuration. [Production](https://casefile-prakash-infotech.vercel.app) is live. GitHub’s database migration secret and project variables are configured.

## Verification on 3 December 2026

- The production Next.js build generated the public, account, workspace, liveness and case API routes. Lint and TypeScript checks passed.
- The embedded PostgreSQL suite passed nine checks, including anonymous public projection, membership listing, replay, stale-version rejection, role/tenant isolation, direct table denial, and evidence replacement with preserved verification history.
- An HTTP smoke test ran the production build on loopback with a test Auth/PostgREST adapter backed by the actual migration. It passed landing, liveness, unauthenticated denial, cross-tenant denial, creation, replay, submit, queue, claim and persisted detail.
- A Chrome smoke test used the production build with a test Auth/PostgREST adapter and the checked-in SQL migrations. Separate intake, analyst and unrelated-workspace sessions verified sign-in, protected return path, create/edit/submit, claim, activity after reload, cross-tenant denial and sign-out. The production-mode session cookie was HTTP-only and secure on loopback. The case view reflowed without page overflow at 320 and 1920 CSS pixels. Visual review covered the 1440 px queue and 320 px case detail.
- The evidence Chrome walkthrough passed analyst request, intake text revision, resubmission, analyst reclaim and verification. The evidence view passed overflow checks at 390 and 1920 CSS pixels. Visual review moved the checklist ahead of history on phones and added a direct link from the next-action area.
- Real Supabase Auth sign-in, workspace scope, anonymous public content, and the full production HTTP case/evidence workflow passed against the hosted project. A second migration run confirmed safe replay. The retained test record is named Live integration sample.
- The first Vercel deployment reached Ready. Public content and sign-in returned HTTP 200, process health returned 200, and `/app` redirected to sign-in when unauthenticated.
- GitHub [Application checks](https://github.com/psspl-dwarkesh/BFSI/actions/runs/47081388004) passed both the normal checks and Docker/Supabase integration jobs for commit `f595b2e`. The [hosted migration workflow](https://github.com/psspl-dwarkesh/BFSI/actions/runs/47081793168) also passed using the repository secret. The Git-triggered Vercel production deployment reached Ready.
- The live Vercel endpoint passed the real HTTP/Auth/evidence workflow for retained synthetic case `LC-1043`. Supabase dashboard account identity was verified as `dwarkeshprakash@gmail.com`. Vercel CLI, installed plugin and approved Casefile-scoped MCP authorization are recorded in [agent setup](VERCEL-AGENT-SETUP.md).

## Current limits

- Sign-in assumes existing test accounts. Invitations, recovery, membership administration and self-service demo provisioning are pending.
- Case history shows up to 30 events and identifies the viewer's own actions. Broader audit views, binary file upload and private Storage delivery, assessment, decisions, exports and presentation mode remain specification work. Text evidence is readable by operational case viewers and is limited to 20 revisions per checklist item. Use synthetic data only.
- Browser demo roles, public owner identity and final branding are pending. The landing sample is static and separate from tenant data.
- Embedded PostgreSQL tests exercise the migration with a controlled Auth shim, hosted Auth/PostgREST integration is verified, and disposable Supabase CI passed. Actual simultaneous-connection tests and physical viewing tests remain open. See [H01 and H07](HARDENING-BACKLOG.md#research-and-hardening-backlog).

Use the [development setup](DEVELOPMENT-SETUP.md) to reproduce the first slice. Use the [H01–H10 backlog](HARDENING-BACKLOG.md) for the next handoff.
