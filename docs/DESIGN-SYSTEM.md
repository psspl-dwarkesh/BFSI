# Interface design system

The file motif comes from indexing, page edges and dated evidence in the product. Public pages use editorial hierarchy and generous space. The portal uses cream-tinted background, white work surfaces, short dividers and consistent grid lines. The prominent object is the case or queue entry that needs attention.

## Tokens

The implemented source of truth is `src/app/tokens.css` ("one dark, two lights, one
accent" — Emerald on cool slate). Components consume the semantic layer
(`--fg-*`, `--bg-*`, `--line-*`, `--accent*`), never the raw ramps.

| Role | Token and value | Usage |
| --- | --- | --- |
| Canvas and surface | `--bg-page #f3f7f5`, `--bg-surface #fff`, `--bg-sunken #e8efeb` (slate ramp `slate-50…950`) | Page canvas, cards, grouped background. Darks `--slate-900 #16241e`, `--slate-950 #0c1611` for sidebar, hero console, CTA, footer |
| Ink and supporting text | `--fg-default #16241e`, `--fg-muted #5a6c65`, `--fg-subtle #7a8c85` | Readable type over light surfaces; `--fg-on-inverse` / `--fg-inverse-muted` on dark |
| Dividers and outlines | `--line-subtle`, `--line-default #dae4df`, `--line-strong #c5d3cd` | Quiet dividers and distinct interactive boundaries |
| Main action (Emerald) | `--accent #0f7a52`, `--accent-hover #0b6344`, `--accent-soft #f0faf5`, `--accent-glow #34d399` (on dark) | Primary action, process stage, approval. Gradient `--grad-accent` on buttons |
| Focus | 2 px ring at 2 px offset in `--accent`; `--ring` emerald glow for inputs | White ring on dark presentation if needed |
| Semantic pairs | ok `#0f7a52 / #dcf1e6`, warn `#8a5a0f / #fbecc9`, risk `#a3302b / #f8dcda`, info `#24599a / #dce8f7`, neutral `#5a6c65 / #e8efeb` | Reserved for meaning, never decoration. Approve = emerald, decline = risk red |
| Type | **Instrument Sans** (body + headings), **Instrument Serif** *italic accent* (`.serif-accent`), **IBM Plex Mono** (eyebrows, IDs, numbers). Self-hosted via Fontsource | Body `0.875rem/1.55`, display `--display-1/-2/-3` fluid `clamp()`, tabular-nums on all numbers, `font-feature-settings: "ss01","cv11"` |
| Gradients | `--grad-accent` (buttons), `--grad-ink-text` (gradient-text headings), `--grad-hero` (soft radial glows), `--grad-band`/`--grad-console` (dark surfaces) | Central to the premium feel; used sparingly and purposefully |
| Space | 4px grid `--space-1…12` | Align to the shared grid. Work forms cap `42rem`, reading prose `62ch` |
| Geometry | radii `--radius-sm…2xl` (5–20px); 1px rules; shadows only for floating things | Capsules for statuses only. Portal row target `2.75rem`+ |
| Timing | `--dur-fast 120ms`, `--dur-base 200ms`, `--dur-slow 320ms`; `--ease-out` | Opacity + small translations; honour `prefers-reduced-motion` |
| Large screens | Fluid root `html { font-size: clamp(100%, 57.14% + 0.381vw, 114.29%) }` + `--content-max` steps up at 1800/2400px | UI scales up on TV/4K/presentation rather than only centring |

Use tabular numerals for amounts and dates. Use a Unicode-capable text fallback for `₹`. Status color and icon always have a visible label. Format visually negative values with sign plus text context. Validate regular text at 4.5:1 and UI indicators and large text at applicable 3:1 minimums. Keyboard focus must remain visible through sticky headers and overlays. [WCAG 2.2](https://www.w3.org/TR/WCAG22/)

## Shared components and ownership

| Component | Inputs and use | Required behavior |
| --- | --- | --- |
| `Button`, `InlineLink`, `IconButton` | Variant, size, disabled/pending and accessible name | Submit vs navigate semantics, same width while pending, visible focus, title can expose icon meaning |
| `StatusBadge`, `RoleLabel`, `SampleNotice` | Typed status, role, fixture context | Translate status with one dictionary. Status variants include draft, ready, in review, needs evidence, decision ready, approved, declined |
| `Field`, `ErrorSummary`, `AmountInput` | Label, hint, current value, server/client error | Explicit association, `aria-invalid`, native labels, locale display and fixed decimal input guidance |
| `PublicHeader`, `CaseStory`, `EvidencePreview` | Nav model and typed public projection | Responsive disclosure, accessible scene changes and text alternatives to art |
| `WorkspaceShell`, `PageHeader`, `WorkspacePicker` | Membership, selected workspace, active route, permitted links | Keyboard navigation, skip link, context clear, mobile drawer with focus return |
| `CaseQueue`, `FilterBar`, `Pagination` | Case summaries, URL params, server result and cursor | Semantic table on desktop. Compact labelled case list on mobile. Expose sort and filter counts, clear filters and preserve back navigation |
| `CaseHeader`, `CaseTabs`, `ActionBar` | Stage, owner, allowed workflow action, URL tab | Role-aware labels derived from capability results and same stage dictionary. Confirmation describes outcome and required fields |
| `EvidenceChecklist`, `DocumentVersions`, `EvidenceViewer` | Document type, current/version history and rights | Progress, rejected file, expired link, secure open, explicit download and keyboard support. Status stays visible on small screens |
| `ActivityTimeline`, `AuditTable`, `MetricTile` | Time, actor, action, record link, period, definition | Accessible dates, labelled missing values, aligned amounts and optional accessible chart companion table |
| `Skeleton`, `EmptyState`, `InlineError`, `Toast`, `ConfirmDialog` | Permission, status feedback and recovery | Feedback can be read with assistive tech. Dialog uses proper focus trap/return. Destructive or terminal actions summarize next state |

Prefer native table, disclosure, semantic regions and forms. Use Radix where it solves focus management or complex keyboard behavior. For route navigation use links with `aria-current` where appropriate. For tabs that reveal embedded panels on the same page follow the tabs pattern. Decorative icons never carry a second accessible name. [WAI tabs pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/)

## Visual freeze checks

- Compare hero drafts with identical sample copy and record at 390 and 1440 CSS px. Keep one central image or artifact per section, proof next to claims, and shared edges aligned. The case story should be distinguishable from a generic SaaS grid in a grayscale screenshot.
- In the portal, open a case and show the next step within the initial viewport on common desktop sizes. The narrow viewport shows the next action early and leaves it reachable when validation errors open. Give different case states different useful content rather than reusing a decorative KPI layout.
- Compare a populated queue, empty search, upload failure and decision confirmation at phone and desktop. Check long names, browser zoom, light and dark evidence preview, high-contrast system mode, and reduced motion.
