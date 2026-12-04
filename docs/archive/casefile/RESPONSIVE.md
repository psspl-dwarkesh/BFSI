# Responsive UI, TV and presentation

Layout adapts to CSS viewport and content. A physical 4K panel may have a substantially smaller CSS viewport because of browser zoom or OS scaling. A large viewport never selects the presentation surface automatically. Open `/present` explicitly. It uses a separate public sample projection and remains usable on a phone.

## Breakpoints and behavior

| CSS width at 16 px browser default | Public pages | Portal | Presentation |
| --- | --- | --- | --- |
| Base, 320–767 px | One column, short hero wraps, full-width actions if useful | Drawer nav, case lists, one-column forms, safe-area controls | One scene with stacked content and visible next/previous |
| `48rem` / 768 px | Multi-column when a section has room, story sequence can stay vertical | Roomier forms and field groups, table through local overflow only when meaningful | Content stack or two-up if height permits |
| `64rem` / 1024 px | Split hero, site navigation visible | Persistent full sidebar, table, optional detail panel only if its container fits | Two-up stage with readable line lengths |
| `80rem` / 1280 px | Full editorial grid, document scene at final crop | Comfortable desktop, centre content and reveal evidence pane via container query | Balanced exhibit with proof and text both visible |
| `100rem` / 1600 px | Add outer spacing. Keep approved body measure | Use extra width for evidence and work context. Limit line length and table stretch | More safe padding. Larger type and preserved exhibit ratio |
| `120rem` / 1920 px | Same readable measure and larger art only when useful | Wider central grid with a cap. Let queue use room for meaningful columns | TV/projector sizing with max text/figure widths, no viewport-edge controls |
| 2560 and 3840 CSS px | Bounded showcase content | Work grid capped at `112rem`, sidebar remains usable | Bounded grid with large headings. 4K check with real distance and scaling |

Use `rem` for spacing, text and min sizes; `ch` for reading measure; `%`, `fr`, `minmax(0,1fr)` and constrained `clamp()` for fluid layout; `px` for fine rules only; and `aspect-ratio` for media. Body uses `font-size: 100%` at root. Use logical properties and `min-inline-size: 0` to permit content shrink. Reserve `min-block-size` for the presentation and avoid fixed heights on the portal. Long unbroken reference strings and filenames can wrap. Room for a second pane depends on its container width, independent of screen model.

## CSS starter contract

```css
:root {
  --gutter: clamp(1rem, 0.55rem + 2vw, 3rem);
  --site-max: 90rem;
  --workspace-max: 100rem;
  --action-min: 2.75rem;
}

.site-frame, .workspace-main {
  box-sizing: border-box;
  inline-size: 100%;
  margin-inline: auto;
  padding-inline: var(--gutter);
}
.site-frame { max-inline-size: var(--site-max); }
.workspace-main { max-inline-size: var(--workspace-max); }
.hero, .workspace, .case-columns, .presentation-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: clamp(1rem, 0.7rem + 1.5vw, 2.5rem);
}
.case-frame { container: casefile / inline-size; }
.case-primary, .case-evidence, .workspace-main { min-inline-size: 0; }
.case-reference, .filename { overflow-wrap: anywhere; }
.action { min-block-size: var(--action-min); }
.case-actions { padding-block-end: max(0.75rem, env(safe-area-inset-bottom)); }
.presentation {
  box-sizing: border-box;
  min-block-size: 100vh;
  min-block-size: 100svh;
  padding: clamp(1rem, 4vw, 7rem);
  font-size: clamp(1.125rem, 0.95rem + 0.85vw, 2rem);
}
.presentation-grid { max-inline-size: 105rem; margin-inline: auto; }
.presentation h1 { font-size: clamp(2.125rem, 1.45rem + 2.4vw, 6rem); }
.presentation p { max-inline-size: 42ch; }

@media (min-width: 48rem) {
  .intake-amount-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
}
@media (min-width: 64rem) {
  .hero { grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); align-items: center; }
  .workspace { grid-template-columns: 14rem minmax(0, 1fr); gap: 0; }
}
@media (min-width: 80rem) and (min-height: 42rem) {
  .presentation-grid { grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); align-items: center; }
}
@media (min-width: 100rem) {
  :root { --workspace-max: 112rem; }
}
@media (min-width: 120rem) and (min-height: 50rem) {
  .presentation { padding-inline: clamp(4rem, 5vw, 8rem); }
}
@container casefile (min-width: 60rem) {
  .case-columns { grid-template-columns: minmax(0, 3fr) minmax(17rem, 2fr); }
}
@media (pointer: coarse) {
  :root { --action-min: 3rem; }
}
@media (prefers-reduced-motion: reduce) {
  .case-scene, .presentation-scene { animation: none; transition: none; }
}
@media print {
  .site-nav, .workspace-nav, .presentation-controls, .case-actions { display: none; }
  .presentation { min-block-size: auto; background: white; color: black; padding: 0; }
  .presentation-grid { display: block; }
  .print-exhibit, .print-caption { break-inside: avoid; }
}
```

`@container` only enhances the base single-column layout. Use grid wrapping such as `auto-fit` for peer elements. Scope wide tables to their own horizontal region only when a semantic table genuinely requires it. Primary case tasks remain operable in the compact list. Check print contrast and deny automatic authenticated data printing as an application feature. Printing any public sample scene includes clear sample labels. [MDN media queries](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Media_queries/Using) · [MDN container queries](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Containment/Container_queries) · [W3C reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html)

## Presentation behavior

Open `?step=intake|evidence|review|decision` using normal URLs. Header shows only Casefile, Sample data, current chapter and Exit. Bottom control bar has Previous, Next, `1 of 4`, and an optional Full screen button when supported. The cover and chapter shows one main point and one readable proof artifact. Allow arrow keys and Page Up/Down when focus is outside inputs and interactive controls. Use available browser Escape behavior to leave full screen, return focus to the trigger, and preserve the step. A visible Exit link returns to `/demo` without needing hardware key mapping. Avoid overflow caused by fixed slide height. For a small or short viewport allow scrolling and keep the controls in natural document order.

## Viewport and hardware matrix

Test `320×720`, `390×844`, `768×1024`, `1024×768`, `1280×720`, `1440×900`, `1920×1080`, `2560×1440`, `3840×2160` CSS viewports, and a short `1280×540` split-screen. Include phone landscape, 200% text/zoom and 400% browser reflow at an effective 320 CSS px, touch and keyboard, reduced motion and forced colors. Test projector or TV at actual setup and viewing distance with clicker/D-pad and laptop keyboard. On 1080p and 4K, observe margins, effective CSS size, contrast, legibility, controls, and whether one scene fits at normal zoom. Record the measured CSS viewport and any simulated-only checks.
