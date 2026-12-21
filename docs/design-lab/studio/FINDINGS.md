# Floating Studio and Glass Lab: what was built and what is still open

20 December 2026. Isolated on `feat/floating-studio`. Not merged, pushed or deployed. The first three concepts are kept and still pass their own checks.

Open `python3 tools/serve.py 8801`, then `http://localhost:8801/lab/index.html#studio` or `#glass`.

**The owner's decision:** clear glass with no tint. Ink on it is black in light mode and white in dark mode. The reversed shape for the chosen tool is the designer's addition.

## Pictures and recordings

`before-after-light.jpg`, `before-after-dark.jpg`, `glass-grounds.jpg`, `glass-old-and-new.jpg`, `beside-references.jpg`, `in-use.mp4`, `glass-moving.mp4`.
The references in `beside-references.jpg` are other people's work, kept for comparison only. Do not publish that sheet.

## Measured

Apple M1, Chrome 159 without a window, 1440 x 900 at 2x. Level 8 of SEDIMENT unless said. All numbers are in `perf.json`.

| | Target | First lab | Studio, median | Studio, worst | Met |
|---|---|---|---|---|---|
| Pan and zoom, time of a frame | 16.7 ms | 16.7 | 16.7 | 16.8, none over 20 | yes |
| After a wall edit, longest frame | no freeze | 500 median, 600 worst | 16.8 | 16.8 | yes |
| The same, page slowed 4 times | | 2033 median, 2400 worst | 16.8 | 33.4 | one slow frame in 8 edits |
| Press to picture | 50 ms | 24 median, 72 worst | 24 | 56 (second drawing 64) | median yes, worst **no** |
| Glass, by drawing it many times over | 3 ms | 2.55 | 1.44 | | yes |
| Glass, by the GPU's timer | 3 ms | 3.6 median, 4.3 worst | 2.38 | 3.12 | median yes, worst **no** |
| Drawing while idle, 6 s | 0 | 0 | 0 | 0 | yes |
| Window covered at rest | 5 % | | 3.4 % | 4.9 % (1180 x 760) | yes |
| Contrast of words | 4.5 : 1 | | 18 | 13.4 of 1,320 | yes |
| Contrast of icons | 3 : 1 | | 18 | 7.8 of 1,044 | yes |

- Press to picture is rounded to 8 ms by Chrome, and only presses of 16 ms or more are reported.
- The frame drops reported for the first lab in long pans did not happen again in these runs, so there is no measured improvement to claim there.
- The engine still needs about 440 ms after a wall edit (739 worst). It now works beside the page, so room names and areas follow about half a second late.
- Contrast is the ink against the pixels that touch it, which over a wall is the narrow gap round it. It does not say how calm the text is to read.
- Contrast was measured in the Studio over both plans, light and dark. It was not measured over photographs.
- Speed was measured before the last two small changes (one ink for labels; ink turning in the same frame as the drawing).

Checks: 121 of 121 for the Studio, 101 of 101 for the first lab.

## The reported faults

| Fault | Now |
|---|---|
| Tooltips covered tools | Placed clear of every tool, checked |
| Poor contrast over heavy walls | No outline on plain floor. A word that crosses a wall gets a narrow gap in the floor's own colour (`lab/studio/gap.js`) |
| Pointer tools some dark, some light | One ink for the whole interface |
| Half-second freeze on a wall edit | Engine runs in its own thread |
| Frame drops in long pans | None seen, but none in the first lab either |
| Furniture turned to angles the engine cannot hold | Turns by quarters. Alt turns freely, and the engine then uses the nearest quarter |
| Unbuilt tools looked real | 33 are out of the bar, in a list named "Drawn, not built" |

## Changed after the pictures were made

The owner found the white outline round words ugly. It is gone, also from room names, whose outline comes from Stroom's own `src/render.js` and is only switched off here. The pictures and recordings above still show it.
Finding where a gap is needed takes 7 ms (9 worst) once, each time the drawing comes to rest. While the view moves, gaps are those of the last rest.

The card of a selected thing has a new place (`lab/studio/seat.js`): within 64 px of the thing, never on it, its sizes or its handle; of the places left, the one hiding least furniture, then room names, then wall; and on the side it had last time unless another is clearly better. It travels with the thing while the view moves.

| 62 pieces in view, SEDIMENT, 1440 x 900 | Before | Now |
|---|---|---|
| Share of the card lying on other furniture | 23.6 % | 8.8 % |
| Farthest from its piece | 56 px | 64 px |
| Changes of side, clicking all 62 in turn | 5 | 16 |

It changes side more often than before: that is the price of keeping off the furniture. In the tightest rooms no place nearby is empty, and the card still lies on something.

## Still open

1. **No person has used it.** Nothing here is a claim about usability.
2. **Clear glass is busier than frosted.** Where a panel lies on furniture and walls, the drawing shows between the words. The first lab's milky glass was calmer. "Solid panels" in the menu is the way out today.
3. Only Chrome on one Mac was tried. Safari, Firefox, Windows, touch and a screen reader were not.
4. The speed was measured without a visible window. A real screen may differ.
5. 33 tools have no function behind them.
6. The engine has no free angles for furniture.
7. The second drawing is a test: its outline comes from a benchmark, its rooms were made up, and it has no elevation.
8. The glass is flatter than the thickest reference (the layered icon). It bends the drawing and lights its rim; it does not stack in layers.
