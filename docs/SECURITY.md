# Security posture and hardening plan

**Status:** Proposed demo, 3 December 2026. **Scope:** Casefile lending case-review portal. **Data:** synthetic only — no real customer, financial or regulated data is in scope for the demo. This document records the controls that exist today and a prioritized hardening plan for when the portal moves toward real data.

A lending portal is security-sensitive even as a demo: it models accounts, roles, documents, decisions and an audit trail, and the same shape of code would later carry real applicant PII and credit decisions. The plan below is written so the demo already behaves like a regulated system where it is cheap to do so, and names the controls that must be added before any real data is accepted.

## 1. Controls already in place

| Area | Control | Where |
| --- | --- | --- |
| Tenant isolation | Row Level Security on every `casefile` table; reads and writes go through `security definer` RPCs that check workspace membership and role, not through raw table access | `supabase/migrations/*.sql` |
| Server authority | Every state change is a Server Action or route handler validated with Zod (type, length, enum, email shape) before it reaches the database | `src/app/**/actions.ts`, `src/app/api/**` |
| Secret handling | Database URL and demo credentials live only in `.env.local` / `.env.demo.local`, both gitignored; no password, pooler string or key is tracked in git | `.gitignore`, verified by grep |
| Session auth | Supabase SSR with HTTP-only cookies; tokens are refreshed in middleware (`proxy.ts`) and never exposed to client JavaScript | `src/proxy.ts`, `src/lib/supabase/server.ts` |
| Credential exposure | Demo role credentials are resolved **server-side** inside the `enterDemo` action; the browser only ever sends a role name, never a password | `src/app/demo/actions.ts` |
| Response caching | Authenticated routes set `Cache-Control: private, no-store` so case data is never stored by shared caches | `src/proxy.ts` |
| Least surface | `X-Powered-By` disabled; protected matcher limited to `/app/*` and `/sign-in` | `next.config.ts`, `src/proxy.ts` |
| Role enforcement | Navigation and actions are gated by membership role at the server boundary, not only hidden in the UI | `src/features/workspaces/*`, portal layout |
| PII minimization | The audit trail excludes personal identifiers and document text by design | audit screen |
| Auth error hygiene | Sign-in failures return a single generic message and distinguish only rate-limit (429) and service (5xx) states, avoiding user-enumeration | `src/app/sign-in/actions.ts` |

## 2. Hardening plan (prioritized)

### P1 — do before any real (non-synthetic) data

1. **Security response headers.** Add a strict `Content-Security-Policy` (self + Supabase origin, no inline script once nonces are wired), `Strict-Transport-Security` (2-year, preload), `X-Frame-Options: DENY` / CSP `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` locking down camera/mic/geolocation. Set them in `next.config.ts` `headers()` or in `proxy.ts`.
2. **Authentication rate limiting + lockout.** Supabase throttles, but add application-level limits on `signIn` / `enterDemo` keyed by IP and email (sliding window), plus progressive backoff and temporary lockout after repeated failures. Use an edge KV / Upstash-style store.
3. **Multi-factor authentication** for real workspace accounts (TOTP at minimum), enforced for approver and auditor roles.
4. **Audit-log immutability.** Prove the audit table is append-only: `REVOKE UPDATE, DELETE` from all application roles, write via a `security definer` function only, and consider a hash-chain (each row stores a hash of the previous) so tampering is detectable.
5. **Four-eyes / separation of duties** at the database layer: a `security definer` check that the approver recording a decision is not the analyst who wrote the recommendation, enforced in SQL, not just the UI.
6. **Session lifetime.** Short access-token TTL with refresh, an absolute session cap, and idle timeout for a portal that handles financial decisions.

### P2 — platform hygiene

7. **Dependency and secret scanning in CI** (`npm audit`, Dependabot/Renovate, Gitleaks or GitHub secret scanning) so no key is ever committed and known-vuln packages are flagged.
8. **File-upload safety** (when evidence files become real): validate MIME + magic bytes, cap size, store in a private bucket with RLS, generate short-lived signed URLs, strip metadata, and run AV/content scanning before a document is markable as verified.
9. **Structured security logging & alerting** for auth failures, permission denials, role changes and decision events — separate from the business audit trail — with alerting on anomalies.
10. **CSRF posture.** Next Server Actions carry origin checks; document that reliance and add explicit origin/allowed-host validation for any non-action mutation endpoint under `/api`.
11. **Input hardening.** Keep the existing Zod length caps; add server-side output encoding review for any field rendered as HTML, and confirm no `dangerouslySetInnerHTML` on user-supplied content.

### P3 — governance

12. **Role & permission matrix** documented and tested: a negative-case test per role per action at the service and database boundary (partly present in the DB tests — extend to full coverage).
13. **Data retention & deletion** policy for applications and documents, with a right-to-erasure path that preserves audit integrity (erase PII, keep the decision record).
14. **Secrets rotation** runbook (DB password, Supabase keys) and environment separation (demo / staging / prod projects with distinct credentials).
15. **Penetration test & threat model** before production, covering IDOR on case references, privilege escalation across roles, and tenant crossing across workspaces.

## 3. Demo-specific notes

- The demo deliberately shares synthetic accounts; those credentials are low-value and isolated to the `sample` workspace with fabricated records. They are still kept out of the repo and resolved server-side — the browser never receives a demo password even when a role card "auto-fills and signs in."
- Every decision in the demo is labelled **simulated**; no real approval, disbursement or customer communication is possible from the portal.
- Moving from demo to real data is a scope change that requires the P1 controls above and a separately approved integration plan (regulated systems, real identity, real documents).
