# Stroom: the next phase (draft for the owner, 18 Dec 2026)

> **Superseded order (18 Dec):** the phases are now in `benchmark-programme.md` (benchmark-driven, with the interaction protocol). The topic detail below still applies.

Status: **draft to talk through, nothing built.** One writer for code, later. Research notes behind each section are in
`docs/plan/research/` (written by research agents; every code value there is "recalled, to verify" unless it says it was read).

## The plan on one page

| Phase | Release | What ships | Size | Why this order |
|---|---|---|---|---|
| **1** | v0.11 · fast first site | the first lookup of a lot goes from **12 s to about 3 s**, the lot shows before the neighbours; repeat visits are instant from the browser's own cache | **2 days** | everyone feels it on every new lot; one call is 85% of the wait |
| 2 | v0.12 · the axon drawing | exploded by **level**, each level cut at 4 ft with black caps, slabs with their stairwells, dashed corner guides, three line weights, white line context that never stands in front of the building, stippled ground | 4 to 5 days | the owner's main ask; most of the parts exist (cut, poché, edges, explode) |
| 3 | v0.13 · typed spaces and vertical elements | space types with occupancy groups and occupant loads; lift, shaft and void elements that cut slabs; the engine recognises an atrium; IBC stair values when the building is not a house | 1 to 2 weeks | this is what lets Stroom understand a hotel or a sports centre at all |
| 4 | v0.14 · axon materials and entourage | brick, stone, block, board, concrete, glass faces by wall type; trees from real data, people and cars as drawn, labelled entourage | 1 week | finishes the look once the geometry is right |
| 5 | v0.15 · editor for big buildings | typical floors (repeat a level), furniture at any angle off the grid, commercial doors, columns on a grid, a 5,000-wall test | 1 to 2 weeks | the hotel needs all of it |
| 6 | v0.16 · asset catalogue | records with sizes, clearances, sources and licences; courts at rule-book sizes; an asset gate and a batch agent | 1 week | the gym and the courts |
| 7 | benchmarks | the hotel at 110 High Street, then the Cary sports centre, each scored against a gap list | ongoing | they are the acceptance tests for phases 3 to 6 |

Desktop app: **parked**, with a stated reason to revisit (section 2).

---

## 1. Axon drawings that look like architecture

### Where it is today

Test data: a labelled 40 × 80 cell test box on the real Cook County lot 17062010210000 (1546 N Honore St).

![Today: exploded](shots/today-exploded.png)

- Already there: the 4 ft cut with black poché caps (current level only), slab outlines through `EdgesGeometry`,
  one-click explode (floor / furniture / walls of **one** level), looks in `src/style.js` (`buildLook`), PNG export.
- What's wrong in the shot: the neighbour in front is a big pale box over the building. Assumed heights are drawn
  translucent (opacity 0.5), which reads as a mistake. The explode splits one level into floor, furniture and walls,
  not the building into levels. Every face gets the same shading, and every line is the same weight.

### What the reference teaches (as a style target, not a copy)

Seven qualities: (1) the building is lifted apart **by level**; (2) each level is cut at about 4 ft, and the cut wall
tops are the darkest thing on the page; (3) three line weights: cut, silhouette and fine detail; (4) wall faces carry
their **material** as drawn line patterns (coursing, rubble), in flat tones with no shading gradient; (5) one muted
building colour, a white world, and one warm accent colour for entourage only; (6) the context is white solids with
thin lines, and fences are hatched; (7) dashed lines tie the corners of the lifted levels back together.

### A second reference: two ways to lean

The owner sent a second image (a Tofu "exploded axonometric section" pin): five levels and a roof lifted apart, a
**thin grey slab with soft rounded edges running past the walls** (terraces), dark cut walls with mullioned glass,
**every room furnished in fine line**, a courtyard void through the middle levels, and a roof with a vaulted skylight
and a round opening. The ground is near-monochrome white and grey with stipple, white context blocks, grey tree
silhouettes and black figures. Again: a style target, not a copy, and nothing of Tofu's (their asset packs aren't
licensed for us anyway).

