# Proposal: bringing it into the editor

**Nothing here starts before the owner chooses.** Each step can be taken back by itself, sits behind a setting that is off, and ends with the editor's own tests.
`tools/build_site.py` does not copy `lab/`, so the lab itself never reaches the site.

| Step | What | Editor files it touches | Risk |
|---|---|---|---|
| 1 | One material: CSS glass and one set of numbers in place of `.float`, `.frost` and the opacities by class; no white controls on it | `styles.css`, `src/glass.js` | Low. Looks only |
| 2 | Ink that adapts, with the legibility guard | `src/glass.js`, a call after each redraw in `src/app.js` | Low |
| 3 | Icons | `index.html`, `src/app.js` | Low |
| 4 | Tool families with last used, pin, letters | `index.html`, `src/app.js` | Medium. Keys must not collide with the present ones |
| 5 | Furniture library on glass | `src/catalogui.js` | Medium. Other work is under way there |
| 6 | Properties beside the selection | `src/app.js` | High. The inspector carries much more than the lab's does: rules, history, fixes |
| 7 | Opening handles and the row tray | after `feat/opening-editor` is merged | High. Depends on that branch |
| 8 | Shader glass | a new file; `src/render.js` and `src/view3d.js` as its source | Medium. **The 3D view was not tried.** It has to be read in the same frame it is drawn |

## What the editor's data cannot hold yet
- **Furniture at any angle.** The engine stores quarter turns. In the lab a piece turns freely and the engine is told the nearest quarter, so clearances would be wrong for the rest.
- **Circle and custom outlines.** `feat/opening-editor` has rectangle and arch. The lab adds the two in `lab/elevation/model.js`; its 3D and IFC output do not know them.
- **Fourteen furniture pieces** were drawn for the lab and have no clearance rules.

## Before step 1
Merge `feat/opening-editor` first, or agree which branch goes first: both change the opening panel.
