# PHOTO-01: every operation, as logged

Made by `tests/bench/photo01.py` with real mouse and keyboard. IDs are those of the run of 2026-12-21. *works*: did what was asked. *partly*: see why. *blocked*: today's editor has no way.

## Reference bay, arched glass: building it

| # | Part | Operation | Result | IDs | Why |
|---|---|---|---|---|---|
| 1 | Enclosure | draw the wall line that will hold the glass, two sides and a back | works | weml87g ww0sf3u wsrk8kq wpyvkyh |   |
| 2 | Upper slab | a level on top, 28 ft up, its slab 2' thick | works |  |   |
| 3 | Pier | a wall 3 ft deep on the street side of the glass | works | wk896ua |   |
| 4 | Recessed glazing | a glazed opening with the true outline in the wall behind | works | nh3fjyt |   |
| 5 | Entrance | a door inside that glass, its size typed | works | nh3fjyt |   |
| 6 | Entrance | a door in an open arch, one without glass | blocked | nd0ejom | no "Make it an entrance" there: the opening has to be glass  |
| 7 | Arched head | the same outline again, open, in the deep wall | works | nd0ejom | a flat wall with a hole: the edge is the same size front and back  |
| 8 | Sculpted transition | look for any way to make the opening larger at the street than at the glass (a splay or flare) | blocked | nd0ejom | no such setting for an opening  |
| 9 | Sculpted transition | stand-in: only the outer arch 3 ft wider, crown kept, for a stepped reveal | partly | nd0ejom nh3fjyt | STAND-IN, not counted: a square step of 1'-6", no surface between the two arches, and the pier becomes narrow all the way down  |
| 10 | Sculpted transition | that step undone | works | nd0ejom |   |
| 11 | Marks | geometry warnings now | note |  |   |
| 12 | Pier | look for a shape in section, a batter or a top wider than the foot | blocked | wk896ua | a wall has one thickness and one height  |
| 13 | Ground connection | a 4 in threshold under the entrance glass (its sill) | blocked | nh3fjyt | an entrance has to start at the floor. Stroom asks first: This would leave an entrance too small for a door. Nothing has changed yet. Hall: no door to the outside yet |
| 14 | Ground connection | threshold undone | works | nh3fjyt |   |
| 15 | Ground connection | a 6 in base in front of the pier, drawn as a low wall | partly | wzw6962 | the lowest wall is 12 in: it became 12  |
| 16 | Ground connection | base taken back | works | wzw6962 |   |
| 17 | Ground connection | pavement, slope or step outside the door | blocked |  | the only ground is the slab under the walls and, on a real site, a flat street at 0  |
| 18 | Framing | a post in the arched glass, tried as a thin wall standing at it | blocked | wl3wfra | the wall counts as standing in the opening Hall: no door to the outside yet; An entrance stands in an opening that is not cut: there is no way through it; A window runs across a wall or past the end of its own: it is not cut; A window runs across a wall or past the end of its own: it is not cut |
| 19 | Framing | that post undone | works | wl3wfra |   |
| 20 | Framing | rails at 8'-6" and 15 ft and a frame round the arch | blocked | nh3fjyt | glazed openings have no frame, posts or rails; only the door has a frame  |
| 21 | Upper slab | the new level copies the outside walls below | note | w19ohsn wvwb0dk wz5k6b5 wehpxvp |   |
| 22 | Upper slab | the ledge, 4 ft past the pier, by drawing its railing | works | wdrc01c woxqmfi wcwybk8 | the slab follows the railing; its edge and underside are square  |
| 23 | Upper slab | the upper wall set back behind the ledge | works | w9ltflo wfhgxj6 wasbn1v wvwzrx1 |   |
| 24 | Upper slab | a planter edge 18 in high on the ledge, as a low wall | partly | w44s7vu | a low wall works; there is no planter, soil or planting  |
| 25 | Upper slab | look for a rounded or shaped edge or underside of the slab | blocked |  | a slab has a thickness only  |
| 26 | Marks | geometry warnings on the ledge level | note |  |  No stair reaches this level yet: draw one on the level below (T) |
| 27 | IFC | export level 1 | works |  |   |
| 28 | IFC | export level 2 | works |  |   |
| 29 | Reopen | open the saved file in a new window | works |  |   |

