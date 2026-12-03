# Application architecture

## Stack and boundaries

Use one Next.js App Router app with TypeScript strict mode and compatible React and Node LTS versions. Pin package and runtime versions when scaffolding and keep one package manager lockfile. Use Server Components for authorized initial page reads, Client Components for interactive controls, and same-origin route handlers for HTTP contracts. Use typed feature services, Zod validation, Supabase Auth with `@supabase/ssr`, Postgres transaction functions, Supabase private Storage and generated database types. CSS Modules and semantic CSS variables own the visual system. Radix is available for complex accessible primitives. Use Vitest, pgTAP/Supabase local integration tests, Playwright and axe for separate checks. [Next.js server components](https://nextjs.org/docs/app/getting-started/server-and-client-components) · [Supabase SSR](https://supabase.com/docs/guides/auth/server-side/nextjs)

```mermaid
flowchart LR
  Public[Public website and presentation] --> Fixture[Static synthetic projection]
  Browser[Authenticated browser] --> Router[Next.js routes and SSR]
  Router --> Auth[Supabase Auth]
  Router --> Services[Feature services and request authorization]
  Services --> Postgres[Supabase Postgres and RLS]
  Services --> Storage[Private Supabase Storage]
  Postgres --> Trace[Audit and command receipts]
```

```text
src/app/(site)/            public product, workflow, role and trust routes
src/app/(demo)/            sample tour and presentation, static fixture projection
src/app/(account)/         sign-in, callback and recovery
src/app/(workspace)/app/   membership picker and workspace routes
src/app/api/v1/            scoped route-handler contracts
src/components/ui/        primitives, status, feedback, overlays and form layout
src/components/layout/    site, workspace and presentation shells
src/features/             cases, evidence, decisions, audit, reports, memberships
src/lib/supabase/          cookie client, request client, privileged server client
src/lib/fixtures/          deterministic source scenario and separate public DTO
src/styles/                tokens, base, utilities and layout styles
public/assets/            approved media and versioned presentation imagery
supabase/                 config, migrations, synthetic seed, SQL tests
tests/                    browser and service tests, including permission failures
```

Render public pages from static content. Apply private/no-store to authorized reads and downloads, and keep credentialed caching architecture separate from marketing assets. Validate a session according to the current Supabase SSR guidance, followed by a fresh membership check. A proxy can refresh authentication cookies and redirect for navigation convenience. Every read and write still authorizes independently. Browser identity comes from Auth and workspace membership comes from Postgres. Derive tenant and actor server-side. Sessions should not default to the first tenant on an invalid workspace link. [Next.js authentication](https://nextjs.org/docs/app/guides/authentication)

## Read and write contracts

| Method/path | Contract |
| --- | --- |
| `GET /api/v1/workspaces/:slug/cases` | Validate filters, return `{items, nextCursor, asOf}` with allowlisted case summary columns. Default limit 25, max 100. Cursor includes sort key, stable ID and normalized filter hash. Validate enum and date filters and use parameterized literal matching |
| `GET /api/v1/workspaces/:slug/cases/:caseRef` | Return typed detail with version, permitted projection, visible tabs and server-computed actions. The HTML route can call the same service directly |
| `POST /api/v1/workspaces/:slug/cases` | `createCase` returns the new reference and version. The client supplies a stable `Idempotency-Key` for the attempted creation |
| `POST /api/v1/workspaces/:slug/cases/:caseRef/commands` | `{type, expectedVersion, payload}` plus `Idempotency-Key`. Type selects one validated payload. Successful write returns `{caseRef, version, stage, action, eventId}`. Scope `claimCase` to the appropriate role and stage |
| `POST /api/v1/workspaces/:slug/cases/:caseRef/evidence/uploads` | Reserve a document version through `beginEvidenceUpload`. Return upload ID and scoped upload instructions. Use the command endpoint to finalize the receipt |
| `GET /api/v1/workspaces/:slug/cases/:caseRef/evidence/:versionId/content` | Authorize case, version, scan state and purpose, write a trace event, then issue short-lived private delivery or proxy bytes. Use attachment disposition for download and serve approved preview types through a sandboxed view |
| `GET /api/v1/workspaces/:slug/reports` and `/audit` | Apply restricted read models with common filters and snapshot time. CSV is a distinct audited request. Same snapshot definition and permissions as screen results |
| `POST /api/v1/workspaces/:slug/membership/commands` | Admin-only invite, expire and role changes through specific command types with revalidation and audit. Separate DB capability from email service, if commissioned |

Use `{error: {code, message, fieldErrors?, requestId}}`. `401` prompts sign-in, `404` masks unreachable records, `403` expresses denied operations on already visible records, `409` handles stale version/assignment and changed idempotency payload, `422` is actionable validation, `429` is rate limited, and `503` is retryable dependency failure. Validate request origin for cookie-authenticated mutations. Map DB and provider exceptions to safe external codes. Preserve correlation IDs in telemetry without dumping request bodies. On successful commands revalidate the case and affected queues as typed results. Optimistically update harmless local selection only. Wait for server confirmation of decisions, uploads and role changes.

## Demo isolation and release environments

The public tour and presentation use a static, explicitly allowlisted sample projection. They need no private data request. The writable sandbox uses one fresh synthetic workspace per browser session group, with time-limited test identities per exposed role. A server-side broker provisions membership, changes the actual authenticated identity when switching roles, and reuses that session group's tenant. It verifies ownership of the group on switch and reset. Use an opaque, secure session binding with a TTL, rate limits and fixture reset/cleanup tooling. The demo broker exposes Intake, Analyst, Approver and Auditor. Admin settings are exercised by authenticated private QA accounts. If repeatable browser isolation cannot be completed in the first release, publish the static tour and use isolated preprovisioned accounts for a private walkthrough.

Use local, preview and production projects with separate secrets and environments. Keep synthetic fixtures isolated from production environments that might later hold real data. Use the Auth and Storage credentials intended for each boundary. Elevated credentials are limited to internal provisioning, cleanup and verified upload infrastructure. Run migrations on a fresh DB, then rehearse forward-compatible deployment and recovery in preview. Store no identity documents, full applicant details or tokens in telemetry. Verify availability after deploy by opening the public route and one authorized read with the correct environment.
