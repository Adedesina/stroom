# SEDIMENT, floor by floor

<!-- written by tests/bench/audit_tower.py: run it again instead of editing this -->

339 present · 37 missing · 38 incorrect · 28 unverified. 14 of these are Stroom's to fix; the rest are the same in the reference and are design decisions.

Tolerances: 3 in for position, 1 in for a corner radius, 1° for a tangent, 0.25 in for glass off its curve.

✓ present · ✗ missing · ! incorrect · ? unverified (the worst line of each kind counts)

| | Floor | Atrium | Stairs | Lifts | Structure | Facade | Interiors | Openings | Furniture | Terraces | Programs | Roof |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **L1** | ✓ |  | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ | ✗ |  | ✗ |  |
| **L2** | ✓ |  | ✓ | ✓ | ? | ✓ | ✓ | ✗ | ✗ |  | ✗ |  |
| **L3** | ✓ | ✓ | ✓ | ✓ | ? | ! | ✓ | ✗ | ! | ! | ✓ |  |
| **L4** | ✓ | ? | ✓ | ✓ | ✓ | ! | ✓ | ✗ | ! | ! | ✓ |  |
| **L5** | ✓ | ? | ✗ | ✓ | ? | ✓ | ✓ | ✗ | ✗ |  | ✗ |  |
| **L6** | ✓ | ? | ✓ | ✓ | ? | ? | ✓ | ✗ | ! | ✓ | ✓ |  |
| **L7** | ✓ | ✓ | ✓ | ✓ | ? | ? | ✓ | ✗ | ! | ✓ | ✓ |  |
| **L8** | ✓ | ? | ✓ | ✓ | ? | ! | ✓ | ✗ | ! | ! | ✓ |  |
| **L9** | ✓ | ✓ | ✓ | ✓ | ✓ | ! | ✓ | ✗ | ! | ! | ✓ |  |
| **L10** | ✓ | ? | ✓ | ✓ | ? | ? | ✓ | ✗ | ! | ✓ | ✓ |  |
| **L11** | ✓ | ✓ | ✓ | ✓ | ? | ? | ✓ | ✗ | ! | ✓ | ✓ |  |
| **L12** | ✓ | ? | ✓ | ✓ | ? | ? | ! | ✗ | ! | ✓ | ✓ |  |
| **L13** | ✓ | ✓ |  | ✓ | ✓ | ? | ✓ | ✗ | ! | ✓ | ✓ |  |
| **Roof** |  |  |  |  |  |  |  |  |  |  |  | ✗ |

## To fix in the drawing or the editor

- **Facade: Wall corner BL** (incorrect): L3; L4. radius 46.69 in (reference 46.69), middle 1.21 in off, 0.00° off tangent
- **Facade: Wall corner TR** (incorrect): L3; L4. radius 21.65 in (reference 21.65), middle 1.14 in off, 0.00° off tangent
- **Terraces: Terrace corner BL** (incorrect): L3; L4. radius 118.53 in (reference 118.53), middle 1.02 in off, 0.00° off tangent
- **Terraces: Terrace corner TR** (incorrect): L3; L4. radius 93.49 in (reference 93.49), middle 1.34 in off, 0.00° off tangent
- **Facade: Wall corner BR** (incorrect): L8; L9. radius 21.65 in (reference 21.65), middle 1.29 in off, 0.00° off tangent
- **Terraces: Terrace corner BR** (incorrect): L8; L9. radius 93.49 in (reference 93.49), middle 1.48 in off, 0.00° off tangent
- **Interiors: walls** (incorrect): L12 288 within 3 in; worst 3.0 in (wall_3pu)
- **Interiors: No walls the reference does not have** (incorrect): L12 1, up to 3.1 in from any reference wall

## For the architect to decide

