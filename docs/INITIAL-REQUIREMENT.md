# Initial requirement and project plan

This file re-captures the brief in the user's own words, records the research and
design decisions taken from the user's reference portals, and lays out the phased
plan. It supersedes the earlier Codex-generated planning as the entry point; the
accurate technical specs (ARCHITECTURE, SUPABASE, PORTAL) still describe the running
system and remain valid. Read this first, then [README](README.md).

## 1. The brief (as given)

Build **Casefile** — a credible, modern BFSI demo: a lending **case-review** product
with a public marketing site and a signed-in portal. It must:

- Look **professional and distinctly ours**, not generic AI output. Take design
  reference from the user's own portals (MRE, ERP, harness-clone).
- Have real **hero sections** with **custom-made SVG**, proper user flows, custom
  icons, and a coherent visual identity (logo, gradients, assets).
- Cover the whole stack: **UI, frontend, backend, Supabase DB, infra/CI**.
- Be **responsive with relative units (rem) and real media queries** for phone,
  tablet, desktop, and large screens — **TV, desktop, presentation**.
- Keep **no static data in the product surfaces** — case data flows through the
  database; only structural marketing copy and interface labels are code.
- **Build trust** with honest, working flows and evidence, synthetic data only.

## 2. Research — what the reference portals taught us

Two of the user's recent portals were inspected in depth (`F:\MRE\MRE` —
"Asset Performance"; `F:\dwarkesh\erp\ERP` — "Threadline"). Their shared DNA is the
house style Casefile now follows:

- **"One dark, two lights, one accent"** palette on **cool slate neutrals** (never
  warm cream), with semantic status colours reserved strictly for meaning.
- A distinctive **sans + IBM Plex Mono for IDs/numbers**, self-hosted via Fontsource
  (no Google Fonts request), variable numeric weights, tabular numerals.
- A single **`tokens.css`**, hand-written CSS, **no Tailwind**; semantic tokens that
  components consume, never raw ramps.
- A **bespoke hand-coded SVG** as the hero centrepiece — a *live simulated product
  window*, not a stock image — plus a **conceptual motif** carried from logo to
  favicon to hero (MRE "inspection frame", ERP "thread through nodes").
- **Gradient buttons, gradient-text headings, soft radial-glow backgrounds**, a dark
  closing CTA band, tasteful motion that honours `prefers-reduced-motion`.
- A **split-screen "sign in as a role"** login with one-click demo accounts.
- A **fluid root font-size** that scales up on 4K/TV plus a widening content measure —
  the answer to the TV/desktop/presentation requirement.

## 3. Design direction (locked this session)

- **Name / motif:** Casefile — "every decision has a record." Motif: a **case page
  with an approval check / audit trail**, in the logo, favicon, hero console and login.
- **Palette:** **Emerald** (credit / approval / money) accent on cool slate neutrals.
  Emerald is topic-appropriate for lending decisions and distinct from the teal of MRE
  and ERP. Full tokens in [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md) and `src/app/tokens.css`.
- **Type:** Instrument Sans (body + headings) + **Instrument Serif italic accent**
  (the "serif-accent" move) + IBM Plex Mono (eyebrows, IDs, numbers).
- **Hero:** a **live case-review console** — case LC-1042 moving intake → evidence →
  review → an independent, simulated decision, with a live audit-trail feed.

## 4. Stack

- **Frontend/backend:** Next.js 16 App Router, React 19, TypeScript, server components
  and server actions. Hand-written CSS with `tokens.css` + CSS Modules. Zod validation.
- **Database:** hosted Supabase (`vuamnjuiuhzinhtamhox`) — Postgres with a private
  `casefile` schema, `security definer` RPCs enforcing identity + membership, audit
  events written in the same transaction as each change. See [SUPABASE.md](SUPABASE.md).
- **Auth:** Supabase Auth, HTTP-only SSR cookies, role-based (single portal, four
  operational roles + admin). Demo = one-click role accounts.
- **Infra:** Vercel (hosting, `casefile-bfsi`), GitHub CI, a hosted-migration workflow.
  Secrets (`DATABASE_URL`, keys, demo credentials) live only in gitignored `.env.local`
  — never committed. Connection template in [DATABASE-CONNECTION.md](DATABASE-CONNECTION.md).

## 5. Roles (single portal, access follows the job)

| Role | Owns | Good outcome |
| --- | --- | --- |
| Intake officer | Open applications, supply requested evidence | A complete file ready to claim |
| Credit analyst | Review documents, resolve stale evidence, recommend | A recommendation naming the exact evidence used |
| Approver | Review recommendations, record a decision | An independent decision, or a return with a reason |
| Auditor | Inspect activity, follow the pipeline | Confidence every stage change is accounted for |
| Administrator | Workspace + membership admin only | No operational case access by default |

## 6. Phased plan

1. **Design system + public site** — tokens, fonts, logo, live-console hero,
   Workflow / Roles / Trust pages. **Done.**
2. **Portal entry** — split-screen demo role picker and sign-in. **Done.**
3. **Portal interior pass** — re-theme the workspace shell, queue, case, evidence and
   review surfaces to the new system with intent (currently on the palette via token
   aliases). **Next.**
4. **Responsive / presentation** — verify phone, tablet, desktop, TV/4K and a read-only
   presentation mode per [RESPONSIVE.md](RESPONSIVE.md).
5. **Deploy** — push to GitHub, Vercel production, confirm the hosted flow.

## 7. Current status

- Design system (`src/app/tokens.css`), public landing with the live case console,
  Workflow / Roles / Trust, and split-screen demo + sign-in are **built and verified**
  on desktop and mobile; lint, typecheck, DB tests and production build pass.
- The backend (all migrations incl. the decision portal) is **live on hosted Supabase**
  with seeded cases; the demo signs in end-to-end. No secret is tracked in git.
- **Not yet deployed:** the frontend rebuild is committed locally, not pushed.
