# Abhaya Insurance portal

Claims and renewal digitisation for an Indian health and motor insurer: claims intake to settlement, renewal outreach
to policy issuance, and the claims-to-renewal link between them. One Next.js app with four front doors, each with its
own accent and roles:

| Path | Portal | Who |
| --- | --- | --- |
| `/c` | Customer | Policyholders (web and phone) |
| `/p` | Partner | Network hospitals, garages, surveyors, agents |
| `/ops` | Operations workbench | Claims, medical, motor, renewal and fraud staff, managers |
| `/admin` | Control console | Rules, configuration, users, audit |

Public routes: `/` (landing), `/sign-in`, `/report` (claim intimation without an account), `/transparency`.

## Read before changing something

Start at [docs/README.md](docs/README.md). The requirement pack in [docs/requirements/](docs/requirements/) is the
product specification; [docs/BUILD_GUIDE.md](docs/BUILD_GUIDE.md) is the architecture and data model.

| Working on | Read |
| --- | --- |
| A page | [18 page-by-page blueprint](docs/requirements/18-page-by-page-portal.md) (page IDs C1–C18, P1–P11, O1–O12, A1–A8) and [21 design system](docs/requirements/21-design-system-brand-and.md) |
| Claims | [06 claims module](docs/requirements/06-claims-module.md) (CLM-01 to CLM-12), [09 records and statuses](docs/requirements/09-core-records-and-how.md) |
| Renewals | [07 renewal module](docs/requirements/07-renewal-module.md) (REN-01 to REN-12), [09](docs/requirements/09-core-records-and-how.md) |
| Claims-to-renewal | [08 C2R intelligence](docs/requirements/08-claims-to-renewal-intelligence.md) |
| Roles and permissions | [05 users, roles and portals](docs/requirements/05-users-roles-and-portals.md) (must-not list, authority limits) |
| Rules, models, AI | [10 decisioning governance](docs/requirements/10-ai-rules-and-decisioning.md) |
| External systems | [11 integrations](docs/requirements/11-integrations.md) and [docs/integrations/](docs/integrations/) |
| Payments, security, regulatory clocks | [12 security and compliance](docs/requirements/12-security-payment-controls-and.md) |
| Admin console | [22 admin](docs/requirements/22-the-admin-user-and.md) |

[docs/GAP-ANALYSIS.md](docs/GAP-ANALYSIS.md) records where the build started. `docs/archive/casefile` is the retired
lending prototype this repository grew from: do not build from it.

**Next.js 16.5 differs from older versions.** Read the relevant guide in `node_modules/next/dist/docs/` before using
an API you have not used in this repo (see [AGENTS.md](AGENTS.md)).

## Stack and commands

Next.js 16.5 App Router, React 19.3, TypeScript strict, Zod 4, `pg` against hosted Supabase Postgres 17 (schema
`insure`), Supabase Auth for identity. Node 24.

| Command | Does |
| --- | --- |
| `npm run dev` | Dev server on http://localhost:3000. The user usually has one running: reuse it, never start a second. |
| `npm run check` | ESLint, `next typegen` + `tsc --noEmit`, and `node --test tests/*.test.ts` |
| `npm run db:migrate` | Applies `supabase/migrations/*.sql` with checksums |
| `npm run db:seed` | Rebuilds the seeded book of business. It wipes the `insure` schema every run |
| `npm run db:seed-config` | Adds missing live configuration only. It does not change a config item that is already live |

Tests run on Node's strip-only TypeScript: no `enum`, no parameter properties, no namespaces, and server modules
import each other with relative `.ts` paths so the tests can load them.

`pg` returns `timestamptz` and `date` columns as `Date` objects, even where a row type says `string`. Cast in SQL
(`col::text`) or convert before calling string methods, and take calendar days in IST (`isoDate` in
`src/server/clock.ts`).

## Where code lives

