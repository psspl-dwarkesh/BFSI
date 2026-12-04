# Web Design and Development Playbook

Use this guide with Claude Code or another coding agent when planning, building, or reviewing a website, landing page, or app. Project requirements and established design tokens take precedence. For the Asset Performance demo, start with the repository instructions and its [build plan](BUILD.md), [portal design system](DESIGN.md), and [release runbook](RELEASE.md).

## Start a task in Claude Code

From the repository root, paste this prompt and fill in the brackets.

```text
Read docs/WEB-DESIGN-PLAYBOOK.md and the project instructions. Work on
[page, route, or component] for [audience] so they can [task or outcome].
The primary action is [action]. Success means [observable result].

Inspect the current route, components, tokens, and data flow. Use [references
and approved assets]. For each reference, name the specific idea to adapt.
If the direction is open, compare three static options with the same copy
and assets on phone and desktop. Explain the main trade-off and choose the
direction that best serves the brief.

Build the requested flow with the existing design system. Verify the real
entry point, important states, keyboard and touch use, and narrow layout.
Report the checks you ran and any material assumptions.
```

## Positioning and page structure

Write the brief before choosing the look. Identify the audience, what brought them here, the task they need to complete, the alternative they use today, the specific reason to choose this product, and the proof available. Name one primary action per landing page or task screen and define what a successful completion looks like.

**Positioning template** · For [specific audience], [product] helps [complete a job] through [concrete differentiator]. Show [credible evidence] and invite them to [next action].

**Example** · For fleet operations teams, “See which assets need attention and trace each alert to the underlying readings.” A labelled sample dashboard demonstrates the workflow. The action is “Open sample dashboard.”

| Surface | What the user needs | Opening content |
| --- | --- | --- |
| Campaign landing page | Decide on one offer | Outcome, short explanation, one action, and proof close to the claim |
| Homepage | Pick the right path | A clear product explanation and navigation to the main use cases |
| Portfolio or agency site | Judge the work and fit | A positioning line, selected projects, the role and results, and a contact path |
| Portal or dashboard | Resume work and know what needs attention | Current account or site, status, outstanding actions, and recent changes |
| Help center | Solve an issue | Search, common problems, article categories, and a support path |

For a landing page, start with the promise and action, show evidence and one product workflow, then address objections such as setup, pricing, or support where relevant. Repeat the main action when the reader has enough information to take it. Use specific labels such as “View pricing” or “Download report.” Use real samples, attributable outcomes, or approved customer proof for claims.

## Turn references into a design direction

1. **Inspect the existing project.** Open the real route. Identify the user journey, reusable UI, brand assets, data constraints, and screen states. Capture a baseline for a redesign.
2. **Annotate a few relevant references.** Use screenshots, an owned design file, or a quick reference board. Record the page or viewport, what works there, and the one idea to apply. For example, “Use the centered headline and edge-mounted project photos. Apply our type scale and case-study images.” Use live products for behaviour and screenshots or recordings for composition and motion. Use an existing brand’s assets or distinctive interface only with permission.
3. **Compare static directions.** When the visual direction is undecided, explore one section or screen at a time. Give each option a distinct composition and keep the content and assets consistent. Review them side by side at phone and desktop widths. Choose using clarity, brand fit, accessibility, and how well each supports the next action.
4. **Specify the target.** Capture the chosen layout, finished or representative copy, assets, responsive behaviour, and interaction states. Name the criteria a reviewer can observe. Replace placeholders with approved imagery and meaningful sample content before judging the result.
5. **Review what rendered.** Capture comparable screenshots using the same viewport and data. Ask a person or a fresh review context to judge both by the same brief. Rank the three highest-impact issues and give each a location, a user impact, and a concrete fix. Set the number of review passes or a time budget to fit the change.

Use targeted feedback. “At 390 px the headline wraps to four lines and pushes the action below the product preview. Move the preview after the action in the narrow layout” gives the agent a change it can test. A numeric design score can help prioritize review when each score comes with visible evidence.

## Choose layouts that fit the content

