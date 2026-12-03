# Scope expansion — responsive breadth and portal feature backlog

**Status:** Proposed, 3 December 2026. **Why:** The first vertical slice proved the lending journey end-to-end, but against three professional reference portals (ERP "Threadline", MRE "Asset Performance", harness-clone "AgentForge") Casefile is thin on the surfaces that make an internal portal feel complete. This document widens the requirement in two directions — (1) responsive/presentation breadth, and (2) a prioritized feature backlog — so later slices have an agreed target. It does not change the product boundary (synthetic lending case review) or the regulated-scope reservations.

## 1. Responsive and presentation requirement (expanded)

The portal must hold up from a phone to a presentation wall, using rem units and real media queries — not just a fluid font.

| Class | Width | Requirement |
| --- | --- | --- |
| Phone | 360–430px | Single column, no horizontal scroll, 16px gutters, tap targets ≥44px, sidebar collapses to a stacked/disclosed nav |
| Tablet | 600–1024px | Single-column hero, banner or rail nav, two-up cards where they fit |
| Desktop | 1024–1600px | Full sidebar + topbar shell, multi-column case detail (≈60/40) |
| Large / TV | 1600–2560px+ | Fluid rem root scales type (`clamp()`), `--content-max` steps up and content stays centered, not stretched |
| Print | — | Case file and audit trail print cleanly (`@media print`): hide nav/actions, black-on-white, show IDs and timestamps |

**Shipped so far:** fluid rem root (`clamp(100%, 57.14% + 0.381vw, 114.29%)`), `--content-max` steps at 1800/2400, mobile hero overflow fixed, portal workbench collapses to a stacked top card on narrow. **Still to add:** a true left-sidebar shell on desktop (currently a top banner at all widths), print stylesheet for the case file and audit trail, and TV review checks per the responsive spec.

## 2. Feature backlog (synthesized from the three reference portals)

Mapped to Casefile's four roles (intake / credit analyst / approver / auditor) and marked **Shipped**, **Now** (this wave), **Next**, or **Later**. Each item cites the reference pattern it adapts.

### Shell & navigation
- **Left-sidebar + topbar shell** — grouped nav sections, icons, active chip + accent bar — *ERP Shell, MRE Shell, harness app-shell*. **Now.**
- **PageHeader primitive** — breadcrumb + record id + title + description + actions on every screen — *ERP PageHeader*. **Now.**
- **Topbar** — workspace name, user chip with role, sign out — *ERP topbar*. **Now.**
- **Nav live count badges** — e.g. "cases awaiting you" on the queue item — *ERP/MRE count badges*. **Next.**
- **Command palette (Ctrl/⌘-K)** — search cases + jump to any screen/action, mono-ID rows — *ERP cmdk, harness palette*. **Next.**
- **Role impersonation ("View as role")** — switch persona to QA permissions; the demo already has role entry, this makes it in-session — *ERP SwitchUserDialog*. **Next.**
- **Notifications center** — bell + unread + per-item record links — *ERP topbar*. **Later.**
- **Workspace switcher** — for the 2 demo workspaces — *ERP workspace-switch*. **Later.**

### Case queue
- **Stat-tile summary row** — totals, assigned-to-you, awaiting decision, overdue — *ERP Stat, MRE Stat*. **Now.**
- **DataTable upgrade** — sortable headers (aria-sort), stacked cells (mono id + title + meta), row-click-to-open that ignores inner controls, skeleton + empty states — *ERP DataTable*. **Next.**
- **Filter chips with counts + persisted-in-URL filters** — stage, assignee, amount band — *ERP FilterChips, MRE URL filters*. **Next.**
- **Board (Kanban) view** of the queue keyed on stage with drag-to-advance, toggled against the list — *harness task-views*. **Later.**
- **SLA / aging clocks** — "due in 2d", "overdue 4h" — *ERP SlaClock*. **Next.**
- **CSV export** (BOM-prefixed) of the queue and reports — *ERP/MRE downloadCsv*. **Next.**

### Case detail
- **Tabbed detail** — Overview / Evidence / Assessment / Audit — with number-key shortcuts — *harness tabbed workspace, ERP ProjectDetail tabs*. **Next.**
- **"How this was assessed" transparency panel** — show the inputs behind the recommendation (amount, verified docs, risk notes), ideally with a live-recompute field (e.g. exposure/affordability) — *MRE "how calculated"*. **Next.**
- **Evidence provenance drawer with citation chips** — click a cited document to scroll/highlight the source; handle "needs mapping"/stale versions — *MRE ExplainDrawer*. **Later.**
- **Immutable activity timeline** in the detail (actor · action · revision · time-ago) — *harness History, ERP Timeline*. **Now (lightweight).**

### Decisions & approvals (approver)
- **Approvals queue** — a focused "needs your decision" stack with Approve / Return + required reason — *harness SafetyApprovals, ERP ApprovalDialog*. **Next.**
- **Approval dialog with attached evidence + mandatory return-reason written to the audit trail**, with maker≠checker enforced in SQL (four-eyes) — *ERP ApprovalDialog + SoD*. **Next** (SoD in SQL is **P1 security**, see [security](SECURITY.md)).

### Reports & audit
- **Metrics dashboard** — pipeline by stage (have), plus decisions-over-time, aging, approval rate, using stat tiles + hand-rolled SVG charts — *harness usage, MRE charts*. **Next.**
- **Report catalogue** — card grid of available vs planned (lock badge) reports; export logged to audit — *ERP Reports*. **Later.**
- **Audit log as a filterable, exportable first-class screen** — have a basic version; add module/case filters, search, CSV — *ERP audit tab*. **Next.**

### Access & governance
- **RBAC permission matrix screen** (roles × actions, view/edit/approve) — *ERP Users & Access*. **Later.**
- **Access-denied screen** + **"coming soon" tagging** for honest progressive disclosure — *ERP*. **Now (small).**

### Cross-cutting UI primitives to standardize (from all three)
Status badge with `toneFor(status)` map (have — extend), `Stat` KPI tile, `Meter`/`Progress`, `Field` (label + required + hint + inline server error), `RadioCards` for decisions, `Dialog` (create) vs `Drawer` (detail), `Stepper`, `Timeline`, `Toolbar`, `EmptyState`, `Callout`, toast feedback on every mutation, skeleton loaders. Mono/tabular numerals everywhere; borders-at-rest with shadows only for floating layers.

## 3. This wave ("Now")

The immediately next build delivers: the **left-sidebar + topbar shell**, a **PageHeader** primitive on every screen, a **stat-tile summary** on the queue/home, a lightweight **activity timeline**, an **access-denied/coming-soon** affordance, the professional **split-screen login** with role auto-fill + auto-sign-in, and the **animated lending-flow SVG** on the landing and login. Everything else is sequenced under **Next**/**Later** above and remains hidden until it works through its normal entry point, per the project rules.