| Path | Holds |
| --- | --- |
| `src/app/{c,p,ops,admin}` | Pages, server actions (`actions.ts` beside the page) and route handlers per portal |
| `src/server/command.ts` | `command(name, fn)`: the only path for writes. Resolves the actor, runs `fn` in one transaction, flushes events and audit, turns `DomainError` into a plain message. `read(fn)` for server components |
| `src/server/domain/` | Write logic per area (`claims/`, `renewals/`, notify, grievances, admin). Status changes happen here only |
| `src/server/engines/` | Pure, versioned decision logic: coverage, triage, STP, fraud, quote, propensity, NBA, C2R. No I/O |
| `src/server/read/` | Read models (projections) per portal |
| `src/server/adapters/` | Every external system. Real: OCR (`ocr.ts`), core policy system (`core-policy.ts`), messaging (`messaging.ts`). Still simulated in `index.ts`: bank penny-drop and payouts, payment gateway, VAHAN, licence and registry lookups, virus scan |
| `src/server/documents/` | Issued PDFs (policy schedule, premium receipt, 80D certificate) |
| `src/server/policy.ts` | Role, scope, masking, maker-checker and authority checks |
| `src/server/config.ts` | `liveConfig(kind, key)`: versioned, approved configuration (thresholds, templates, checklists, SLAs, authority matrix) |
| `src/ui/` | Shared primitives (`@/ui`) and `tokens.css`. `src/i18n/` holds the English and Hindi dictionaries |
| `tests/` | Engine, domain and adapter tests |

## Rules that never break

1. Automation may approve or pay; it never rejects or reduces a claim. An adverse outcome needs a named person with authority.
2. Statuses change only through the domain functions. Money, decisions, status history, coverage sheets and audit are append-only (enforced by triggers).
3. Amounts are integer paise. Show them with `formatINR` (₹ and Indian grouping).
4. Maker and checker differ for payments, payee changes, configuration and rejections, checked on the server (`assertMakerChecker`).
5. Every automated decision stores its rule or model ID, version and inputs.
6. Medical, ID and bank fields are masked by default; every reveal is logged with a reason.
7. Partners see only records assigned to them. Check permissions in the server action or domain function, never only in the UI.
8. Card data never reaches our servers. LLM output explains and drafts; it never produces an amount or a decision.
9. Values shown as read, fetched or verified come from the real source. Document fields come from the uploaded file (`adapters/ocr.ts`), never from what the claim already says. When a source is unavailable, say so and route to a person.
10. Customer pages meet WCAG 2.2 AA and work in English and Hindi.

## Interface rules

- **Relative units only.** rem for spacing, type, borders and breakpoints; %, vw, vh, dvh, fr or `clamp()` for layout. No px in CSS, inline styles or component size props. Exceptions: SVG user units inside a viewBox, IntersectionObserver `rootMargin` strings, and library JS APIs that take pixels (convert from rem).
- **Tokens, not values.** Colours, spacing and radii come from `src/ui/tokens.css`. Red (`--status-critical`) is for breaches and failures only; deductions use `--money-deduction`. Check the dark theme (`[data-theme="dark"]`).
- **The product reads as real.** No "demo", "sample", "synthetic", "fictional" or "simulated" wording, and no fake regulator or registration numbers (leave the field out instead). This applies to UI copy, both dictionaries, messages and seed data.
- **Plain copy.** Short sentences, no em dashes in visible prose. "We paid ₹18,400 of ₹21,000. Here is why", not "adjudicated as per T&C".
- **Bilingual.** Every customer-facing string has a Hindi version.
- **Layout reference.** The sibling project `F:\MRE\MRE` is the reference for widths, responsive behaviour and graphics.

## Configuration and integrations

- Message templates, thresholds, checklists and SLAs are live configuration in `insure.config_items`, seeded from code (`src/server/domain/templates.ts`, `scripts/config-catalogue.ts`). Changing the code default does not change a live item: publish a new version through the admin console (maker-checker) or the change only reaches fresh databases.
- External systems are documented in `.env.example` and [docs/integrations/](docs/integrations/). For the real adapters, unset variables mean the portal uses its own records (core policy) or records the send as not delivered (messaging). Replacing a simulated adapter with a regulated live integration (bank, payment gateway, VAHAN) is separately approved scope.
- Third-party hosts the browser loads must be in the CSP in `next.config.ts` (today: OpenFreeMap tiles for the network map).
- Packages loaded by path at run time (OCR) are listed in `serverExternalPackages` and `outputFileTracingIncludes` in `next.config.ts`.

## Before calling work done

- Run `npm run check`. Report the actual results, including warnings you left.
- Check permissions and negative cases at the server and database boundary, not just the happy path.
- In the browser at http://localhost:3000, sign in through the role picker and check keyboard use and the loading, empty, error and conflict states, at a phone width (375) and a desktop width. For presentation changes, also check the dark theme, Hindi and print.
- Keep a capability hidden until it works through its normal entry point.
- Commit or push only when asked.
