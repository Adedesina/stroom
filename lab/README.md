# Stroom Design Lab

A separate place to try the next interface. It uses the editor's engine and changes none of its files. It is in the main line since 21 Dec 2026, but is not in the built site. The Floating Studio has since become the planner itself (`src/studio/`); the lab keeps the earlier versions.

    python3 tools/serve.py 8797

Then open http://localhost:8797/lab/index.html

| Page | What it is for |
|---|---|
| **Floating Studio** (`#studio`) | The chosen interface, complete. `?drawing=rec` opens the second drawing, `?dark=1` dark mode |
| **Glass Lab** (`#glass`) | The glass with every number live, on seven backgrounds or a picture of your own, still or moving, beside the two it replaces |
| The first three, kept: Floating Studio A, Control Centre, Canvas First | Three complete interfaces over the same floor and façade |
| Materials | The three glasses and every setting, on eight backgrounds |
| Typography, Iconography, Motion, Components, Furniture | The parts by themselves |
| Architectural tools | Openings and rows on the street arcade |
| Interaction experiments | Row, column or ring, with a timed trial for you |
| Performance | Measures the glass on your own computer |
| Approved components | The owner's decisions |

Findings: `docs/design-lab/`. Checks: `tests/lab/run.py`, `perf.py`, `cover.py`, `shots.py`.

The chosen interface: `docs/design-lab/studio/FINDINGS.md`. Checks: `tests/lab/studio.py`, `studio_perf.py`, `studio_shots.py`, each with the port as its argument.

Ink on the glass is black in light mode and white in dark mode; what is chosen is the reverse. The glass has no tint.

## Ideas to try (21 Dec 2026)

`lab/ideas/index.html`: five ideas over the Studio, each with a switch: the pointer, the lens, placed room names, distances, stepping into a room. Now part of the Studio (approved by the owner on 21 Dec 2026). Checked by `tests/lab/ideas.py`.

## Trays and knobs (in the Studio since 21 Dec 2026)
The Studio page (`#studio`) opens `lab/tactile/tactile.js`; the Studio as it was is `#studio-before`. `lab/tactile/index.html` is the same with a panel that brings about the two failures. Every tool opens a tray over the bar: choices on the left, a knob in the middle, what it does to the building on the right.
- `cap.js` draws the knob (one small shader), `knob.js` is how it behaves (drag, wheel, arrows, double-click to type, Command-click to put back). Red on its ring is where a value will not work, measured on this drawing.
- `fit.js` measures how deep a thing is in a wall, a door's way or another piece, and the shortest move that clears it (up to 2 ft). The engine's 6 in grid both flags pieces that are clear and misses some that are not.
- `light.js`: sun, daylight and routes. The sun follows true heights: `src/analyze.js` lets a 42 in railing stop the sun like a full wall and takes floor-to-ceiling glass for a 30 to 84 in window. Shade from the floor above is not counted.
- `tests/lab/tactile.py` checks it in light and dark. Not tried by people yet, nor in Safari or Firefox.

## Rule maker (24 Dec 2026, first version, for testing with architects)
`lab/rules/index.html`: one page that needs nothing else. One architect draws a bathroom, picks what matters, finishes the sentence and judges test rooms; another opens those rules, judges first, checks their own bathroom, and sends their reasons back. Rules travel as pasted text, so nobody needs an account. It covers one bathroom, how many people share it and how many use it at the same time (two numbers, never one; the clock's sums connect them and name the piece that runs out first), and does not use the planner's engine. Checked by `node tests/lab/rules.cjs`.