## Reference bay, arched glass: later edits

| # | Part | Operation | Result | IDs | Why |
|---|---|---|---|---|---|
| 1 | Cancel | pull the crown of the outer opening down, Esc before letting go | works | nd0ejom |   |
| 2 | Later edit | the outer opening 1 ft wider | partly | nd0ejom wk896ua | the glass behind keeps its size: the two openings do not know of each other  |
| 3 | Later edit | the pier beside it 1 ft wider (the opening moved along) | partly | nd0ejom wk896ua | moves by the opening, as a pier is only what is left of the wall; the glass stays  |
| 4 | Later edit | the deep wall 1 ft further out | partly | nd0ejom wk896ua | its hole moves with it; the glass and the ledge above stay, and a 1 ft gap opens behind it  |
| 5 | Undo | back to the start | works |  |   |
| 6 | Redo | forward to the end | works |  |   |
| 7 | Later edit | the storey 2 ft higher | partly |  | walls and ledge follow; the crown stays where it was typed; and undo does not bring the storey height back  |
| 8 | Later edit | the ledge 1 ft deeper, by moving its railing | works | wdrc01c | the slab follows, with the railings at its two ends  |
| 9 | Reopen | open the edited file, change it once more, undo | works | nd0ejom |   |

## Reference bay, curtain wall: building it

| # | Part | Operation | Result | IDs | Why |
|---|---|---|---|---|---|
| 1 | Enclosure | draw the wall line that will hold the glass, two sides and a back | works | wuq63oe wsbuxsp wythybh wovlpnl |   |
| 2 | Upper slab | a level on top, 28 ft up, its slab 2' thick | works |  |   |
| 3 | Pier | a wall 3 ft deep on the street side of the glass | works | wcodlcg |   |
| 4 | Recessed glazing | turn the wall behind into a curtain wall | works | wuq63oe | a rectangle from floor to slab, not an arch: only the opening in front gives it that outline  |
| 5 | Framing | posts every 2'-6", rails at 8'-6" and 15 ft | partly | wuq63oe | even posts only: 2'-6", 5', 2'-6" as in the picture cannot be set  |
| 6 | Arched head | an arched outline for the framed glass | blocked | wuq63oe | This one is glass or a guard. Openings are drawn in solid walls for now  |
| 7 | Entrance | a door in the curtain wall | partly | dec64wr | one leaf width only, and what stands over the door is solid wall, not glass  |
| 8 | Arched head | the same outline again, open, in the deep wall | works | n1g77s3 | a flat wall with a hole: the edge is the same size front and back  |
| 9 | Sculpted transition | look for any way to make the opening larger at the street than at the glass (a splay or flare) | blocked | n1g77s3 | no such setting for an opening  |
| 10 | Marks | geometry warnings now | note |  |   |
| 11 | Pier | look for a shape in section, a batter or a top wider than the foot | blocked | wcodlcg | a wall has one thickness and one height  |
| 12 | Upper slab | the new level copies the outside walls below | note | wbc307l woqsczp wus90ax wnroih8 |   |
| 13 | Upper slab | the ledge, 4 ft past the pier, by drawing its railing | works | w6xf028 wtfo8h3 wozppom | the slab follows the railing; its edge and underside are square  |
| 14 | Upper slab | the upper wall set back behind the ledge | works | wf2qc0w wlkg93b wvtmd79 wdijbgj |   |
| 15 | Upper slab | a planter edge 18 in high on the ledge, as a low wall | partly | wfwzly1 | a low wall works; there is no planter, soil or planting  |
| 16 | Upper slab | look for a rounded or shaped edge or underside of the slab | blocked |  | a slab has a thickness only  |
| 17 | Marks | geometry warnings on the ledge level | note |  |  No stair reaches this level yet: draw one on the level below (T) |
| 18 | IFC | export level 1 | works |  |   |
| 19 | IFC | export level 2 | works |  |   |
| 20 | Reopen | open the saved file in a new window | works |  |   |

