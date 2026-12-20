# The hotel's failing IFC checks, one by one (2026-12-20)

Levels 3 to 13 of the test copy, `tests/ifc/verify.py`, limits unchanged: **36 of 2,614 failed before, 21 fail now.** The originals were not touched.

| What failed | Cause | What was done |
|---|---|---|
| 15 checks: free curves up to 16.4 mm off, and lengths read from them | A real fault in Stroom. A free curve was drawn in steps of 4 degrees, so a long gentle one ran flat. | Fixed in `src/curve.js`: no step is more than 0.4 mm off the curve. |
| 21 checks, still failing: "walls fill / go nowhere else", up to 97 mm, and free curves up to 8 mm at joints | The check asks each wall for the whole of its own drawn strip. Where two walls share a corner one of them holds it, and where they were drawn slightly apart (51 mm on level 8) Stroom closes the joint. | Limits left alone, so they still read FAIL. The second measurement below asks all walls together. |

## Is material really missing? `tests/ifc/gaps.py`, all walls of a level together
- Straight walls: at most 5.1 mm of a drawn strip is held by no wall, at corner tips beside free curves.
- Free curves: up to 30 mm, on stub curves shorter than they are thick, whose drawn outline folds over itself into a spike. Stroom trims the spike.
- Slits up to 8 mm wide: 97 lie where no wall is drawn. 54 are left by Stroom at curve joints, the biggest 1.2 square mm.
- Known and not fixed: on levels 3 and 4 a wall and a curve drawn 15 mm apart (`w8lugzd`, `wyfdfdl`) are joined, but a wedge up to 3 mm wide stays open.

This says the 21 are no holes in the walls. It does not make them pass.
