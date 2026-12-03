# Full development plan

This plan takes the initial intake slice to a rehearsable synthetic demo. [Product](PRODUCT.md) owns workflow scope, [Delivery](DELIVERY.md) owns acceptance scenarios, and the [hardening backlog](HARDENING-BACKLOG.md) owns known verification and research gaps. Update this plan when a dependency moves or a release gate fails.

## Planned increments

| Increment | Vertical slice | Dependencies | Acceptance evidence |
| --- | --- | --- | --- |
| 1 · Intake and browser workspace | Supabase schema, role accounts, sign-in, workspace picker, queue, versioned intake actions, analyst claim, and case history | Disposable test project and synthetic role accounts | Two users complete intake to `in_review`. Reload preserves the case. Cross-tenant and role removal tests pass against Auth and PostgREST |
| 2 · Evidence and return loop | Checklist, versioned documents, analyst requests, draft responses and requeue. Ship the visual comparison with the document service | Durable private storage design and approved synthetic fixture documents | October version remains in history after November replacement. Only verified/finalized evidence counts. Recovery for abandoned uploads, denied access and repeated finalize passes |
| 3 · Assessment and decision | Analyst draft and submission, evidence snapshot, independent approver queue, verified approval or decline and return for reassessment | Evidence version contract and confirmed demo decision rules | Case cannot self-approve. Returning retains earlier assessment. Concurrent tentative decisions yield exactly one persisted result |
| 4 · Public story and large-room demo | Workflow, Roles, Trust and demo pages plus read-only presentation. Use the same synthetic case and route-specific controls | Stable story facts, early design comparison, rights-cleared or original sample assets | Visitors walk from the hero to the worked example without credentials. Verify keyboard, 320 CSS px, 4K/presentation viewport and a physical screen if available |
| 5 · Audit, operations and release | Auditor and admin entry points, masked activity and exports, repeatable isolated demo sessions, deterministic seed, operator runbook and preview release | Decisions and event contracts, role/retention decisions, preview project | Two independently seeded sessions. Audited export stays in scope. Confirm recoverability, release and reset steps with a clean seed |

Increments 2 and 4 can progress in parallel after naming and public fixture fields stabilize. Increment 3 builds on actual evidence identifiers. Start actual Supabase verification in increment 1 before using the same auth and RPC boundaries for evidence. Delay a writable public demo until isolated provisioning, expiry and cleanup are proven.

## Design and implementation checkpoints

- At kickoff, name the target role, next action, state change, chosen responsive pattern and shared component. Use the existing queue status vocabulary. Review any proposed product language against one realistic record.
- For new routes, sketch phone and desktop with the same sample case. Verify role access, layout order and visible saved results before increasing polish. Use purposefully designed loading, empty, failure, conflict and restricted views. Reserve decorative motion for public scenes where it helps explain a sequence.
- Keep application checks and SQL checks distinct. Use a repeatable database fixture with at least two workspaces and two staff accounts. Add independent browser contexts for role journeys. Test mixed permissions, tenant hiding and the version expected by every write. Confirm refresh and bookmarked entry routes with a real browser.
- Before release, use [responsive rules](RESPONSIVE.md) to capture comparable narrow, desktop and presentation layouts. Verify contrast and keyboard flow manually alongside automated checks. Capture one complete public route-to-case route walkthrough and one multi-role portal walkthrough.

## Research decisions still needed

1. **Product ownership and market.** Agree intended lender, jurisdiction, sample currency, real workflow boundaries, reporting ownership and which steps are human or provider-driven. Keep the current scenario synthetic while these remain open.
2. **Security and operations.** Decide account lifecycle, MFA, branch access model, infrastructure owner, scoped support access, log redaction, recovery objectives, and a deletion/retention matrix for each evidence and audit type.
3. **Evidence acceptance.** Decide allowed formats, size, checklist types, secure viewer, revision rules and when verified status expires. Test upload and download behavior under expired sessions and between tenants.
4. **Trust and brand.** Choose final name and logo, approve source claims and artwork rights, and check the hero and role views with someone who has not read the brief. Capture whether they can describe the workflow and find the right entry point.
5. **Performance expectations.** Agree expected queue size, number of staff, peak writes and reporting volume. Benchmark the chosen targets instead of presenting sample counts or timings as real evidence.