## Reference bay, piers as walls: building it

| # | Part | Operation | Result | IDs | Why |
|---|---|---|---|---|---|
| 1 | Enclosure | draw the wall line that will hold the glass, two sides and a back | works | wbut7g5 wx2zzei wb1mt7g wyocbjv |   |
| 2 | Upper slab | a level on top, 28 ft up, its slab 2' thick | works |  |   |
| 3 | Pier | each pier as a wall of its own, 3'-6" wide and 3 ft out | works | wgl6wrq wa1i6wo | they go straight up to the slab; nothing joins them at the top  |
| 4 | Recessed glazing | a glazed opening with the true outline in the wall behind | works | nr6cras |   |
| 5 | Entrance | a door inside that glass, its size typed | works | nr6cras |   |
| 6 | Marks | geometry warnings now | note |  |   |
| 7 | Pier | look for a shape in section, a batter or a top wider than the foot | blocked | wgl6wrq | a wall has one thickness and one height  |
| 8 | Upper slab | the new level copies the outside walls below | note | wgxyix8 weihtgm w3u60ed wabjkwm |   |
| 9 | Upper slab | the ledge, 4 ft past the pier, by drawing its railing | works | w7hmrqa wln89ry w3wzymu | the slab follows the railing; its edge and underside are square  |
| 10 | Upper slab | the upper wall set back behind the ledge | works | wn5qy8f wn5p78k wj5wj40 w5qdehg |   |
| 11 | Upper slab | a planter edge 18 in high on the ledge, as a low wall | partly | wogzwcw | a low wall works; there is no planter, soil or planting  |
| 12 | Upper slab | look for a rounded or shaped edge or underside of the slab | blocked |  | a slab has a thickness only  |
| 13 | Marks | geometry warnings on the ledge level | note |  |  No stair reaches this level yet: draw one on the level below (T) |
| 14 | IFC | export level 1 | works |  |   |
| 15 | IFC | export level 2 | works |  |   |
| 16 | Reopen | open the saved file in a new window | works |  |   |

## Rectangular storefront: building it

| # | Part | Operation | Result | IDs | Why |
|---|---|---|---|---|---|
| 1 | Enclosure | draw the wall line that will hold the glass, two sides and a back | works | wi7bd87 wswir8f wrv2oei wxunqee |   |
| 2 | Upper slab | a level on top, 15 ft up, its slab 1' thick | works |  |   |
| 3 | Pier | a wall 3 ft deep on the street side of the glass | works | wsnguuy |   |
| 4 | Recessed glazing | a glazed opening with the true outline in the wall behind | works | n50iy6r n65wxnd |   |
| 5 | Entrance | a door inside that glass, its size typed | works | n50iy6r |   |
| 6 | Head | the same outline again, open, in the deep wall | works | ni1prg2 ncjtfrc | a flat wall with a hole: the edge is the same size front and back  |
| 7 | Sculpted transition | look for any way to make the opening larger at the street than at the glass (a splay or flare) | blocked | ni1prg2 | no such setting for an opening  |
| 8 | Marks | geometry warnings now | note |  |   |
| 9 | Pier | look for a shape in section, a batter or a top wider than the foot | blocked | wsnguuy | a wall has one thickness and one height  |
| 10 | Ground connection | a 4 in threshold under the entrance glass (its sill) | blocked | n50iy6r | an entrance has to start at the floor. Stroom asks first: This would leave an entrance too small for a door. Nothing has changed yet. Hall: no door to the outside yet |
| 11 | Ground connection | threshold undone | works | n50iy6r |   |
| 12 | Ground connection | a 6 in base in front of the pier, drawn as a low wall | partly | wr7jxjq | the lowest wall is 12 in: it became 12  |
| 13 | Ground connection | base taken back | works | wr7jxjq |   |
| 14 | Ground connection | pavement, slope or step outside the door | blocked |  | the only ground is the slab under the walls and, on a real site, a flat street at 0  |
| 15 | Upper slab | the new level copies the outside walls below | note | wq84glh wn3vcck wy0ayq4 wefuk70 |   |
| 16 | Upper slab | the ledge, 4 ft past the pier, by drawing its railing | works | wh9w205 w4as312 wagkglb | the slab follows the railing; its edge and underside are square  |
| 17 | Upper slab | the upper wall set back behind the ledge | works | wdbj03p wsp2uff wtizb3w wy6r61s |   |
| 18 | Upper slab | a planter edge 18 in high on the ledge, as a low wall | partly | wg582r4 | a low wall works; there is no planter, soil or planting  |
| 19 | Upper slab | look for a rounded or shaped edge or underside of the slab | blocked |  | a slab has a thickness only  |
| 20 | Marks | geometry warnings on the ledge level | note |  |  No stair reaches this level yet: draw one on the level below (T) |
| 21 | IFC | export level 1 | works |  |   |
| 22 | IFC | export level 2 | works |  |   |
| 23 | Reopen | open the saved file in a new window | works |  |   |

