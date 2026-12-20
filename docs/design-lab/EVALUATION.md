# Evaluation

Measured on 20 December 2026. A Mac with Apple M1 (8-core GPU, 16 GB), macOS 26.6.2, Chrome 159, 1440 × 900 at 2×, WebGL through Metal.
Scene: Level 8 of SEDIMENT, 261 walls and 297 pieces of furniture. Repeat with `tests/lab/run.py`, `perf.py`, `cover.py` and `shots.py`.
Pictures and recordings of all ten states: `shots/`.

## The three glasses

| | A  CSS | B  Displacement | C  Shader |
|---|---|---|---|
| Cost of one full set of panels (load test, two runs) | **1.9 ms** | 4.9 ms | 2.5 to 3.0 ms |
| Within the 3 ms budget | yes | no | yes, narrowly |
| Bends the drawing at its edge | no | yes | yes |
| Blur, thickness and light under our control | partly | partly | fully |
| Where it works | all current browsers | Chromium only | wherever WebGL 2 works |
| Worst text contrast found in Floating Studio (needs 4.5 : 1) | 5.5 : 1 | not measured | 4.8 : 1 |
| The same in Control Centre | not measured | not measured | **2.6 : 1, fails** (gap 9) |

**How the cost was found.** At 60 Hz every material holds 16.7 ms, so the frame rate tells nothing. Each was drawn 40 and then 100 times over and the
difference divided by 60. The browser's own GPU timer gives the shader more, 3.6 to 5.4 ms, probably because the GPU runs slowly when it has little to do.
By that reading it is over the budget. Both are stated here because they disagree.

**Recommendation: C for panels that lie on the drawing, A everywhere else and as the fallback.** C is not chosen for being the most expensive: B is, and
it is the one to drop. C is worth its extra millisecond only for the edge. If the owner does not see enough difference on the Materials page, A alone is the
better choice: cheaper, simpler, and it needs no second canvas.

## How a family comes out

| | Mean distance | Farthest | Fitts index | Drawing covered |
|---|---|---|---|---|
| Row | 87 px | 119 px | 1.66 | 11 700 px² |
| Column | 153 px | 265 px | 2.19 | 11 700 px² |
| Ring | 88 px | 100 px | 1.58 | 8 100 px² |

**Recommendation:** the row for a bar at the edge, where a ring has no room. The ring at the pointer. No person has been timed yet; the Experiments page does that.

## How much of the window is covered

| 1440 × 900 | Nothing selected | Piece selected | Library open | Opening and row |
|---|---|---|---|---|
| A  Floating Studio | 3.9 % | 7.2 % | 20.1 % | 18.2 % |
| B  Control Centre | 4.2 % | 7.9 % | 26.4 % | 24.1 % |
| C  Canvas First | 1.6 % | 2.4 % | 17.0 % | 4.4 % (the row opens on request) |

At 1024 × 680 the library covers 28 to 39 %. No two panels overlap at any of three window sizes.

## Scores

These are my own scores for my own work. Treat them as an argument, not a result. The owner decides.

| | Max | A | B | C | Evidence, and what is weak |
|---|---|---|---|---|---|
| Glass quality | 15 | 12 | 12 | 12 | One material everywhere, real bending at the edge. Over blank paper there is little to bend, and large panels read as frosted rather than clear |
| Architectural quality | 15 | 12 | 11 | 12 | Real floor, real façade, line weights by cut and seen. In B the wall is drawn smaller to leave room for the panel |
| Ease of use | 15 | 11 | 10 | 8 | Tested with a real mouse and keys, **not with a person**. C hides its tools, so a newcomer has to know of the right click or the search |
| Iconography | 10 | 8 | 8 | 8 | 12 families, one rule, six states without colour. Nobody has been asked whether they recognise them |
| Direct manipulation | 10 | 8 | 8 | 8 | Crown, spring line, jambs, sill, curve, turn. Curves come in no finer than the engine's own rules |
| Restraint | 10 | 8 | 6 | 10 | Coverage above |
| Performance | 10 | 7 | 7 | 7 | 60 fps, nothing drawn when idle, 24 ms median response (worst 48). See the two hitches below |
| Precision | 5 | 5 | 5 | 5 | Nine arches, 3.2 m clear, 0.9 m apart to 0.1 mm; undo gives back the same numbers |
| Accessibility | 5 | 4 | 4 | 3 | Contrast from pixels, names on all controls, reduced motion and transparency. No screen reader was tried |
| Extensibility | 5 | 4 | 4 | 4 | Concepts share one shell. See INTEGRATION.md |
| **Total** | **100** | **79** | **75** | **77** | |

**Recommended direction: A, with two parts of C: the tools at the pointer on a right click, and the one search field** (A already has the search). It shows
where things are to someone new, and takes almost nothing from the drawing.

## Weaknesses and gaps

1. **After a wall is changed, the analysis takes about 0.55 s** on this floor and holds up the page. It is the editor's existing engine, not the glass. It runs after the hand lets go.
2. **Drawing the whole plan afresh takes about 44 ms**, so a long fast pan drops two or three frames now and then. A margin around the view makes it rare.
3. **Safari and Firefox were not tested.** Safari's remote automation is off on this computer, and Firefox is not installed. The CSS glass should work in both; that is an expectation.
4. **One computer only.** The 3 ms budget is met narrowly on an M1 and may not be on an older one.
5. **33 of 54 tools only show their icon**, and five of the twelve families have none that work: stairs, floors, documentation, site, door, window and the other tools drawn dashed. They say so when pressed.
6. The "satellite" background is generated, not a real photograph. The Materials page accepts your own image.
7. The custom profile is edited by its points and is symmetrical unless Alt is held. There is no free drawing of a curve.
8. Photographs of people using it, times and recognition of icons: none. They need people.
9. **Contrast fails in Control Centre's furniture panel**: 5 of 96 checks, 2.6 : 1 at worst. The guard leaves out the most extreme 1.5 % of what lies behind a panel, and in a panel that large a whole wall fits in that. `tests/lab/run.py` checks Floating Studio only, so it did not see this.
10. **The ring shows unbuilt families as if they worked**: structure, stairs, floors, documentation, site.
11. Opened from the keyboard, a family's first label covers the tools beside it.
