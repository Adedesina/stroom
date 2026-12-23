# 01, put right by the building code

The stair of [01-benchmark.md](01-benchmark.md) with one tap more. The photo it is made after shows no landing and no handrail, so the benchmark stays as it is and this is a second file beside it.

**All sizes are test choices. This is not a real building, no engineer has looked at it, and what Stroom says about the code is advice.**

Done by `tests/bench/stairs_to_code.py` in the visible app: open the file, Check, Code advice, pick the stair, "Fix all 4", save. 4 clicks.

| | Before | After |
| --- | --- | --- |
| Risers | 25 of 7.68 in | 28 of 6.86 in |
| Treads on the line walked | 13 in | 11.1 in |
| Landing | none | 36 in deep, in the middle: after 14 risers |
| Highest climb without a landing | 192 in | 96 in |
| Handrails | none | one along each side wall, on brackets |
| What the code checks say | four things | nothing |

The foot and the top stay where they were. To make room for the landing the line bends a little more: it lies at most 14½ in beside the one drawn, and it turns more tightly on the landing (27 degrees) than on the steps, which can be seen in the inner wall. The floor in front was drawn along the old line of the walls, so a narrow gap shows beside them.

- The app's own check: no part runs through another, nothing red.
- Saved and opened again: the same.
- IFC, read by IfcOpenShell: valid, 68 closed solids for 87 parts (brackets that are alike share one), volume off by less than one part in ten million; two curved flights, a landing, two guardrails, two handrails, two lights.

## Pictures

`card` (before the tap: each fault with its Fix, and all at once), `plan`, `3d`, `3d-below`, `3d-above`, and the file itself, `01-benchmark-to-code.stroom.json`.