## Rectangular storefront: later edits

| # | Part | Operation | Result | IDs | Why |
|---|---|---|---|---|---|
| 1 | Cancel | pull the crown of the outer opening down, Esc before letting go | works | ni1prg2 |   |
| 2 | Later edit | the outer opening 1 ft wider | partly | ni1prg2 wsnguuy | the glass behind keeps its size: the two openings do not know of each other  |
| 3 | Later edit | the pier beside it 1 ft wider (the opening moved along) | partly | ni1prg2 wsnguuy | moves by the opening, as a pier is only what is left of the wall; the glass stays  |
| 4 | Later edit | the deep wall 1 ft further out | partly | ni1prg2 wsnguuy | its hole moves with it; the glass and the ledge above stay, and a 1 ft gap opens behind it  |
| 5 | Undo | back to the start | works |  |   |
| 6 | Redo | forward to the end | works |  |   |
| 7 | Later edit | the storey 2 ft higher | partly |  | walls and ledge follow; the crown stays where it was typed; and undo does not bring the storey height back  |
| 8 | Later edit | the ledge 1 ft deeper, by moving its railing | works | wh9w205 | the slab follows, with the railings at its two ends  |
| 9 | Reopen | open the edited file, change it once more, undo | works | ni1prg2 |   |

## Wide segmental arch: building it

| # | Part | Operation | Result | IDs | Why |
|---|---|---|---|---|---|
| 1 | Enclosure | draw the wall line that will hold the glass, two sides and a back | works | wxqra8u wrp62s9 wnfa7bn wf5jxu9 |   |
| 2 | Upper slab | a level on top, 18 ft up, its slab 1'6 thick | works |  |   |
| 3 | Pier | a wall 3 ft deep on the street side of the glass | works | wv2zqpk |   |
| 4 | Recessed glazing | a glazed opening with the true outline in the wall behind | works | nrebg7t |   |
| 5 | Entrance | a door inside that glass, its size typed | works | nrebg7t |   |
| 6 | Arched head | the same outline again, open, in the deep wall | works | nxak51r | a flat wall with a hole: the edge is the same size front and back  |
| 7 | Sculpted transition | look for any way to make the opening larger at the street than at the glass (a splay or flare) | blocked | nxak51r | no such setting for an opening  |
| 8 | Marks | geometry warnings now | note |  |   |
| 9 | Pier | look for a shape in section, a batter or a top wider than the foot | blocked | wv2zqpk | a wall has one thickness and one height  |
| 10 | Upper slab | the new level copies the outside walls below | note | wg3bu2b wq45mkc whprsne w7ezvqx |   |
| 11 | Upper slab | the ledge, 4 ft past the pier, by drawing its railing | works | w2lz2vp wmmhsrx wtg2ev2 | the slab follows the railing; its edge and underside are square  |
| 12 | Upper slab | the upper wall set back behind the ledge | works | wujag84 wboihb8 wd5ljw0 w6cwhbv |   |
| 13 | Upper slab | a planter edge 18 in high on the ledge, as a low wall | partly | wnxrpjb | a low wall works; there is no planter, soil or planting  |
| 14 | Upper slab | look for a rounded or shaped edge or underside of the slab | blocked |  | a slab has a thickness only  |
| 15 | Marks | geometry warnings on the ledge level | note |  |  No stair reaches this level yet: draw one on the level below (T) |
| 16 | IFC | export level 1 | works |  |   |
| 17 | IFC | export level 2 | works |  |   |
| 18 | Reopen | open the saved file in a new window | works |  |   |

