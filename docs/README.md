# Insurance Claims & Renewal Digitization Portal — Requirements Pack

Everything needed to design, demo and build the portal: the full requirements (as one file, one PDF, and 24 section files), a developer build guide, design tokens, an AI-assistant project file, and the research notes behind it.

## What's in this folder

| File / folder | What it is | Use it for |
| --- | --- | --- |
| [`Insurance-Portal-Requirements.pdf`](Insurance-Portal-Requirements.pdf) | The complete document as a PDF | Sharing with the client, management, reviewers |
| [`Insurance-Portal-Requirements-FULL.md`](Insurance-Portal-Requirements-FULL.md) | The complete document in one Markdown file | Search, diff, feeding to an AI tool in one go |
| [`requirements/`](requirements/) | The same document split into 24 section files | Day-to-day reference by the team; linking from tickets |
| [`BUILD_GUIDE.md`](BUILD_GUIDE.md) | Architecture, repo layout, data model, state machines, APIs, events, sprint plan, PR rules, testing | Developers and tech lead — start here to build |
| [`design/design-tokens.css`](design/design-tokens.css) · [`.json`](design/design-tokens.json) | Colours, type, spacing, motion for all four portals (light + dark) | Designers (Figma variables) and frontend (drop-in CSS) |
| [`CLAUDE.md.template`](CLAUDE.md.template) | Project instructions for AI coding assistants | Copy to the code repo root as `CLAUDE.md` |
| [`research-notes/`](research-notes/) | Raw research: comparable portals, platforms and case studies, pain points, Indian regulation, security and AI governance | Background and source links behind every claim in the document |

## Requirement sections

| # | Section | # | Section |
| --- | --- | --- | --- |
| 1 | [Executive summary](requirements/01-executive-summary.md) | 13 | [Non-functional requirements](requirements/13-non-functional-requirements.md) |
| 2 | [Source requirement coverage and gap analysis](requirements/02-source-requirement-coverage-and.md) | 14 | [Differentiators: how this portal is unique](requirements/14-differentiators-how-this-portal.md) |
| 3 | [Market research: what exists today](requirements/03-market-research-what-exists.md) | 15 | [Case study: one customer, both journeys](requirements/15-case-study-one-customer.md) |
| 4 | [The problems this portal solves](requirements/04-the-problems-this-portal.md) | 16 | [Roadmap, MVP and success metrics](requirements/16-roadmap-mvp-and-success.md) |
| 5 | [Users, roles and portals](requirements/05-users-roles-and-portals.md) | 17 | [Assumptions and open questions](requirements/17-assumptions-and-open-questions.md) |
| 6 | [Claims module (CLM-01 – CLM-12)](requirements/06-claims-module.md) | 18 | [Page-by-page portal blueprint](requirements/18-page-by-page-portal.md) |
| 7 | [Renewal module (REN-01 – REN-12)](requirements/07-renewal-module.md) | 19 | [Cross-portal journeys](requirements/19-cross-portal-journeys-who.md) |
| 8 | [Claims-to-Renewal intelligence (C2R-01)](requirements/08-claims-to-renewal-intelligence.md) | 20 | [Role-specific task views](requirements/20-role-specific-task-views.md) |
| 9 | [Core records, CRUD and status models](requirements/09-core-records-and-how.md) | 21 | [Design system, brand and the feel of security](requirements/21-design-system-brand-and.md) |
| 10 | [AI, rules and decisioning governance](requirements/10-ai-rules-and-decisioning.md) | 22 | [Admin user and control console](requirements/22-the-admin-user-and.md) |
| 11 | [Integrations](requirements/11-integrations.md) | 23 | [Technology stack, libraries and concepts](requirements/23-technology-stack-libraries-and.md) |
| 12 | [Security, payments and regulatory compliance](requirements/12-security-payment-controls-and.md) | 24 | [Sources and method](requirements/24-sources-and-method.md) |

## Suggested reading paths

- **Client / management (30 min):** 1 → 14 → 15 → 16 → 17
- **Designers:** 5 → 18 → 19 → 20 → 21 → 22, plus `design/`
- **Developers:** `BUILD_GUIDE.md` → 9 → 5 → 6 → 7 → 8 → 12 → 23
- **QA:** 9 (state machines) → 12.1 (regulatory clocks) → 19 (journeys = end-to-end tests)

## Starting the build

1. Create the code repository and copy this folder into it as `docs/`.
2. Copy `CLAUDE.md.template` to the repo root as `CLAUDE.md`.
3. Follow `BUILD_GUIDE.md` §8, Sprint 0.
4. In parallel, send the client the ten open questions in section 17.

## Caveats

- Authority limits, STP caps, offer budgets and SLA targets are placeholders for the client's own figures.
- Regulatory deadlines (IRDAI, RBI, DPDP) come from secondary summaries because the primary circulars could not be opened during research. Re-verify every one against the primary text before coding it.
- The colour palette is a starting point to confirm against the client's brand book.

The live, editable version of this document: https://claude.ai/artifact/MbbQ8VVFYnqhvirBDDoKme
