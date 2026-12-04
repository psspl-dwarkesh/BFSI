[← 20. Role-specific task views: a day in each seat](20-role-specific-task-views.md) · [Index](../README.md) · [22. The admin user and control console, in depth →](22-the-admin-user-and.md)

# 21. Design system, brand and the feel of security

The brand promise is "nothing hidden": calm colours, visible clocks, named people, and money always itemised. One token-based design system drives all four front doors, so the product feels like one company everywhere; each front door gets its own accent so staff juggling windows never mistake which surface they are in. All values below are a starting palette for the client to confirm against their brand book.

## 21.1 Colour tokens

| Token | Light | Dark | Used for |
| --- | --- | --- | --- |
| `brand/primary` | #0B3C5D deep trust navy | #7FB3D5 | Headers, primary buttons, links |
| `brand/primary-pressed` | #082C45 | #9CC6E3 | Pressed/hover |
| `accent/customer` | #0E7C66 insurance teal | #4FD1B5 | Customer-portal highlights, success-adjacent actions |
| `accent/partner` | #275D8C steel blue | #6FA8DC | Partner-portal highlights |
| `accent/ops` | #4A4E69 slate | #9A9EC2 | Workbench highlights |
| `accent/admin` | #5B3E8C governed purple | #B39DDB | Control-console highlights — "you are changing the system" |
| `status/good` | #1E7A46 | #57C784 | Paid, approved, within SLA |
| `status/warning` | #B7791F | #E5B567 | Clock under 25% remaining, pending items |
| `status/critical` | #B3362B | #E8766B | Breach, rejection recommended, failed payment |
| `status/info` | #2F6DAE | #82B1E0 | Neutral updates |
| `money/positive` | #1E7A46 | #57C784 | Amount payable |
| `money/deduction` | #8C4A2F | #D99A7E | Deducted lines — distinct from "error red": a deduction is explained, not alarming |
| `surface/page` | #F7F8FA | #14161A | Background |
| `surface/card` | #FFFFFF | #1D2026 | Cards, tables |
| `text/primary` | #1A1D21 | #ECEEF1 | Body |
| `text/secondary` | #5A6470 | #9BA3AE | Captions, timestamps |
| `border/default` | #D8DDE3 | #333842 | Dividers, inputs |
| `security/verified` | #0E7C66 + lock glyph | same | Verified payee, verified device, signed documents |

Rules: colour is meaning — the status palette is reserved for state and never used decoratively; red appears only for breaches and failures, never for deductions or ordinary emphasis, because a settlement sheet full of red reads as punishment; one accent per surface; every pair above passes WCAG AA contrast on its surface.

## 21.2 Typography, spacing, components

- **Type:** a high-legibility UI family with strong Devanagari and regional-script companions (for example Inter + Noto Sans family). Scale 12/14/16/20/24/32; numbers in tables use tabular figures so amounts align; money always with the ₹ symbol, Indian digit grouping (1,00,000), and never truncated.
- **Spacing and shape:** 8-point grid, 8px radius on cards and inputs, 1px borders over shadows; density toggle on the workbench (comfortable for customers, compact for operations).
- **Component library (one set, four themes):** status chip, promise-clock (countdown ring with absolute time on hover), timeline, document card with per-document state, line-item adjudication grid, deduction row (amount + reason + clause link), masked field with logged reveal, maker-checker diff panel, consent toggle with timestamp, offer card with "why am I seeing this", queue row with SLA colour rail, kill-switch confirm (type-to-confirm), empty states that explain the happy path, and skeleton loaders everywhere data is fetched.
- **Motion:** 150–200ms ease transitions only; the single deliberate animation is the promise clock tick and the timeline step completing — movement means progress, nothing else moves.

## 21.3 Trust and "sense of security" patterns

These are product features, not decoration; each maps to a control in section 12.

| Pattern | Where | What it signals |
| --- | --- | --- |
| Verified-payee card: bank name, masked account, name-match tick, "verified on ‹date›" | C12, O5, P11 | Money goes to the right person (12.3) |
| Cooling-off badge on any recently changed contact or account | C12, O5 | Changes are watched (12.2) |
| "We will never ask for your OTP or card PIN" strip on login and payment pages | C1, C10 | Anti-phishing education |
| Last login + device list with one-tap sign-out-everywhere | C15 | The customer controls access |
| Named human on every claim and every adverse letter | C5, C8 | Accountability (10.2) |
| Timestamped audit line under every status ("moved to assessment, 14:32, by rule STP-7") | C5, O2 | Nothing happens silently |
| Lock icon + reveal-with-reason on masked fields | O2, P-pages | Staff access is logged (5.3) |
| Session-expiry warning with save-draft, not data loss | All | The system is careful with work |
| Document receipt: hash + "received 14:02" per upload | C6 | Upload once, provably |
| Compliance footer: IRDAI registration, grievance ladder, ombudsman link | Customer pages | Regulated and accountable |
| Payment pages visibly served by the authorised payment partner | C10 | Card data never touches the portal (12.3) |

## 21.4 Feels-like-a-product polish checklist

Onboarding tour per role on first login; global search (claim, policy, person) with permission-filtered results; keyboard-first workbench (j/k queue walk, enter to open, a to approve within limit); undo where reversible and type-to-confirm where not; offline banner with queued actions; print-perfect PDFs for settlement sheets and approvals; branded WhatsApp/SMS/email templates that match the portal's voice; language switch that changes everything including dates and numerals; and a status page admins can show when something is down. Voice and tone: plain sentences, no jargon ("we paid ₹18,400 of ₹21,000; here is why" — never "claim adjudicated as per policy T&C").

## 21.5 White-label readiness

Every colour, logo, font, product name and template string is a tenant-level token, so the same build can carry the client's brand (or a second brand later) without code changes — the design system is configuration, which also keeps the demo re-skinnable for different prospects in minutes.

---

[← 20. Role-specific task views: a day in each seat](20-role-specific-task-views.md) · [Index](../README.md) · [22. The admin user and control console, in depth →](22-the-admin-user-and.md)