## Wide segmental arch: later edits

| # | Part | Operation | Result | IDs | Why |
|---|---|---|---|---|---|
| 1 | Cancel | pull the crown of the outer opening down, Esc before letting go | works | nxak51r |   |
| 2 | Later edit | the outer opening 1 ft wider | partly | nxak51r wv2zqpk | the glass behind keeps its size: the two openings do not know of each other  |
| 3 | Later edit | the pier beside it 1 ft wider (the opening moved along) | partly | nxak51r wv2zqpk | moves by the opening, as a pier is only what is left of the wall; the glass stays  |
| 4 | Later edit | the deep wall 1 ft further out | partly | nxak51r wv2zqpk | its hole moves with it; the glass and the ledge above stay, and a 1 ft gap opens behind it  |
| 5 | Undo | back to the start | works |  |   |
| 6 | Redo | forward to the end | works |  |   |
| 7 | Later edit | the storey 2 ft higher | partly |  | walls and ledge follow; the crown stays where it was typed; and undo does not bring the storey height back  |
| 8 | Later edit | the ledge 1 ft deeper, by moving its railing | works | w2lz2vp | the slab follows, with the railings at its two ends  |
| 9 | Reopen | open the edited file, change it once more, undo | works | nxak51r |   |

## Unequal bays: building it

| # | Part | Operation | Result | IDs | Why |
|---|---|---|---|---|---|
| 1 | Enclosure | draw the wall line that will hold the glass, two sides and a back | works | w2h8zzb wgc7mii w8tb5jb wtpcl7j |   |
| 2 | Upper slab | a level on top, 24 ft up, its slab 1'6 thick | works |  |   |
| 3 | Pier | a wall 3 ft deep on the street side of the glass | works | w2uywdx |   |
| 4 | Recessed glazing | a glazed opening with the true outline in the wall behind | works | n5ww4be nvdnf4i niyzkok |   |
| 5 | Entrance | a door inside that glass, its size typed | works | nvdnf4i |   |
| 6 | Arched head | the same outline again, open, in the deep wall | works | nl3hayl nwohq0h np5qga1 | a flat wall with a hole: the edge is the same size front and back  |
| 7 | Sculpted transition | look for any way to make the opening larger at the street than at the glass (a splay or flare) | blocked | nl3hayl | no such setting for an opening  |
| 8 | Marks | geometry warnings now | note |  |   |
| 9 | Pier | look for a shape in section, a batter or a top wider than the foot | blocked | w2uywdx | a wall has one thickness and one height  |
| 10 | Upper slab | the new level copies the outside walls below | note | wsnsxrd wca55gg wbrh093 wsyzvjz |   |
| 11 | Upper slab | the ledge, 4 ft past the pier, by drawing its railing | works | wp5n2wi w4gkh1g wuo3jeg | the slab follows the railing; its edge and underside are square  |
| 12 | Upper slab | the upper wall set back behind the ledge | works | w09eky5 wvty4uc wda8uv9 wb221we |   |
| 13 | Upper slab | a planter edge 18 in high on the ledge, as a low wall | partly | wtl4osm | a low wall works; there is no planter, soil or planting  |
| 14 | Upper slab | look for a rounded or shaped edge or underside of the slab | blocked |  | a slab has a thickness only  |
| 15 | Marks | geometry warnings on the ledge level | note |  |  No stair reaches this level yet: draw one on the level below (T) |
| 16 | IFC | export level 1 | works |  |   |
| 17 | IFC | export level 2 | works |  |   |
| 18 | Reopen | open the saved file in a new window | works |  |   |