| Hero layout | When it helps | What to check |
| --- | --- | --- |
| Two columns | Copy explains the product and a screenshot, diagram, or photo proves it | Keep the headline, explanation, and action together. Put the visual first when it communicates the offer on its own. |
| Centered copy and media below | A short promise and a wide product scene need space | Keep the action close to the message. Let a preview of the media suggest what follows. |
| Headline and action side by side, media below | Editorial or product pages need more room for a strong headline and wide art | Read headline, explanation, action, then media in a sensible order on mobile. |
| Media first or full-bleed | A portfolio, editorial story, or product photograph is the main hook | Use a stable crop and verify text and action contrast across image areas and breakpoints. |
| Flanking images or small images in the headline | A visual brand benefits from an expressive composition | Keep the full heading legible as text. Move or hide purely decorative images when space is tight. |

For everyday layout, choose a content width and gutters, align headings and controls to common grid lines, and use size and spacing to set the reading order. Use Grid for two-dimensional layouts and Flexbox for one-dimensional groups. Use absolute positioning for decoration that can overlap safely. Let content determine breakpoints and height. Verify that the DOM order, keyboard order, and visual order tell the same story.

- **Proof.** Use a simple row of approved logos, a specific testimonial, a case result, or a product screenshot. Choose the type of proof that supports the claim.
- **Feature tabs.** Use them for parallel workflows in one section. Finish every panel, give the tab list an accessible name, and check selection, focus, and arrow-key navigation. Consider stacked sections where the reader should see all the content. [WAI tabs pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/)
- **Modular grids.** Use equal cells for peer items and a larger Bento cell for a genuinely more important item. Shared borders can clarify a grid with related content. Define mobile order explicitly.
- **Navigation previews.** Add a small visual when it explains a destination. Keep the link label useful on its own and provide a reachable touch and keyboard menu.

## Build a brand system

- Reuse the project’s type scale, semantic colour tokens, spacing, grid, radii, and shared components. For a new brand, record the palette by role, readable type styles, logo and image rules, component density, and voice. Keep those decisions in one source of truth.
- Establish a focal point for each section and a consistent rhythm for headings, body copy, and controls. Give every label a job such as orientation, status, or action. Group related content with alignment and spacing. Use borders or cards where a boundary helps the reader.
- Give the most prominent visual a purpose. Use actual product views, original diagrams, or imagery that belongs to the brand. A screenshot should communicate a workflow at the size where it appears. Use smaller crops or simplified scenes when the full UI is hard to read.
- Diagnose generic results by their effect. If every card, badge, button, glow, and heading competes for attention, pare back the treatment and strengthen the product evidence. If the design feels interchangeable, use more specific copy, more relevant imagery, or a composition drawn from the product’s own workflow.

| Visual approach | Where to try it | What makes it work |
| --- | --- | --- |
| Minimal type and generous space | Product marketing, documentation, focused interfaces | Clear hierarchy, enough contrast, comfortable reading widths |
| Oversized type, strong borders, grounded primary colours or a retro detail | Editorial, creative portfolios, expressive consumer brands | One expressive focal point and familiar navigation |
| Hand-drawn marks, original illustration, or natural photography | Brands where craft or a personal voice matters | Use a few recognisable details consistently |
| Technical line grid, diagrams, and monospace labels | Technical or industrial products | Label real features, measurements, or relationships |
| Gradients, 3D, playful interaction, or variable-type effects | Storytelling that gains something from depth or movement | One clear reason for the effect, a lightweight fallback, and an ordinary path to the content |

## Motion and product demos

Set the static hierarchy and verify the flow first. Add motion to confirm an action, show a change of state, or explain a sequence. Specify the trigger, affected element, duration, easing, end state, and reduced-motion behaviour. For example, a new tab panel can fade in over 160 ms while the layout stays stable, with an instant change when reduced motion is enabled.

For a marketing demo, adapt the Stage Show workflow.

