# Benchmark 2: the long house with hipped roofs

From a picture the owner sent on 22 December 2026 (a post by Damian Trostinetzky, RT Studio). The picture stays out of the repo.
It shows no dimensions, so every size here will be an estimate, and the model is a labelled test, not their design documents.

Pass: made with the general tools, by pointer and typed numbers. No house template, no "hip roof" button that only makes one roof.

| Part in the picture | Made from | Ready in feat/shapes? |
|---|---|---|
| Hipped roofs, including where two meet at an angle | **Extrude with a slope**: every edge leans in at a pitch until the sides meet in ridges and hips, for any outline | **Engine built 22 December** (`src/slope.js`). The tool for the hand is being built |
| Deep, thin eaves with a soffit | Offset the outline outward, then give the roof a thickness | Engine built (`roofOver`). The tool for the hand is being built |
| One roof running into another | Join, with the valley cut clean | In the contract |
| Two storeys, low wings, set at angles | Walls, levels, shapes | Walls and levels work today |
| Stone base and retaining walls | Extrude, with real materials | Shape in the contract, stone look is not |
| Timber posts, beams | Extrude, repeat along a line | In the contract |
| Folding glass doors, window bands | Real doors and windows (step G2, G7) | **No** |
| Terrace, wide steps | Extrude, repeat | In the contract |
| Standing seams, board cladding | Divide a surface and fill it (G7) | **No** |
| Sloping ground, planting beds | Terrain | **Not in the plan yet. Add** |
| Chimney through the roof | Extrude, join | In the contract |
