# Audit: the glass and panels in the editor today

Read from `feat/drawing-room` at 065b39e. Nothing in it was changed.

| What the owner sees | What causes it |
|---|---|
| Glass that differs from panel to panel | Two systems. `.float` in `styles.css:19` is a flat `rgba(246,245,243,.86)` with a 14 px blur. `src/glass.js` adds bending, but with a different opacity for each class (.22 on bars, .62 on the inspector and tray) and another pair as its fallback |
| The milky furniture panel | It uses a third recipe, `.frost`, with its own veil. That was deliberate: the bending filter left hard wall edges behind the text (`docs/reuse.md`, v0.19) |
| The bars look different in other browsers | The bend is an SVG filter inside `backdrop-filter`, which only Chromium draws. Other browsers get the fallback |
| The inspector reads as a white rectangle | Opaque parts on a translucent one: buttons `#fff` (`styles.css:88`), segmented control `#e7e6e2` with a `#fff` selection (`styles.css:114-116`) |
| Panels take over | At 1440 px the inspector is 330 px wide and the furniture library 604 px. Open together they take 65 % of the width |
| Too much to read | The opening editor is made of text buttons and cards, not of the shapes themselves |
| Resizing is heavy | `src/glass.js:71` encodes the displacement map with `toDataURL`, and line 123 rebuilds it on every step of a resize |

`backdrop-filter` is not the fault. The fault is that each panel sets its own material, and that solid controls sit on top of it. The lab has one
material, one set of numbers, and no solid control on glass except the one button that commits a change.

**Reused in the lab, by import or exact copy:** units, the analysis engine, the plan renderer, Stroom's own furniture symbols, and the two
opening modules from `feat/opening-editor` (221ed3f). `tests/lab/run.py` fails if those copies ever differ from their source.
