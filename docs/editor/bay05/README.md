# BAY-05: where full-width arches really fit, face to face, on both levels

2026-12-20, on `feat/opening-editor`, after BAY-04. **Evidence only.** No app code changed, and no design was changed outside isolated copies.

![Sediment spaces](sediment-spaces.png)
![Other cases](other-cases.png)
![3D](3d.png)

## Method (general, no project shortcuts)

`tests/bench/bay05_clear.py` works from raw wall coordinates read out of the app (`bay05_dump.py`). It does not use Stroom's cut rule, so the two can be compared.

1. **Host wall.** The row's wall, plus, on every level the opening's height passes through, any straight wall along the same line within half its thickness. An opening must lie in the host on every one of those levels.
2. **What is in the way, per level.** Every other wall whose body reaches the host's body or only touches a face. A wall's body is its centre line widened by half its thickness each side; curves are taken as their polyline. Every other opening in the host is also in the way.
3. **Clear spaces.** The host minus the union of those, on all levels together. An opening fits a space if it lies wholly inside: touching a face is allowed, any overlap is not.
4. **Maximum count.** One per space is the number of spaces at least the opening's width. Any spacing is the sum over spaces of floor(clear ÷ width), with openings allowed to touch each other.
5. **Equal spacing.** Every first position *x* and pitch *p* (with *p* ≥ width) on a 0.25 in × 0.05 in grid. For each, the worst overlap of any opening is recorded.
   - Each opening's overlap changes by at most 1 in per inch of shift, so the true least worst overlap is at least the grid's minus 0.3 in. That gives a **measured impossibility bound**.
6. **Chosen spaces.** Every choice of N of the spaces that fit, the most even first.

Stroom's own L1 clear stretches (`openings.js` `stretches`) equal this method's Level 1 faces exactly on the Sediment wall, as a cross-check (`data/hotel-piers.b5.json`, `engine_stretches_L1_bare_in`). Level 2 is what they leave out.

## Sediment with piers, 10 → 8 (124 in arches through Level 1 and Level 2)

| Space | From | To | Clear, both levels | vs 124 in | Bounded by |
|---|---|---|---|---|---|
| 1 | 0'-6" | 11'-6" | 132 | +8 | corner / pier L1+L2 |
| 2 | 14'-6" | 25'-0" | 126 | +2 | pier L1+L2 / **L2 pier** w6lzuiy |
| 3 | 28'-3" | 38'-6" | **123** | **−1** | L1 pier w0zlya7 (off grid) / piers L1+L2 |
| 4 | 41'-6" | 52'-6" | 132 | +8 | piers |
| 5 | 55'-6" | 66'-0" | 126 | +2 | piers |
| 6 | 69'-0" | 79'-6" | 126 | +2 | piers |
| 7 | 82'-6" | 93'-0" | 126 | +2 | piers / **L2 pier** w40huaq |
| 8 | 96'-6" | 106'-6" | **120** | **−4** | L1 pier w3fwa48 / **L2 pier** w3gu6nk |
| 9 | 110'-0" | 120'-6" | 126 | +2 | piers |
| 10 | 123'-6" | 134'-6" | 132 | +8 | piers / corner |

Distances are from the wall's start point (the corner's centre line). On Level 1 alone, space 8 is 126 in; the Level 2 pier 6 in further left makes it 120. The partitions on Level 1 lie inside piers, so here they take nothing more.

- **Maximum count: 8.** Eight spaces fit one arch each. None fits two (two need 248 in), so 8 is also the most with any spacing. **9 full-width arches cannot fit.**
- **Eight with equal spacing: impossible**, exactly and measured:
  - *Exact.* With one arch per space, arches 1 and 2 sit in spaces 1 and 2, so the pitch is 160–170 in. Arches 2 and 3 sit in spaces 2 and 4, so it is 322–332 in. No pitch is both.
  - *Measured.* Over every first position and pitch, the least worst overlap is **4.0 in**. The proven bound is **≥ 3.7 in**: every equal arrangement of eight 124 in arches runs at least 3.7 in into a pier face.
- **Eight in chosen spaces: possible, one choice only:** spaces 1, 2, 4, 5, 6, 7, 9 and 10. Each arch's left edge may be anywhere in its range:

  | Space | 1 | 2 | 4 | 5 | 6 | 7 | 9 | 10 |
  |---|---|---|---|---|---|---|---|---|
  | Left edge, in | 6–14 | 174–176 | 498–506 | 666–668 | 828–830 | 990–992 | 1320–1322 | 1482–1490 |

  The centre-to-centre spacing ranges over 168 in (162 in to 330 in), so it is far from even.

### Real clearance against Stroom's cut (Sediment with piers)

| Layout | Openings | Stroom cut, L1 / L2 | Really clear | Worst overlap |
|---|---|---|---|---|
| Original row of 10 | 10 | 10 / 10 | **5** | 4 in (space 8: 2 in into the L1 pier, 2 in into the L2 pier) |
| Row of 8 (BAY-04) | 8 | 0 / 0 | 0 | 62 in |
| Best equal 8 (computed) | 8 | – | 4 | 4.0 in |
| Stroom's "one between each two columns" | 9 | 9 / 9 | **6** | 5 in (space 8, L2 pier) |
| **8 in the chosen spaces, made in the app** | 8 | 8 / 8 | **8** | 0 |

## Other cases, same method

- **Sediment without piers, 10 → 8.**
  - There are 4 spaces, of 477.5, 319, 319 and 477.5 in. They are split by the two Level 1 partitions and by one Level 2 partition at 67 ft 6 in.
  - Up to 10 arches fit. Eight equally spaced **do fit**: feasible pitches were found from 155.4 to 172.9 in.
  - Made in the app at a **162 in** pitch, with first left edge 181 in and 16.5 in to the nearest face.
  - Stroom's even row (pitch 204 in, ends half a gap) cannot reach that pitch.