## Unequal bays: later edits

| # | Part | Operation | Result | IDs | Why |
|---|---|---|---|---|---|
| 1 | Cancel | pull the crown of the outer opening down, Esc before letting go | works | nl3hayl |   |
| 2 | Later edit | the outer opening 1 ft wider | partly | nl3hayl w2uywdx | the glass behind keeps its size: the two openings do not know of each other  |
| 3 | Later edit | the pier beside it 1 ft wider (the opening moved along) | partly | nl3hayl w2uywdx | moves by the opening, as a pier is only what is left of the wall; the glass stays  |
| 4 | Later edit | the deep wall 1 ft further out | partly | nl3hayl w2uywdx | its hole moves with it; the glass and the ledge above stay, and a 1 ft gap opens behind it  |
| 5 | Undo | back to the start | works |  |   |
| 6 | Redo | forward to the end | works |  |   |
| 7 | Later edit | the storey 2 ft higher | partly |  | walls and ledge follow; the crown stays where it was typed; and undo does not bring the storey height back  |
| 8 | Later edit | the ledge 1 ft deeper, by moving its railing | works | wp5n2wi | the slab follows, with the railings at its two ends  |
| 9 | Reopen | open the edited file, change it once more, undo | works | nl3hayl |   |

## Front curved in plan: building it

| # | Part | Operation | Result | IDs | Why |
|---|---|---|---|---|---|
| 1 | Enclosure | draw the wall line that will hold the glass, two sides and a back | works | w7hb55t w7pfixv wm3ip4j wajcs0e |   |
| 2 | Enclosure | bow the wall 4 ft in plan | works | w7hb55t |   |
| 3 | Upper slab | a level on top, 18 ft up, its slab 1'6 thick | works |  |   |
| 4 | Pier | the same curve again, 2 ft out (offset), for the deep wall | works | wo5a55m |   |
| 5 | Pier | make that wall 3 ft deep | works | wo5a55m |   |
| 6 | Recessed glazing | a glazed opening with the true outline in the wall behind | works | nwm1zpg |   |
| 7 | Entrance | a door inside that glass, its size typed | works | nwm1zpg |   |
| 8 | Arched head | the same outline again, open, in the deep wall | works | nlzd3zw | a flat wall with a hole: the edge is the same size front and back  |
| 9 | Sculpted transition | look for any way to make the opening larger at the street than at the glass (a splay or flare) | blocked | nlzd3zw | no such setting for an opening  |
| 10 | Marks | geometry warnings now | note |  |   |
| 11 | Upper slab | the new level copies the outside walls below | note | wup23ye wxzmlj7 wf7500d w5f6x8b |   |
| 12 | Marks | geometry warnings on the ledge level | note |  |  No stair reaches this level yet: draw one on the level below (T) |
| 13 | IFC | export level 1 | works |  |   |
| 14 | IFC | export level 2 | works |  |   |
| 15 | Reopen | open the saved file in a new window | works |  |   |

## Front curved in plan: later edits

| # | Part | Operation | Result | IDs | Why |
|---|---|---|---|---|---|
| 1 | Cancel | pull the crown of the outer opening down, Esc before letting go | works | nlzd3zw |   |
| 2 | Later edit | the outer opening 1 ft wider | partly | nlzd3zw wo5a55m | the glass behind keeps its size: the two openings do not know of each other  |
| 3 | Undo | back to the start | works |  |   |
| 4 | Redo | forward to the end | works |  |   |
| 5 | Later edit | the storey 2 ft higher | partly |  | walls and ledge follow; the crown stays where it was typed; and undo does not bring the storey height back  |
| 6 | Reopen | open the edited file, change it once more, undo | works | nlzd3zw |   |
