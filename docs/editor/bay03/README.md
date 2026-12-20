# BAY-03: no save that nobody asked for

![Wheel, wait, Enter](wheel-then-enter.png)

2026-12-20, on `feat/opening-editor`, after BAY-02. All files are copies. Every step was done with the real mouse and keyboard (`tests/bench/bay03.py`), on the code before (`old/`) and after (`new/`) the fix.
Saves were counted in the page: every write of the project to the browser's storage (localStorage or IndexedDB). One save is 2 writes (the project and its time stamp). "Steps" are the undo steps kept in the project, per level.

## The two faults, reproduced (old code)

| | Hotel copy with piers, 10 to 8 | 4 halls, rectangles, 4 to 5 | Clear span, 4 to 5 |
|---|---|---|---|
| Point at the number, Esc, pointer not moved | nothing kept, **preview still shown** | same | same |
| Wheel to the number, then nothing for 1.5 s | **kept by itself: 2 writes, +1 step**, conflicts included | same | same |
| Rapid wheel (12 notches, 15 ms apart) | **kept by itself**, and the next try started from the wrong number | same | same |

## The fix (`src/elevation.js`)

- **The wheel only shows.** Each notch still updates the preview straight away, as before. A note says "Enter or a click on the number keeps it. Esc goes back". Nothing is kept by waiting.
- **Deliberate confirmation:** Enter, or a click on the lit number. Either one makes one step and one save. Esc, or moving the pointer out of the elevation, drops the preview. That writes nothing and adds no step.
- **Esc with the pointer at rest:** the preview goes, and the number under the pointer is not tried again until the pointer really moves (more than 3 px). This applies to the numbers, the "between columns" choices and the ways out.
- Nothing else changed: no history, autosave, geometry or IFC code.

## After the fix (new code)

| | Hotel 10 to 8 | Rooms 4 to 5 | Clear 4 to 5 |
|---|---|---|---|
| Point, Esc, pointer not moved | gone, unchanged, 0 writes, 0 steps | same | same |
| Wheel, then nothing | shown, **unchanged, 0 writes, 0 steps** | same | same |
| Wheel, Esc, pointer not moved | gone, unchanged, 0 writes, 0 steps | same | same |
| Rapid wheel | right number shown 120 ms after the last notch, 0 writes, 0 steps | same | same |
| Wheel, then Enter | kept: 2 writes, +1 step | same | same |
| Undo / redo | exact start / exact kept state | same | same |
| Saved and reopened in an empty window | same as kept | same | same |
| Kept by click instead of Enter: rows, openings, doors, cuts, entrances, marks | identical | identical | identical |
| IFC of both (IfcOpenShell): element kinds and counts, ids, wall volume | identical (331.345452 m³) | identical | identical |

Per-run detail: `old/*.b3.json`, `new/*.b3.json`.

## Regression

- Browser suite: 147 of 149 pass. The 2 failures, TF04 and TF05, load a large lot from map data, which these runs block. Unit pages: 45/45, 164/164, 47/47.
- The BAY-02 benchmark was rerun on this code: identical cuts, entrances and marks, and undo, redo and reopen in all 6 cases. EL19 passes. Detail: `regression.txt`.

- EL03 used to require the opposite ("one notch and a rest keeps it"). It now requires that waiting keeps nothing and that Enter keeps it. This changes the specification at BAY-03's request; nothing was relaxed.
- The new EL20 (Esc with the pointer at rest) fails on the old code and passes on the new.

## Tradeoffs

- **One more key or click.** Someone used to scrolling and letting go now has to press Enter or click. The note says so the first time.
- **Leaving the elevation drops a wheel preview.** To keep it, click the lit number, which is inside the elevation, or press Enter first.
- **Esc then stillness:** a number under a resting pointer stays dark until the pointer moves. A 3 px nudge brings it back.

## Limits

- Desktop Chrome, headless, 1440×900, a mouse wheel. Not tried: trackpad momentum scrolling, touch, other browsers, two windows.
- Saves were counted by wrapping the browser's storage calls in the test page. The app itself was not instrumented.
- Only evenly spaced rows were changed. The "between columns" choices and the ways out share the Esc code, but were not tested with a resting pointer.
- `tests/bench/bay01.py` needed one change: after the wheel step it now always closes the elevation, since the wheel no longer saves. BAY-02's six cases gave the same results on this code.

## Next issue

The elevation draws an opening that is not cut as a hole with a red outline, while plan, 3D and IFC show solid wall. The preview note counts walls hit, not the openings that would be lost (BAY-01 faults 2 and 3).