1. Pick one believable workflow with a clear result, such as “Open an alert → inspect the signal → see the cause.” A 3–5 beat story in roughly 10–16 seconds is a useful starting point for a short loop.
2. Recreate the relevant slice with your own product tokens, components, and labelled sample data. Keep the meaningful labels and remove unrelated UI detail. Compose the phone view separately so the action and outcome remain readable.
3. Make each movement show cause and effect. Use a still or explicit play control when appropriate. For a looping demo, check the transition from the end to the start and give users a way to pause it. Keep optional sound off until the user chooses it. Provide a readable still or text explanation with reduced motion. [WCAG guidance on moving content](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html)
4. Record the result at intended screen sizes. Review beginning, transitions, end, and loop frames side by side for clipping, flashes, shifting geometry, and mistimed responses. Watch the full recording to check whether the story reads clearly.

## Plan a client portal around the recurring task

Start with what a returning customer needs to do. Useful home-screen items include pending approvals, recent files, an upcoming milestone, an unpaid invoice, or an open support conversation. Choose only the items the actual workflow uses. Put the status, owner, timeframe, and next action near the relevant record. For a data-heavy dashboard, label units and data freshness, distinguish missing readings, and preserve useful filters when users return from a detail page.

| Primary job | Portal model and transcript example | What to validate in a pilot |
| --- | --- | --- |
| Shared projects, files, and approvals | Custom records with a client workspace (Softr) | One project lifecycle, file access, feedback, and handoff |
| Self-service and support tickets | Searchable help center and ticket portal (Zendesk) | Article discovery, a new ticket, and the client’s ticket history |
| Orders, metrics, and operational reports | Data-centric dashboard (Zoho Creator) | Data freshness, filter behaviour, exports, and large lists |
| Early concept or custom design prototype | Generated app or lightweight coded preview (Hostinger Horizons) | Ability to edit, export, version, and move the code and data |
| Courses, communities, or memberships | Membership portal (GoHighLevel) | Enrollment, access tiers, progress, and renewal |

Evaluate build versus buy using a complete flow with sample data. Compare setup and ongoing cost, data ownership and portability, integration effort, customization, accessibility, and support. For real customer data, define who can read, change, or download each type of record. Enforce those permissions on the server for every protected operation, including files and exports. Verify access with representative roles and two separate client accounts. [OWASP authorization guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)

## Pick Claude Code skills by task

Start with the project’s own brand rules and choose a skill for the step that needs support. The names below come from the supplied walkthroughs. Read a third-party skill’s instructions and any scripts before enabling it, and use the project scope when it serves only this repository.

| Job | Examples from the reference material | Output to ask for |
| --- | --- | --- |
| Preserve or develop a brand | Brand Guidelines, Brand Identity, Brand Kit | Reusable tokens, type, logo use, imagery, voice, and examples. For a new identity, compare options at small sizes and in real applications. |
| Explore or build a landing page | Front-End Design, Garden’s Web Design Engineer, Eliia Design’s landing-page skill | A clear page goal, reference notes, static directions, and an implementation that fits the project |
| Run a design and critique cycle | Taste workflow with `cook`, Tastemaker | An agreed visual target, comparable screenshots, and concrete changes within a stated time or usage budget |
| Refine UI or motion | Emil Design Engineering, Animate, Animation Vocabulary, Awwwards Quality Sites | A component or sequence with clear interaction states, timing, and review evidence |
| Build a product demo | Stage Show | One short, product-specific scene with mobile and reduced-motion versions |
| Review existing screens | Review, Better Layout, Screen Critique, Perception Laws | Prioritized findings backed by screenshots, before-and-after comparisons, or interaction checks |
| Produce adjacent marketing assets | Canvas Design, Theme Factory | A brand-aligned graphic or presentation theme |

