# Interface design system

The file motif comes from indexing, page edges and dated evidence in the product. Public pages use editorial hierarchy and generous space. The portal uses cream-tinted background, white work surfaces, short dividers and consistent grid lines. The prominent object is the case or queue entry that needs attention.

## Tokens

| Role | Proposed token and value | Usage |
| --- | --- | --- |
| Canvas and surface | `--canvas #F6F4ED`, `--surface #FFFFFF`, `--soft #EEEDE5` | Workspace canvas, papers, grouped background |
| Ink and supporting text | `--ink #182821`, `--muted #4B5A52` | Readable type over light surfaces |
| Dividers and outlines | `--line #D1D6CB`, `--control-line #6F7C70` | Quiet dividers and distinct interactive boundaries |
| Main action | `--accent #214D3D`, `--accent-hover #183D30`, `--on-accent #FFFFFF` | Primary action and shown process stage |
| Focus | `--focus #2258A2` | 2 px focus ring with 2 px separation. Use white ring on dark presentation if needed |
| Semantic pairs | good `#21593E / #E6F2E9`, warning `#70410D / #F9ECD3`, negative `#8B2D2A / #FBE9E6`, info `#294575 / #EAF0FA`, neutral `#4B5A52 / #EEEDE5` | Foreground / background for text, icon and state fill. Check every composite with actual background |
| Type | Instrument Serif for display, Inter for app and body, IBM Plex Mono for references where it helps scanning | Self-host variable WOFF2 where license permits. Budget two initial families. Portal body `0.9375rem/1.5`, supporting text `0.8125rem/1.4`, work heading `clamp(1.5rem, 1.25rem + 1vw, 2.25rem)`, hero `clamp(2.625rem, 1.95rem + 3vw, 5.5rem)` |
| Space | `0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6rem` | Align contents to shared grid. Work forms cap around `42rem`, reading prose `62ch` |
| Geometry | radii `0.25rem`, `0.5rem`, `0.75rem`; `1px` rules; short dialog shadow | Use capsules for statuses only. Keep the default portal row target `2.75rem` or taller |
| Timing | `120ms` control feedback, `160ms` scene change, `220ms` panel | Standard ease-out, use opacity and small translations where needed. Honor reduced motion |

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
