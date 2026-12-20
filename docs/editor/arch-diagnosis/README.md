# Why Sediment's 10 → 8 arches are not cut

2026-12-20, on `feat/opening-editor`. Evidence only: no code or design changed. Files are copies made by BAY-02 (`hotel-piers`, `hotel-nopiers`, after 10 → 8 on row `rzn5rx0`).

![The whole front wall](overview.png)
![Each arch that is not cut](each-arch.png)

## Answer, cause by cause

| Suspected cause | Verdict | Evidence |
|---|---|---|
| Structural columns (piers) | **Main cause.** Every one of the 16 uncut arches with piers (8 on Level 1, 8 on Level 2) has a pier in it. | Piers are 3 ft wide and stand 2 ft out to the street, every 13½ ft. The 8 arches are spaced every 17 ft, so they land on piers. |
| Intersecting partitions | **Second cause, Level 1 only.** Two 81-ft, 5-in partitions meet the front wall at 40½ ft and 94½ ft, inside arches 2 and 5. | Without piers, they are the only reason arches 2 and 5 are not cut (6 of 8 cut). With piers, the same 2 arches also hold a pier, so removing either one alone does not free the arch. Level 2 has no partition there, so all 8 are cut on Level 2. |
| Wall segmentation | **Not a cause.** | The front wall is one wall, 135 ft, on both levels (`w5adrgy`, `w3oiziq`). No other wall lies on its line. |
| Incorrect collision detection | **Not a cause.** | The rule is: an arch is refused when another wall's centre line ends inside it. Recomputed outside the engine from the raw coordinates, it gives the engine's answer for all 52 arches checked (16 + 16 + 20). Taking each blocking wall away in a copy frees its arch, except where two walls are in one arch. |
| Limits of the geometry engine | **One real limit; it did not cause this.** | The rule checks centre lines, not wall faces, so it is lenient. Four piers have their centre only **2 in** inside the arch but **20 in** of their 36-in width in the opening. In the 10-arch layout, 6 arches already run 1–2 in into a pier face and still count as cut. |

## Why 8 cannot fit as an even row

- The piers make 10 bays. Their clear widths are 123–132 in on Level 1 and 126–132 in on Level 2. Each arch is 124 in (10 ft 4 in).
- An arch is only clear if it sits inside one bay. 10 arches, one per bay, fit; that was the original design.
- Stroom spaces a row evenly: 8 arches go every 17 ft, but the bays repeat every 13½ ft, so every one of the 8 lands on a pier.
- 8 arches could only all be cut by picking 8 of the 10 bays, which spaces them unevenly, or by making them narrower or the piers fewer. That is a design decision. It is flagged here, not made.

## Things found along the way (flagged, not changed)

- **A bay too narrow.** On Level 1, the bay between the piers at 26 ft 9 in and 40 ft is 123 in clear, 1 in narrower than the arch. The pier at 26 ft 9 in sits 3 in off the 6-inch grid.
- **Piers that do not stack.** Three Level 1 piers do not sit over their Level 2 piers: 26 ft 9 in against 26 ft 6 in, 95 ft against 94 ft 6 in, and 108 ft 6 in against 108 ft.
- **Grazes.** In the original 10-arch layout, 6 arches run 1–2 in into a pier and still count as cut, because of the lenient rule above.

## Files

- `diagnosis.json`: every arch, its span, the engine's verdict, the rule recomputed, each blocker with how far its centre and body reach into the arch, and the grazes.
- `*.diag.json`: raw read from the running app (`read_from_app.py`, which needs `tests/bench/bay01.py`). It includes, for each uncut arch, which single removed wall frees it.
- `an.py` recomputes the rule. `draw.py` makes the two pictures.