- **4 halls (test data), 4 → 5, 60 in windows.**
  - There are 4 spaces of 232 in each; up to 12 windows fit.
  - Five equally spaced fit at pitches from 68 to 172 in. Made at **160 in**, with left edges 90, 250, 410, 570 and 730, and 6 in to the nearest face.
  - Stroom's own even row of 5 leaves one window not cut (BAY-04).
- **Exact touch against slight overlap (test data).** Two 3 ft piers stand with their faces exactly 60 in apart.
  - **Real clearance:** a 60 in window there fits exactly, touching both faces. At 60.25 in it overlaps by 0.25 in.
  - **Stroom's cut:**

    | Real overlap with the piers | 0 | 0.25 | 1 | 6 | 24 | 35 | 36 | 37 | 48 in |
    |---|---|---|---|---|---|---|---|---|---|
    | Stroom | cut | cut | cut | cut | cut | cut | cut | **not cut** | not cut |

    Stroom only refuses once a pier's centre line is strictly inside the window, and it shows no mark before that.
  - Stroom's own row of 4 on this test data already puts a window **11 in** into a pier and calls it cut.

## Feasible cases checked in the app (real mouse and keyboard, `tests/bench/bay05.py`)

| Case | How | Steps | Cancel (distance typed, then Esc) | Undo all = start | Redo all = after | Reopened = after | IFC from reopened, openings in the row's wall (largest difference) |
|---|---|---|---|---|---|---|---|
| Sediment with piers, 8 chosen | "one between" kept, let go, 1 deleted, 2 moved by distance, 2 entrances put back | 11 | unchanged, no step | yes | yes | yes | L1 8 / 8, L2 8 / 8 (0.000 in) |
| Sediment without piers, 8 equal | let go, 2 deleted, 8 moved by distance | 11 | unchanged, no step | yes | yes | yes | L1 8 / 8, L2 8 / 8 (0.000 in) |
| 4 halls, 5 equal | let go, 1 duplicated, 5 moved by distance | 7 | unchanged, no step | yes | yes | yes | 5 / 5 (0.000 in) |
| Test data, exact touch | "one between" kept, let go | 2 | unchanged, no step | yes | yes | yes | 3 / 3 (0.000 in) |

- **Every opening.** In every case after the change, Stroom cuts every opening on every level, and each is really clear (0 overlap).
- **Entrances.** Both Sediment entrances end as they began: 8 ft wide doors, 14 ft heads, opening out.
- **3D.** It is Stroom's first view, which faces the street front, with the whole building shown, before and after (`3d.png`).
- **Console.** No page errors, and no network request left this computer.

## Stroom behaviours found on the way (risks; not changed)

1. **The cut rule is lenient.** It looks only at centre lines, so an opening can run up to half a wall's thickness into it (36 in into a 3 ft pier) with no mark. It also ignores what stands on other levels until that level is checked.
2. **"One between each two columns" uses Level 1 only.** On Sediment it places 9 arches, and 3 of them really hit Level 2 piers (0.5, 2 and 5 in). It also **drops the row's entrances**: the two 8 ft entrance doors went with it, and undo brings them back. It also renumbers the openings (ids `rzn5rx0-0…9` become `-6…14`).
3. **Placing by hand keeps 2 in off a face.** The distance field rounds to 2 in steps and stops at least 2 in from a face. So it will not place a 124 in arch in a 126 in space, which only the row can do.
4. **An opening already overlapping a face is stuck.** Neither the arrow keys, a drag, the distance field nor typing its own width again moves it, because all of them need it in a clear stretch. The only ways out are to narrow it or to delete it.

## Supported inputs

- **Walls and openings:** straight host walls; any straight or curved obstacle walls (curves as their polyline), at any angle; any number of levels, each with its own walls; other openings in the host count as in the way.
- **Rows:** one width for all openings in a row.
- **Equal spacing:** searched to 0.25 in × 0.05 in, with a proven bound.
- **In the app:** checked in Chrome (headless, 1440×900), with the network blocked beyond this computer.

## Limits

- **Curved host walls:** not supported.
- **Thickness only:** heights within a level are not compared. A wall is taken as standing in the way at every height the opening has on that level, so a low wall under a high window would count.
- **Equal spacing:** openings are allowed to touch each other (no minimum jamb). That is the most lenient case, so an impossibility is strong.
- **Layouts were placed by test code, not by Stroom.** The positions came from this method; the bench then put them in with Stroom's own controls.
- **3D:** checked by eye and through the IFC, not by its pixels.
- **Other walls:** only the row's wall was examined, not Poplar Street's arches.

## Next issue

Stroom has no real clear-span check. Its cut rule passes overlaps up to half a wall's thickness, and its "one between each two columns" ignores the levels an opening passes through and drops entrances.

The next step would be one shared measure: face to face, across levels, as here. The cut, the arrangement cards and the distance field would then agree. Touching a face would be allowed and any overlap marked, as advice, never a block.

## Raw data (`data/`)

| File | What it holds |
|---|---|
| `*.levels.json` | What the app holds, per level |
| `*.clear-N.json` | Spaces, obstacles, counts, equal-spacing search and chosen spaces |
| `*.b5.json` | Every step in the app |
| `touch.widen.json` | The widening tries |
| `ifc-readback.json` | The IFC read back |
| `hotel-piers.earlier-run-one-between-kept.b5.json` | The first run, where the entrances were lost |

Scripts: `tests/bench/bay05_dump.py`, `bay05_clear.py`, `bay05.py`, `bay05_fixture.py` and `bay05_ifc.py`.