| | Reference 1, "material" | Reference 2, "line" |
|---|---|---|
| Walls | material faces (brick, rubble), grey-teal wash | dark cut lines, glass as mullions, almost no face tone |
| Slabs | hidden in the walls | the hero: thin grey plates, edges past the walls |
| Interior | sparse | furnished in fine line, which tells you what each room is for |
| Colour | grey-teal plus an ochre accent | monochrome; black figures, grey trees |
| Fits Stroom | needs wall materials (phase 4) | **uses what exists**: furniture, curtain walls, slabs, cut |

**Recommendation: one pipeline, two presets in the style switch, "Line" first.** Both need the same parts (explode by
level, caps on every level, line classes, white context, stipple). "Line" is reachable in phase 2 with no new model
data and matches Stroom's grey direction; "Material" arrives in phase 4 when walls carry a material. What reference 2
adds to the model, so it lands in the phases: **slab edges past the walls** (terraces and balconies: today a slab
follows the walls, so this is an owner-drawn slab extension, phase 3 with voids); furniture drawn as outlines in 3D
(phase 2); the **courtyard void** (phase 3); a roof with skylights and openings (later).

### Options

| | How | For | Against |
|---|---|---|---|
| **A. Geometry NPR (recommended)** | caps computed from the plan polygons we already have (`wallPrisms`, `shapesOf`); our own edge extractor that sorts every edge into cut / silhouette / crease; fat lines (`LineSegments2`, in three's examples, MIT); flat `MeshBasicMaterial` with patterns drawn on a canvas in world feet | crisp, exact, fast, and the same line classes later become the SVG export | we write the edge classifier (about 200 lines) |
| B. Screen-space post-process | Sobel edges on depth and normals, plus SSAO | quick to try | soft lines, no line classes, cannot export as vectors |
| C. Vector projection | gkjohnson `three-edge-projection` (MIT): hidden-line projection to SVG | true vector drawings for print | seconds per frame; an export step, not a live view |

**Recommendation: A for the live view, C later as the "Export SVG" button.** That's the same split Rhino Make2D,
Blender Line Art and Freestyle make: classify edges by kind and give each kind a weight.

### The parts

1. **Explode by level.** Each level, with its slab, lifts by a gap. The current floor / furniture / walls split becomes
   a second mode ("explode a level"). Dashed `Line2` guides run up from the footprint corners.
2. **Caps on every level** (today: the current level only). Each cap is the wall footprint at 4 ft, minus the openings
   that straddle 4 ft, filled with ink. It is exact from the plan, so no stencil tricks are needed.
3. **Slabs as plates with their holes:** stairwells (`wellsOf`), and later voids and shafts. The stair shows inside the well.
4. **Three line weights** from the style: cut 2.2 px, silhouette 1.2 px, crease 0.6 px (scaled for export).
5. **Context that never hides the building.** Neighbours become opaque white with thin lines; assumed heights get a
   dashed top edge instead of transparency (a guess never looks like a fact, as `siterender.js` already does in plan).
   A building between the camera and the lot is drawn as its **footprint plus a dashed outline** of its mass. The test is
   deterministic: its screen box overlaps the lot's, and it is nearer the camera. Fences are drawn hatched on parcel lines.
6. **Ground:** a white stipple in a small fragment shader in world space (same dots at every zoom), plus road and walk tones.
7. **Camera presets:** isometric, 30/60 axon, and plan-oblique (military: plan true, shear in the projection matrix).

Materials and entourage are phase 4 (see below), so phase 2 stays small.

### Done (phase 2) looks like

On the Cook lot, a **labelled 2-level test house with a stair**, the "Axon" look: two levels lifted apart, both cut
with black caps, a slab with the stairwell hole between them, dashed corner guides, white context with no building in
front, and a stippled ground. A 2× PNG export sits beside the reference in `docs/plan/shots/`, and the owner says it
reads as an architectural drawing. Browser tests: cap count = level count; no context mesh is transparent; nothing
overlaps the lot on screen; the style switch and save are unchanged. One frame takes under 16 ms on the owner's Mac.

### Phase 4: materials and entourage

- **A material per wall**, set by the owner (a new `mat` field on the wall op: brick, stone, block, concrete, board,
  plaster, glass). It draws as a line pattern in world feet (a brick course is 8 × 2⅔ in, so the pattern scales true).
  Patterns are drawn by us: AutoCAD `acad.pat` is Autodesk's, and the QCAD and LibreCAD sets are GPL. Later the material
  can carry rules (a brick wall is at least 4 in of brick). A material is never chosen by the engine.
- **Entourage, under "real data only":** trees come from real data where it exists (OSM `natural=tree`, city tree
  inventories). People and cars are entourage, so they're drawn as simple procedural figures in the accent colour
  and the image says "entourage illustrative". Low-poly CC0 packs (Kenney, Quaternius) are a fallback, with the licence
  checked per pack. Water tanks and other site objects come from the owner's own models, not generated.

---

## 2. Speed, and the desktop question

### Measured (18 Dec, M1, Chrome, the Cook lot)

| Where | Time | Notes |
|---|---:|---|
| **First lookup of a lot, production** | **12.5 s** | `/api/site` on stroom.astudios.dev |
| └ Overpass (OSM buildings, roads, within 120 m) | **10.3 s** | twice in a row: 10.38 s, 10.29 s; **85% of the wait** |
| └ Cook County parcels (2 queries) | 2.3 s | 0.5 + 1.8 s |
| └ OSM map call | 0.8 s | |
| Same lot again (Vercel edge cache, `x-vercel-cache: HIT`) | **0.19 s** | already cached a day (`s-maxage=86400`) |
| Geocode | 1.5 s | |
| Page boot to a working plan | 0.8 s | 31 files, 2 MB uncompressed locally |
| Loading the site into the model | 33 ms | 187 buildings, 156 parcels |
| A full recompute with the site (analyse + paint) | 4 ms median | 7 ms worst |
| A full recompute in 3D | 14 ms | the whole scene rebuilds each time |
| A pointer move (handler) | 0.3 ms | |

> **Correction (18 Dec, later):** these page timings were taken with almost nothing drawn. On a 109-wall hotel floor,
> adding a door takes about 1.9 s, all of it JavaScript (D-003 in `docs/deficiencies/README.md`). So the network is the
> bottleneck for loading a lot, and the page is the bottleneck for editing a big floor.

What this says: **the wait is the network, and almost all of it is one Overpass call.** The JavaScript is not the
bottleneck in any of these. One thing could not be measured here: automated Chrome on this Mac is capped at 30 fps (a
blank page also measures 33 ms a frame), so compositor cost is unknown. The suspect is the liquid glass: five panels
whose SVG `backdrop-filter` re-filters the plan canvas behind them on every frame. **The owner's own Chrome trace
(Performance panel, 10 s of drawing on a loaded lot) would settle it.** Also worth knowing: the owner uses Safari, where
the glass falls back and WebGL is slower than in Chrome.

### Options

| | What it is | What it actually speeds up |
|---|---|---|
| **a. Web: fix the fetch, cache, workers if needed** | Overpass in parallel with the county, a faster mirror raced with a 4 s budget, the lot first and neighbours streamed in after; start the lookup when the lot card opens (before "Use this lot"); keep every site in IndexedDB; later Overture buildings as static PMTiles (no Overpass at all) | the 10 s, directly |
| b. Desktop shell (Tauri or Electron) + local sitekit | the same JS in a window, Python sitekit as a sidecar, a disk cache | **nothing on its own.** It still calls Overpass. Tauri on a Mac is WKWebView (Safari's engine, no WebGPU, 60 fps cap reported); Electron is Chrome plus 80 to 250 MB. Both need signing and notarising; PyInstaller sidecars are a known notarising pain |
| c. Both | | the costs of b, for gains a already gives |

**Recommendation: a.** A desktop wrapper running the same JS is not faster. Its real benefits (a disk cache, an icon,
working offline) come cheaper from a PWA: a service worker plus IndexedDB, no signing. **Revisit the desktop when** Stroom
needs something a browser can't do: opening big local files (IFC, point clouds), running heavy Python geometry
locally, or working with no connection for days.

### Done (phase 1) looks like

A lot nobody has looked up before: **the lot line on screen in 3 s or less, the full context in 5 s or less.** The same
lot again: under 0.5 s, even after a reload, from the browser's own cache. A timing line per lookup in the server log;
the numbers above re-measured and logged in `docs/editor/RESULTS.md`. If Overpass is down, the lot still loads and
says "neighbours not loaded, retry". If the owner's trace shows long frames, fix those next (glass first).

---

## 3. The editor and logic: what still blocks a real project

From `docs/editor/RESULTS.md` (known limits, the two rubrics at 82% and 84%) and from what a hotel or a sports centre
needs. Ordered by how hard each one blocks:

| # | Blocker | Blocks | Phase |
|---|---|---|---|
| 1 | **No typed spaces.** A room is named only by its furniture, so an empty lobby, court or corridor can't be named | hotel, Cary | 3 |
| 2 | **Stairs are house stairs:** IRC values only, one stair between two levels, no winders, curves or spirals, the well is the whole outline | hotel (IBC 7/11, 44 in), Cary (spiral at the oculus) | 3, 5 |
| 3 | **No lift, shaft or void** | both | 3 |
| 4 | **No typical floors:** a new level copies only the outside walls | hotel (6+ identical floors) | 5 |
| 5 | **Furniture on the 6 in grid in quarter turns:** can't turn to a lot at 319.5°, and commercial layouts need any angle | both | 5 |
| 6 | **Doors 24 to 36 in only:** no pairs, no 42 in, no egress swing direction | both | 5 |
| 7 | **No columns or structural grid:** long spans can't be drawn honestly | Cary | 5 |
| 8 | **Scale untested past 481 walls:** a hotel is likely a few thousand walls over 6+ levels (a rough guess), and 3D rebuilds the whole scene on every change | hotel | 5 |
| 9 | **Most code values are "recalled, to verify"**, with no queue to close them | both | 3 (verify queue) |
| 10 | Construction axes are one per project, and the origin can't be dragged | Cary (a curved, turned site) | later |
| 11 | Group scaling, resize as a pointer state, touch add-to-selection | polish | later |

Done: each row closed by a browser test, and both rubrics re-scored by the owner at 90% or more.

---

## 4. Building types beyond houses

### The proposal, evaluated

The proposal: a typed space and element model; deterministic rules recognise things; the LLM only maps words to types
and asks questions. **Recommended, with three refinements.**

1. **Two kinds of type.** A **space type** belongs to a room the flood fill already finds: hotel room, corridor, lobby,
   gym, court, locker room, kitchen, back of house and so on. The owner sets it, or it's inferred from contents, as
   today. **Occupancy** (R-1, A-3, A-4, A-5, B, S) is derived from the space type by a table, never typed by hand.
   Where the table can't decide, it asks a question (a court with spectators is A-4, without is A-3). The building's
   occupancies then make it mixed-use, with accessory or separated treatment (IBC 508, recalled, to verify).
2. **Vertical elements, generalised from the stair.** `wellsOf` in `app.js` already turns stairs into holes in
   `slabsOf`. Make that general: every vertical element (stair, lift, shaft, void) declares an outline, a bottom level
   and a top level, and the slabs between them open. A **lift** is a hoistway plus stops; a **shaft** is a rated
   enclosure; a **void** is an opening the owner draws.
3. **Recognition rules stay deterministic and quote their source.**
   - **Atrium:** a void that opens two or more slabs (so it connects three or more stories) with occupied floors
     around it, and is not an enclosed stair, hoistway or shaft. That triggers the IBC 404 checklist (sprinklers 404.3,
     alarm 404.4, smoke control 404.5, enclosure 404.6, travel distance 404.9), all recalled, to verify.
   - **A two-story opening** (a void through one slab) is reported as that, not as an atrium, with the exception it may
     fall under (IBC 712.1.x, recalled, to verify). Getting this distinction right is the point of the engine.
   - **Court:** a space holding a court asset whose run-off fits inside the room and whose clear height (level heights,
     plus voids above) meets the rule-book value.
   - **Lobby:** a space typed lobby, or the room the main entrance opens into, on a level a lift serves.

Options considered: free tags matched by rules (flexible, but nothing stops "atrium" being typed on a closet), and IFC
classes as the vocabulary (`IfcSpace`, `IfcOpeningElement`, `IfcTransportElement`). **Use A, and carry the IFC name on
every type as an alias**: interop for free later, no IFC dependency now.

**The checks this unlocks** (the payoff): occupant load per space from IBC Table 1004.5 (**the one table actually read**,
via Washington State's adoption; e.g. exercise rooms 50 gross, business 150 gross, residential 200 gross, unconcentrated
assembly 15 net); exits per story; travel distance; stair and corridor widths from the load they serve; whether a lift
is required. These are recalled, to verify, except Table 1004.5.

**The LLM layer** gets the type table and the question table, and nothing else. It may say "this sounds like A-4: are
there seats?" It never places, sizes or moves anything.

**A verify queue:** a list in `docs/reuse.md` with the exact primary URL for every recalled value. The ICC site refused
automated reading, so a person closes each item in a browser and the status in `src/rules.js` flips to "checked".

### Done (phase 3) looks like

A labelled 3-level test building. A void drawn through two slabs with rooms around it: the inspector says
**"Atrium · IBC 404 (recalled, to verify)"** with its checklist. The same void through one slab says "two-story
opening, not an atrium". A room typed gym shows its occupant load (area ÷ 50); the stair width check uses the load the
stair serves; a lift cuts every slab it passes and shows a stop per level. Every rule is listed in the inspector with
its source and status. Browser tests for each.

---

## 5. Assets

The research found **no furniture or fitness maker whose terms allow its 3D files inside a web app**, Herman Miller,
Steelcase, Vitra and Life Fitness (via BIMobject, personal use only) included. 3D Warehouse treats that use as
"aggregation", which needs each author's OK. Dimensions and rule-book court sizes are facts, and facts need no licence.

**So an asset is a record, not a mesh:**

```
{ id, category, name, maker, model, source_url,
  size_in: [w, d, h], clearances: [{ side, in, rule, source, status }],
  spaces: ["gym"], rules: [...],
  licence: "facts-only" | "cc0" | "cc-by:<author>",
  mesh: "parametric" | "<cc0 glTF path>" }
```

Stroom draws its own parametric stand-in from the size (a treadmill is a deck, a console and two rails), in the drawing
style. A maker's model is only a link. CC0 meshes (Poly Haven, Kenney, Quaternius, CC0 on Poly Pizza) may ship.
Courts are **parametric from the rule book**: lines, run-off and clear height, with an `edition` field, because
pickleball's margins changed between the 2025 and 2026 rules.

**The pipeline:** `tools/asset_gate.py` checks every record: schema, licence on an allow-list, sources present, the
bounding box within 2% of the stated size, inches as units, a polycount and file-size cap, and `gltf-validator` on any
mesh. **A batch agent** may propose up to 20 records at a time with evidence links. It never decides a licence: a
person ticks each one. Log every source decision in `docs/reuse.md`.

Done (phase 6): 30 records pass the gate (10 office, 10 fitness, 6 courts, 4 hotel-room). The tray filters by the
room's space type. The treadmill's 2 m clear behind (a maker's manual citing ASTM, to verify) is checked like a bed's
clearance.

---

## 6. Two benchmarks

### a. The owner's hotel at 110 High Street: SEDIMENT (found, to confirm)

**Found in the sibling tool, Floorform** (`~/Documents/GitHub/floorform`, branch `main`):
- the building: `examples/SEDIMENT.floorform.json` (0.76 MB), "SEDIMENT · 110 E High St, Oxford OH (Form Generator design,
  13 Dec 2026)": 13 levels, 2,519 walls, 2,957 furniture pieces, 300 doors and windows, 4 stairs, 2 lifts, an atrium
  through Levels 3 to 13, 1.8 m terraces past the glass on every hotel floor, a column grid, 18 two-storey arches;
- what broke and what it taught: `docs/research/sediment-rebuild-notes.md` (SED-01 to SED-25, ranked);
- the rules the owner corrected: Floorform's `CHANGELOG.md` and `src/rules/` (`fixtures`, `lifts`, `rooms`, `stairruns`,
  `stairs`, `structure`, `terrace`). Among them: **rooms keep their ceiling** (an atrium opening may hang over a corridor
  or lounge, never over a room with a bed or a toilet); a column stack is one post through consecutive floors, and may
  touch the back of furniture but not overlap it; every bathroom has a door; toilet centre 15 in from a shower (18 in
  better); a 3 ft passage at room entries; roll-in showers; accessible rooms picked among those that already work;
  run-by-run stairs, with 3 or 4 flights where a storey is too tall; lifts placed like doors, with stretcher and fire
  service checks.

**This changes the plan.** Floorform has already built much of what phases 3 and 5 list: lifts, open-to-below
(atriums with guards), stairs run by run, columns through levels, an import with a report, and the big-building speed
fixes. Stroom's 3D also has Floorform's SED-05 problem: it rebuilds the whole scene on every recompute (14 ms on one
level today). Question 2 of the three: **port Floorform's rules and fixes into Stroom's op model rather than write them
again**, rule by rule with tests. Whether the two tools merge is the owner's call (below).

Benchmark in Stroom: import `SEDIMENT.floorform.json` through a converter that reports what came in and what had no
place (Floorform's SED-14 lesson), then score it against every corrected rule. Oxford, Ohio is in **Butler County**,
outside today's four counties, so the site needs Butler parcels (or OSM with no lot line until then).

Features Stroom lacks for it, in order: typed rooms and R-1 (3); lifts, voids with guards and the ceiling rule (3);
IBC stairs, exits and run-by-run flights (3, 5); typical floors (5); columns and grids, including a base grid and a
tower grid (5); 3D merged per material and rebuilt only on change (5, early); IndexedDB saving for a building near
1 MB (5); the import (5); arched, multi-level openings and arrays along an edge (later); the axon to present it (2, 4).

### b. Cary Community Recreation and Sports Center (Sasaki with RATIO, invited competition entry; internal only)

From public material (Sasaki's project page): 284,200 sf; **12 basketball courts**; an event hall of about 100,000 sf
that converts to a **4,000-seat arena**; a wellness centre on the south side with a **jogging track**, fitness studios,
a restaurant, a teaching kitchen and childcare; a **green roof** with an **oculus and a spiral stair**; a lift-and-drop
massing on a curved site by a highway interchange, at South Hills Mall. The Town chose another
team (Populous, a smaller scheme), so this is an unbuilt entry. It's a test of whether Stroom can tell its story:
courts as space, a track as a ring around a void, an arena that changes use.

Kept internal and credited: the benchmark files live outside the public site (`build_site.py` ships no `docs/`, and
the repo is private; a folder outside the repo is safer still), carry "After Sasaki / RATIO, competition entry, not Stroom's work" on every image,
use no Sasaki branding, and redraw no diagrams from their images. Only program numbers are used.

Missing features, ordered: courts as assets with run-off and clear height (3, 6); multi-story volumes (a court or arena
spanning levels, i.e. voids) (3); a mezzanine track as a level with a void (3); fixed seating and its occupant load
(IBC 1004.6, recalled); long spans with a column grid (5); a spiral stair (5); roofs as elements (green roof; an oculus
as a void in the roof) (later); (only if we used the real site) Wake County parcels, since Cary is outside today's four counties (Wake is recalled to publish
ArcGIS REST, to check); and a program-area scoreboard against the brief.

---

## Proposed `docs/reuse.md` entries (added once agreed)

| Need | Decision |
|---|---|
| NPR lines | Use three's `LineSegments2` / `LineMaterial` (MIT, vendored three). Our own edge classifier. Considered Sobel post (soft), `OutlineEffect` (soft) |
| Vector export | Later: gkjohnson `three-edge-projection` (MIT) |
| Hatches | Draw our own. `acad.pat` is Autodesk's; QCAD/LibreCAD patterns are GPL |
| Neighbour buildings | Considered Overture Maps buildings as static PMTiles (check licence and heights) to drop Overpass |
| Desktop | Tauri and Electron considered, **deferred**: same JS, no speed gain; PWA first |
| Geometry in WASM | clipper2-wasm considered; no need yet (recompute is 4 ms) |
| Furniture models | Maker models: link only (no redistribution grant found). CC0 packs may ship |
| Lifts, voids, run stairs, columns, big-building 3D | Floorform as **reference only** (owner, 18 Dec): no merge, no port; built fresh in Stroom |

## Questions for the owner

1. The hotel: I found SEDIMENT in Floorform (110 E High St, Oxford OH). Is that the building, and is Floorform's `src/rules/` the full set of your corrections? Port Floorform's rules and fixes into Stroom, or merge the two tools?
2. What feels slow: loading a lot, drawing, panning, 3D or the map? And in which browser?
3. Phase 1 speed then phase 2 axon, or the axon first?
4. Entourage: people and cars drawn and labelled "illustrative", trees only from real data. OK?
5. The look: lean "line" (reference 2), "material" (reference 1), or a style switch with both (recommended, line first)?

## How to make it better

Make the benchmarks executable. Each benchmark becomes a brief file (program areas, counts, rules) plus a scorer that
runs in the browser tests and prints "Cary: 7 of 12 courts fit with run-off, track missing, 61% of program placed". Then
every release shows how much closer Stroom got to telling a real building's story, as a number on the updates page.
