# Research and design decisions

Research reviewed on 3 December 2026. Reference apps establish patterns and tastes. Their workflows, implementation shortcuts and visual assets are project-specific.

## Portal reference review

| Reference and evidence inspected | Decision for Casefile | Product and engineering check |
| --- | --- | --- |
| Threadline ERP at local `0e4dd91`. `prototype/src/showcase/Hero.tsx`, the README, source preservation, role-based demo, record URLs, and module/command boundaries. [ERP repository](https://github.com/psspl-dwarkesh/ERP) | Give the public hero a compact case scene and use a stable record URL across the demo. Organize portal slices around business commands. | Follow the same case from queue to assessment, decision and audit. Public events remain labelled illustrative. |
| Asset Performance MRE at local `18e66c6`. `docs/DESIGN.md`, `AGENTS.md`, custom `HeroScene.tsx`, real task in welcome, investigation/evidence pairing, narrowed view. [MRE repository](https://github.com/psspl-dwarkesh/MRE) | Let case evidence enter the diagram and make the case a useful prototype artifact. Give reviewers a wide stage with a separate evidence pane and keep the case action reachable on mobile. | A static first frame explains the flow, and the same screen works with reduced motion. Carry over the clarity of the evidence layout and separate Casefile's identity from MRE's. |
| AutoAxis DMS at local `52f41c2`. `README.md`, `docs/showcase-depth.md`, `apps/web/src/app/LandingPage.tsx`, connected Customer/Vehicle record and preview modes. | Use role perspectives over one persistent case. Keep the public preview interactive and distinguish intentional demo fixtures from dependency errors. | Selecting a different role changes the next action and keeps the file reference. When Supabase is unavailable, show a recoverable error in the authenticated portal. |
| AI Harness README sections Requirement chat and planning, Building and Project memory. [AI Harness repository](https://github.com/psspl-aman/harness-clone#readme) | Borrow requirement versions, visible status history, and small tasks with acceptance criteria and dependencies. Use recognizable portal tabs where they map to user jobs. | Case and delivery tasks point to stable IDs. Each history row resolves to actor, time and action. |
| [Supplied web design playbook](WEB-DESIGN-PLAYBOOK.md) | Give every page one primary job, start with a static composition, compare hero families, and verify actual routes and screenshots. | Design review compares the same fixture at phone and desktop and prioritizes three concrete issues before visual freeze. |

Inferred preferences from the references include a deliberate product showcase, one consistent case across several operational views, realistic fixtures, an actionable queue, an original visual hook, and meaningful route depth. For this portal, use the strength of a lender's review file as the central visual and interaction idea.

## Product concepts explored

| Concept | Why it is useful | Cost or risk | Decision |
| --- | --- | --- | --- |
| Lending review and decision trace | One case can demonstrate intake, evidence, maker-checker, exceptions and audit | Real deployments depend on credit policy, privacy, jurisdiction and regulated systems | Proposed first demo, with people making simulated decisions |
| Insurance claim intake | Similar evidence and review shape with a strong customer story | Needs policy, loss event and payout vocabulary. Shared names would become ambiguous | Revisit if the intended audience is insurance operations |
| Cross-BFSI executive dashboard | Easy to present, supports several audiences | Without underlying commands or reliable measures it becomes an ornamental dashboard | Keep overview and presentation as views of the case workflow |

Use a small-business working-capital scenario because a missing or superseded document is a visible exception that changes who owns the work. Reject a first release that spans onboarding, lending, collections and claims. It would be hard to tell which feature was intended to be actionable.

### Lending workflow references

| Source | Pattern observed | Application to the demo |
| --- | --- | --- |
| [nCino Commercial Lending](https://www.ncino.com/solutions/commercial-lending) | Commercial origination ties a document repository and audit trail to the broader lending workflow | Put evidence, review and audit on one record. Preserve the evidence set each reviewer used. Defer portfolio servicing and policy automation to later discovery |
| [Salesforce Digital Origination](https://trailhead.salesforce.com/content/learn/modules/digital-origination-with-financial-services-cloud/collect-and-process-loan-applications) | Application details determine a document checklist, and the submission experience clarifies what is required | Use two explicit checklist items for the single demo product. Give each item a status, owner, version history and next action. A future multi-product deployment can define a policy-versioned checklist |

These sources describe commercial products. The demo shows an internally consistent human review flow using its own wording, visuals, sample documents and action rules.

For an eventual India lending pilot, have the regulated entity and legal owner determine scope before committing to external disclosures, creditworthiness checks, communications, redress, data handling or live fulfilment. The official directions motivate these discovery questions. They supply no compliance claim for this demo. [RBI Digital Lending Directions](https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12848) · [RBI Key Facts Statement circular](https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12663)

## Stack and quality decisions

| Choice | Decision and trade-off |
| --- | --- |
| Single Next.js app vs Vite plus an API | Use App Router to share UI primitives, server rendering and same-origin session handling. Separate route groups and domain modules prevent the public site and queue from becoming coupled. Reconsider a separate API when external clients or deployment ownership require it. [Next.js App Router](https://nextjs.org/docs/app) · [Next.js authentication](https://nextjs.org/docs/app/guides/authentication) |
| Supabase vs standalone PostgreSQL and multiple providers | Supabase is specified in the brief. Use its PostgreSQL, Auth and private Storage. Use SQL migrations and grants plus RLS. Authorization lives at command and row boundaries so moving UI routes has no effect on data access. [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Storage access](https://supabase.com/docs/guides/storage/security/access-control) |
| Server writes vs general client table writes | Use explicit domain commands with idempotency, transitions and audit in one Postgres transaction. The UI receives typed results. This costs more upfront and keeps concurrent decisions consistent. |
| Styling | Use semantic custom properties and CSS modules. Use Radix for selected accessible interaction patterns and Lucide icons. This preserves distinct visuals with a small component set, at the cost of owning token and styling discipline. |
| Media and performance | Default to an HTML workflow graphic and lightweight original assets. The large-screen mode uses a different data projection and hierarchy. Check CSS reflow through 320 CSS px and report lab measurements separately from field data. [W3C reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) · [Web Vitals](https://web.dev/articles/vitals) |
