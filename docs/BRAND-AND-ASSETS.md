# Brand and asset direction

## Identity

**Working wordmark:** Casefile. Set in Inter semibold with normal letter spacing. The proposed symbol is an open file outline with one offset index tab and a short vertical registration line inside. Begin from a 24-unit grid, 2-unit stroke, rounded joins and a one-colour outline. At 16 px use the outline and tab only. Avoid generic shields, bank-column clip art and a check mark that implies every case was approved. Test legibility as monochrome, dark on cream, and cream on pine. Keep clear space equal to half the mark height. Use a text wordmark until the concept has approved original artwork. Naming and rights review belong to external release.

Visual voice is precise and calm. Use sentences such as `Review the November inventory statement` and `Decision saved`. Put illustrative material under `Sample data`. Do not use seals, fake badges, invented client logos, sales statistics, or a ticker that implies live traffic. Treat document revisions and timelines as the visual evidence.

## Gradients and graphics

| Asset or choice | Specification | Fallback and acceptance |
| --- | --- | --- |
| Home field | Optional `radial-gradient(ellipse at 72% 28%, #DFE9DC 0%, transparent 60%)` over `#F6F4ED`, used behind the case stack. Text is ink on verified light surface | Flat cream under forced colors, print or decorative asset failure. Verify contrast at the strongest tint |
| Presentation field | `linear-gradient(140deg, #172C24 0%, #244233 100%)`, with cream type and underlined links/actions. The artifact sits on an opaque cream panel | Flat `#172C24` if gradient harms readability. Use solid black text on white for print |
| Case exhibit | Render an original file index in HTML/CSS. Route a thin rule from case reference to current stage and place one second document edge behind the active version. Small tabs label evidence, assessment and decision | No image required. All names, figures and status are live text and meaningful without the line or backing paper |
| Evidence comparison | Two tailored crops of synthetic October and November documents. Show visible dates and file version with a reversible before/after control | Stacked labelled crops on phones. Caption summarizes the exact difference. Offer a text view for screen readers |
| Trust exhibit | Original decision timeline with author role, step, version and time. Use leader lines drawn in CSS rather than a wall of logos | Timeline is a semantic ordered list. It works without animation or color |
| Editorial photography | Optional original or properly licensed supporting photo showing a plain desk and neutral document workflow, used low on the site if it adds context | One photo maximum per illustrated section. Keep critical information in DOM. Use a text-first block if the photo adds no detail |

## Icon mapping

Use one consistent Lucide set at `1rem` in metadata, `1.25rem` for navigation and `1.5rem` on feature statements. Pair all navigation and workflow icons with labels. Work queue `Inbox`, new case `FilePlus2`, case `FolderOpen`, evidence `Paperclip`, version history `History`, assessment `ClipboardList`, decision `Gavel`, audit `ListChecks`, reports `ChartNoAxesColumn`, settings `Settings2`, presentation `Presentation`, approval `CircleCheck`, returned `CornerUpLeft`, pending `Clock3`, restricted `LockKeyhole`. Validate imports against the version pinned during scaffolding. Provide `aria-hidden` for decorative glyphs and a visible name or accessible label for buttons.

## Asset handoff

| Proposed asset | Deliverable and size target |
| --- | --- |
| Wordmark and symbol | Vector masters for mono/dark/light variants, small favicon and app icon. Make a static text fallback. Store SVG only for owned symbol geometry. |
| Case artwork and browser captures | DOM-built scene with desktop and mobile compositions. Capture sanitized 1440 and 390 CSS px versions after the build. Export AVIF/WebP where a raster capture is needed. Keep default desktop hero capture under 200 KiB when quality permits |
| Social image | 1200 × 630 with case file, short heading and clear brand ownership. Inspect 2:1 and square crops |
| Demo evidence | Two synthetic inventory statement versions and one business registration document. All show `SAMPLE` throughout. Use original generated documents with invented names, no real identifiers or provider marks |
| Optional motion | One 10–14 second explicit-play walkthrough after the static scene is usable. Supply poster, reduced-motion still and captions if narrated. Keep files local or use approved hosting |

Save output under `public/assets/brand`, `public/assets/showcase`, or the private seed path as appropriate. Maintain an asset manifest in the build with path, creator, license, permission, crop/focal point, alt text decision and synthetic-data status. Inspect all screenshots for real names, emails, handles, or tokens. Keep workspaces and files out of public `assets`; publish sanitized crops independently. Perform legibility and contrast checks at phone, desktop, projector and TV sizes.
