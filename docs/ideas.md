# Ideas for later

Not scheduled. Each line: the idea, why, where it would live.

## Settings page (planned)
- **Glass strength control.** Let the user pick the glass look (frosted / 22 / 34 / 40) and judge it on their own screen.
  Glass is tuned by the `--glass-strength`, `--glass-bezel`, `--glass-blur`, `--glass-sat` and `--glass-light` variables
  (defaults in `src/glass.js` and `site/site.css`; now 34 / 22). A settings page would just set these on `:root` and remember the choice.
  Noted 2026-12-17.

## Real glass bending in Safari and Firefox (agreed: do after the look-alike, 2026-12-17)
- Safari and Firefox cannot bend the backdrop (`backdrop-filter: url(#svg)` is Chromium only), so they get the look-alike in `src/glass.js` (`.glass-fb`).
  Preview it in Chrome with `?glass=fallback` on any page.
- **Plan:** a WebGL lens that samples the planner's two canvases (`#plan` 2D, `#view3d` three.js) as a texture and draws each panel as a refracting
  rounded rect (same convex-lens profile as the SVG map). In the planner nearly everything behind a panel is one of those canvases.
- **Limits:** cannot bend plain page text/DOM (e.g. the front page header over scrolling content); those keep the look-alike.
  Needs a way to test in Safari (the owner uses Safari; the dev browser here is Chromium). Check `docs/reuse.md` first: does a library already do this?

## Render language: "study model" (owner direction 2026-12-17; dot-matrix rejected)
- References the owner sent: pale massing + ONE saturated subject colour, crisp ink outlines, soft cast shadows on paper (cobalt axon, crimson villa),
  blueprint exploded axon, section axon with black poché and a teal-washed interior, warm white + timber process-strip (Lotus), plan with black poché,
  long soft shadows and topographic contour lines, single-colour halftone print.
- Built on branch `look/study-model` (NOT on main): looks (Cobalt, Crimson, Timber, Blueprint, Mono), ink outlines, soft shadows, black section poché on the 4 ft cut,
  base slab, one-click exploded axon (floor / furniture / walls, dashed guides, labels), PNG render export.
- Next: (1) 2D plan in the same language (black poché walls, soft shadows, contour-line paper); (2) process strip from branch history
  ("01 Massing, 02 Dividing …" = Stroom's op steps); (3) section cut line with live section view; (4) contrast / colour controls; (5) entourage (people, trees).