Ask Claude to read this file directly for one-off work. For frequent use, a project can expose `/web-design` through a short `.claude/skills/web-design/SKILL.md` that points to this playbook. Keep always-relevant project requirements in `CLAUDE.md`. [Claude Code skills](https://code.claude.com/docs/en/skills) · [Claude Code project instructions](https://code.claude.com/docs/en/memory)

```markdown
---
name: web-design
description: Plan, implement, or review a website section or app screen using the project playbook.
---

Read docs/WEB-DESIGN-PLAYBOOK.md and the project's design instructions.
Apply the relevant workflow and acceptance checks to $ARGUMENTS.
```

## Build and verify

- **Build one working path through the real route.** Reuse the existing framework, components, forms, and data layer. Confirm links, submit actions, navigation, and back behaviour. For UI backed by data, cover the relevant loading, empty, populated, error, retry, and restricted states. Keep existing routes and data compatible unless the task calls for a change.
- **Make writes reliable.** Validate at the server boundary. Show success after confirmation, retain useful input on failure, and handle repeat submissions or partial failures when the flow can encounter them. Make preview and fixture data identifiable.
- **Review the rendered layout.** Use the project’s supported widths. Useful starting checks are a narrow phone around 360–390 px, a tablet around 768 px, and a desktop around 1280–1440 px. Test long labels, realistic records, touch interactions, zoom, and reflow. Check for clipped controls, unintended horizontal scrolling, and overlays that obscure actions.
- **Check accessibility in the browser.** Use semantic HTML, meaningful headings, explicit form labels, and visible focus. Use links for navigation and buttons for actions. Verify keyboard order, dialogs and focus return, useful image alternatives, control names, and status labels that work without colour. For WCAG AA text contrast, check 4.5:1 for regular text and 3:1 for large text. Pair automated checks with a manual keyboard pass. [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
- **Measure performance.** Size images to their display needs, reserve media space, prioritize the likely largest visible image, and defer nonessential offscreen media or scripts. Measure loading, responsiveness, and layout shift. When field data is available, check LCP ≤ 2.5 s, INP ≤ 200 ms, and CLS ≤ 0.1 at the 75th percentile separately for mobile and desktop. Identify whether measurements come from a lab run or real users. [Web Vitals guidance](https://web.dev/articles/vitals)
- **Make public pages findable.** Use a specific page title and description, descriptive links, understandable page headings, and text content users and crawlers can read. Keep real client pages behind authentication and authorization. [Google SEO Starter Guide](https://developers.google.com/search/docs/fundamentals/seo-starter-guide)
- **Verify and document the result.** Run the project’s applicable checks and test the main browser journey with realistic fixtures. For a redesign, compare the starting and final screenshots and check that the original journey still works. Record key decisions, actual verification results, and material limits at handoff. For this repo’s code changes, use the commands and browser checks in the [release runbook](RELEASE.md).

## Source notes

The supplied documents inform the patterns and workflows. Vendor and skill names identify examples discussed in those materials.

| Supplied source | Material used |
| --- | --- |
| Kole Jain, *7 Modern UI Layouts from 50 Top Software Companies* | Proof, tabs, grids, lightweight interactions, and visual navigation |
| Payton Clark Smith, *18 Hero Section Designs You Can Steal* | Hero families, reading order, and placement of the primary action |
| Griffin Wooldridge, *The Best Claude Skills for Brand and Marketing Design* | Reusable brand rules and skill roles |
| Tae Online HD, *Claude Code + /Design Skill = Web Design On STEROIDS* | Annotated references, design options, and specific feedback |
| AI LABS with Leon Lynn, *Creator Of The Best Design Skill Just Unveiled His AI Design Workflow* | Visual targets, static-first implementation, time budgets, and independent critique |
| AI LABS with Benji Taylor, *Head Of Design At X's New Claude Skill Is Insane* | Demo scope, story beats, responsive scenes, and frame review |
| AI LABS, *Insane Claude Design Skills You Need To Actually Build Beautiful Sites* | Skill selection for design, motion, layout, and review |
| Stewart Gauld, *My Top 5 Client Portals in 2026* | Portal models, selection criteria, and permission needs |
| Self-Made Web Designer, *Steal These Web Design Trends 2026* | Visual restraint, human detail, technical diagrams, and expressive effects |
| Codex Community, *Top 2026 Web Design Trends* | Modular layouts, illustrations, variable type, and optional interactive storytelling |
| *Master Guide to 2026 Web Design, Client Portals, and AI Design Workflows* | Cross-check of the portal, design, and AI workflow notes |