- **Openings: Doors the reference runs into another wall** (incorrect): L1 1, drawn 16.8 to 16.8 in away, clear of it; L3 1, drawn 14.0 to 14.0 in away, clear of it; L4 1, drawn 14.0 to 14.0 in away, clear of it; L6 1, drawn 14.0 to 14.0 in away, clear of it; L7 1, drawn 14.0 to 14.0 in away, clear of it; L8 4, drawn 3.1 to 14.0 in away, clear of it; L9 4, drawn 3.1 to 14.0 in away, clear of it; L10 5, drawn 3.2 to 14.0 in away, clear of it; L11 1, drawn 14.0 to 14.0 in away, clear of it; L12 1, drawn 14.0 to 14.0 in away, clear of it; L13 1, drawn 14.0 to 14.0 in away, clear of it
- **Openings: A way into every other room** (missing): L1 2 rooms or shafts closed on all sides: Hall 2, Hall 5; L2 1 rooms or shafts closed on all sides: Hall 2; L3 21 rooms or shafts closed on all sides: Terrace, Bedroom 2, Bedroom 3, Hall 2, Hall 3, Hall 4, Closet 1, Hall 6, Closet 2, Closet ; L4 21 rooms or shafts closed on all sides: Terrace, Bedroom 2, Bedroom 3, Hall 2, Hall 3, Hall 4, Closet 1, Hall 6, Closet 2, Closet ; L5 3 rooms or shafts closed on all sides: Hall 1, Hall 3, Hall 4; L6 26 rooms or shafts closed on all sides: Terrace, Hall 1, Hall 2, Hall 3, Closet 1, Closet 2, Hall 5, Hall 6, Closet 6, Hall 8, Bed; L7 16 rooms or shafts closed on all sides: Terrace, Hall 1, Hall 2, Hall 3, Closet 1, Hall 5, Hall 8, Closet 2, Closet 3, Bedroom 16,; L8 17 rooms or shafts closed on all sides: Terrace, Hall 2, Hall 3, Hall 4, Closet 1, Closet 2, Closet 3, Hall 7, Hall 8, Bedroom 7, ; L9 17 rooms or shafts closed on all sides: Terrace, Hall 2, Hall 3, Hall 4, Closet 1, Closet 2, Closet 3, Hall 7, Hall 8, Bedroom 7, ; L10 11 rooms or shafts closed on all sides: Terrace, Bedroom 1, Bedroom 2, Bedroom 3, Bedroom 4, Bedroom 5, Bedroom 6, Bedroom 7, Bedr; L11 9 rooms or shafts closed on all sides: Terrace, Bedroom 1, Bedroom 2, Bedroom 3, Bedroom 4, Bedroom 5, Bedroom 6, Bedroom 7, Bedr; L12 3 rooms or shafts closed on all sides: Terrace, Bedroom 27, Bedroom 28; L13 3 rooms or shafts closed on all sides: Terrace, Bedroom 27, Bedroom 28
- **Furniture: Furniture** (missing): L1; L2; L5. the reference has none on this level
- **Programs: Lobby** (missing): L1 named in the reference’s title only: no room there is marked for it
- **Programs: Shops** (missing): L1; L2. named in the reference’s title only: no room there is marked for it
- **Programs: Bar** (missing): L1 named in the reference’s title only: no room there is marked for it
- **Programs: Hotel arrival** (missing): L1 named in the reference’s title only: no room there is marked for it
- **Structure: Floor past the level below** (unverified): L2 1 walls stand on a floor that reaches past the level below; the reference gives no structure for it; L5 4 walls stand on a floor that reaches past the level below; the reference gives no structure for it; L6 135 walls stand on a floor that reaches past the level below; the reference gives no structure for it; L7 2 walls stand on a floor that reaches past the level below; the reference gives no structure for it; L8 68 walls stand on a floor that reaches past the level below; the reference gives no structure for it; L10 54 walls stand on a floor that reaches past the level below; the reference gives no structure for it; L11 2 walls stand on a floor that reaches past the level below; the reference gives no structure for it; L12 24 walls stand on a floor that reaches past the level below; the reference gives no structure for it
- **Programs: Restaurants** (missing): L2 named in the reference’s title only: no room there is marked for it
- **Structure: Columns that stand on something below** (unverified): L3 7 of 10 have no column or wall under them on L2: they need a transfer structure, or to move; L6 12 of 18 have no column or wall under them on L5: they need a transfer structure, or to move; L8 11 of 28 have no column or wall under them on L7: they need a transfer structure, or to move
- **Facade: Panel widths** (unverified): L3; L4; L6; L7; L8; L9; L10; L11; L12; L13. the reference has no mullion layout: the 60 in default is Stroom’s
- **Openings: A door into every bathroom** (missing): L3 15 bathrooms have no door; the reference has none either; L4 15 bathrooms have no door; the reference has none either; L6 20 bathrooms have no door; the reference has none either; L7 20 bathrooms have no door; the reference has none either; L8 28 bathrooms have no door; the reference has none either; L9 28 bathrooms have no door; the reference has none either; L10 33 bathrooms have no door; the reference has none either; L11 36 bathrooms have no door; the reference has none either; L12 38 bathrooms have no door; the reference has none either; L13 38 bathrooms have no door; the reference has none either
- **Furniture: Pieces clear of each other and of walls** (incorrect): L3 16 overlap another piece, 33 cut a wall; they are placed as in the reference; L4 17 overlap another piece, 33 cut a wall; they are placed as in the reference; L6 20 overlap another piece, 34 cut a wall; they are placed as in the reference; L7 17 overlap another piece, 24 cut a wall; they are placed as in the reference; L8 33 overlap another piece, 67 cut a wall; they are placed as in the reference; L9 34 overlap another piece, 63 cut a wall; they are placed as in the reference; L10 23 overlap another piece, 70 cut a wall; they are placed as in the reference; L11 25 overlap another piece, 20 cut a wall; they are placed as in the reference; L12 45 overlap another piece, 27 cut a wall; they are placed as in the reference; L13 43 overlap another piece, 27 cut a wall; they are placed as in the reference
- **Atrium: Lines up with the opening below** (unverified): L4 48% of its edge is over the opening below: the opening widens or steps as drawn in the reference; L5 12% of its edge is over the opening below: the opening widens or steps as drawn in the reference; L6 0% of its edge is over the opening below: the opening widens or steps as drawn in the reference; L8 7% of its edge is over the opening below: the opening widens or steps as drawn in the reference; L10 20% of its edge is over the opening below: the opening widens or steps as drawn in the reference; L12 40% of its edge is over the opening below: the opening widens or steps as drawn in the reference
- **Stairs: A stair from L5 to L6** (missing): L5 the reference has none either: two stairs stop here and two others start one level up, so there is no way out by stair from the floors above
- **Programs: Showroom** (missing): L5 named in the reference’s title only: no room there is marked for it
- **Openings: Doors with under 2 in of wall beside them** (incorrect): L10; L12; L13. 2, moved 45 to 47 in to the next free wall (waits for the owner's decision on the 2 in rule)
- **Roof: Atrium at the roof** (unverified): Roof drawn closed; the reference does not say whether it is open, glazed or closed
- **Roof: Way onto the roof** (missing): Roof not in the reference
- **Roof: Parapet or guard** (missing): Roof not in the reference
- **Roof: Plant and lift overrun** (missing): Roof not in the reference
