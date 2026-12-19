# Stroom: benchmark-driven development (plan v2, 18 Dec 2026)

Status: **plan for the owner to agree, nothing built.** It replaces the phase order in `next-phase.md`; that file keeps
the detail by topic (axon, speed, typed spaces, assets, benchmarks) and the research in `docs/plan/research/`.

The brief in one line: Stroom proves itself by modelling two real-scale buildings **through its ordinary tools**, and
every gap they expose becomes a general capability, designed through the 9-step interaction protocol and held by a
regression test.

---

## 1. The audit: what the evidence says (no rewrite needed)

| Finding | Evidence | What it means |
|---|---|---|
| **The model is already the single authority** | state = replay of ops on branches, per-level compartments (`history.js`, `levels.js`); slabs and stairwells are derived, never drawn | plans, sections, axons and quantities can all be pure views of it. Keep it |
| **The entity system is ad hoc** | 24 bespoke op types (`addWall`, `setDoor`, `addStair`, …) in `model.js`; each new kind needs its own add/set/del, panel, hit test and 3D code | the main structural debt. Fix with a registry, not a rewrite (section 3) |
| **One file everyone would touch** | `src/app.js` is 1,793 lines (28% of the 6,522 in `src/`): tools, panels, levels, site, 3D glue | parallel agents would collide here. Split it first |
| **Storage repeats Floorform's SED-08** | `recompute()` calls `hist.save(project)`: the whole project to `localStorage` on every recompute | fine at a house, breaks at SEDIMENT (Floorform measured 0.8 MB; the cap is about 5 MB) |
| **3D repeats Floorform's SED-05** | `renderAll()` rebuilds the whole 3D scene on every recompute (14 ms on one level) | will not hold 13 levels and 3,000 furniture pieces |
| **Site loading is the felt slowness** | first lookup 12.5 s, of which Overpass 10.3 s; repeats 0.19 s; page recompute 4 ms | a network fix, not a desktop app |
| **Tests are good but inject fixtures** | 62 browser tests with a real pointer and keys; 8 call `__rg.commit` to set up data | for benchmarks, fixtures through ops are a bypass. Benchmarks must be pure input |
| **The owner's own tool already solved part of this** | Floorform rebuilt SEDIMENT: lifts, open-to-below, run-by-run stairs, column stacks, an import report, the speed fixes, and the owner's corrected rules (`floorform/src/rules/`) | **reference only** (owner, 18 Dec): no merge, no port. Its SEDIMENT file is the reference to model against; every rule is rebuilt fresh in Stroom, with its source |

Wholesale rewrite: **not justified.** The op log, compartments, inference engine, analysis and tests are sound. The debt is
local: the entity registry, `app.js`, storage and 3D rebuilds. Each has a contained fix.

---

## 2. How each constraint is solved, and where we can do better

| Constraint | The ordinary answer | Doing better |
|---|---|---|
| Benchmarks through ordinary tools only | model by hand, screenshot at the end | **benchmarks are executable workflow scripts**: Playwright drives only the pointer and the keyboard. A check fails any benchmark script that calls `commit()` or writes state. The scripts measure the usability rubric themselves (section 5) |
| One authoritative model for plans, sections, axons, quantities | draw each view | **every view is a pure function of the state.** Consistency tests: the area schedule equals the sum of room polygons; the section cut equals the plan cut; a wall moved in plan moves in the axon. A view never stores geometry |
| Typology-independent entities | building-type modes | an **element registry** where a hotel and a sports centre are the same kinds with different data (section 3) |
| Atriums, courtyards, mezzanines, multilevel spaces | a special tool for each | **two verbs and rules**: *Open to below* (a void through slabs) and *Partial level*. The engine **recognises** what you made: atrium, courtyard, double height, mezzanine, shaft. You never pick "atrium" from a menu; you shape space and Stroom names it, with the code check that follows |
| General geometry operations | fix what the benchmark needs | a short list of verbs that cover many buildings: *Repeat along*, *Offset*, *Open to below*, *Partial level*, *Typical floor*, *Grid*, *Align to edge*, *Boolean* (Clipper2, vendored). Each is a persistent **relation** in the op log, so it stays editable |
| Grasshopper's flexibility without a node editor | scripts | **relations as data**: "repeat this door every 12 ft along this corridor", "this level is typical of Level 4", "this column stack follows grid B". Each is a visible, editable chip on the element, so you change the rule rather than the copies. A node view can come later over the same relations |
| Professional asset libraries | download makers' models | **records, not meshes** (no maker allows redistribution): size, clearances with sources, licence, a parametric stand-in drawn by Stroom; courts from the rule books |
| Exploded axon quality | a nicer renderer | **the same line classes for screen, PNG and SVG**: cut, silhouette and detail weights from one edge classifier; "Line" preset first (closest to Stroom's grey), "Material" second |
| Measured bottlenecks | guess | done: network 85%, plus the two scale faults above. A performance agent keeps a **budget file** (`docs/spec/budgets.md`): site 3 s, recompute 16 ms at SEDIMENT scale, 3D rebuild 100 ms per changed level. Tests fail past budget |
| Local-first desktop, browser collaboration kept | wrap the app in Electron | **separate the data from the shell.** Local-first is a data property: the op log lives on the device (OPFS or IndexedDB, plus real files) and syncs ops to the server; compartments are already the merge unit. A Tauri shell then adds what Safari lacks (real file save: Safari has no File System Access API) and a local site cache, with the same build as the web. Shell decided by a 2-day spike, not before |

---

## 3. The element registry (the typology-independent entity system)

Every kind registers one record. The kinds that exist (wall, door, window, furniture, stair, site) move into it first, as
they are, so nothing changes for the user; new kinds (lift, shaft, void, column, grid, slab edge, partial level,
space tag, annotation, asset) are added only through it.

```
register({
  kind: 'lift',
  schema: { … },                       // parameters with units, defaults, limits
  host: 'wall' | 'level' | 'slab' | null,
  spans: 'levels',                     // vertical elements declare bottom and top level
  ops: generic add / set / del / move by kind; the 24 old op names stay as aliases (old files keep opening)
  derive(state) → geometry,            // plan rings, prisms, holes it cuts in slabs
  handles(el) → [grips],               // direct manipulation: what can be dragged, with which inference
  panel: { essential: […], advanced: […] },   // progressive disclosure
  rules: [ids],                        // checks attach by kind and property, never by building type
  views: { plan, section, axon, schedule }
})
```

**Spaces and volumes.** A space is what the flood fill finds on a level, with a type that the owner sets or that
contents infer. A **volume** is spaces joined through voids across levels. The rules read volumes, which is how Stroom
tells these apart:

| You make | Stroom recognises | Then checks (recalled, to verify) |
|---|---|---|
| a void through 2+ slabs, occupied floors around it, roofed | atrium | IBC 404, and the owner's rule from SEDIMENT: never over a room with a bed or a toilet |
| a void open to the sky, enclosed by the building | courtyard | light, egress, guards |
| a void through 1 slab | double-height space | IBC 712 exception |
| a partial level inside a volume | mezzanine | area ≤ ⅓ of the room below (IBC 505), egress |
| an enclosed void with no floors opening on it | shaft | rating by stories (IBC 713) |
| a court asset in a space | court | run-off, clear height from the volume |

Occupancy (R-1, A-3, A-4, B…) is derived from space types by a table. Occupant load uses IBC Table 1004.5, the one
table read so far.

---

## 4. Phases (each gated by a benchmark score, not by a feature list)

**Owner's decisions (18 Dec):** SEDIMENT's drawings and model come from Floorform, as a reference only. The tools are not
merged and nothing is ported: rules are built fresh in Stroom, each with its source. The recreation centre goes on
**another site**: it reaches for similar ideas (the waves, the facade) and builds a system for each process. And
**try and fail first**: model both buildings with today's Stroom before building anything, and let the failures pick
the work.

| Phase | Days | What | Output |
|---|---|---|---|
| **F · Try and fail** | 2–3 | model SEDIMENT (one typical floor, then the core, atrium, terraces and waves) and the rec centre (massing, courts, track, facade) **by hand in today's Stroom**, on screen, against Floorform's file and the Cary-scale programme. Every point where it fails or fights back gets a deficiency card (intention, what stopped it, clicks and time wasted) | a ranked failure list with evidence; screenshots of where each attempt stopped; a baseline score. This also decides the open question below |


| Phase | Weeks | What | Gate |
|---|---|---|---|
| **0 · Foundations** | ~1 wk | consolidate specs into `docs/spec/` (editor spec, acceptance tests, Floorform's SED notes and rules, this registry); freeze the interfaces (section 6); split `app.js` into tool modules with no behaviour change; save only on change, 3D rebuilt per changed level; the benchmark harness and its no-bypass check; the fast site fix (v0.11) | all 62 tests pass; harness reports a **baseline score** for SEDIMENT L4 and the Cary brief |
| **1 · Registry, spaces, vertical elements** | 2–3 | registry with existing kinds migrated; space types and occupancy; lift, shaft, void (*Open to below*); volume recognition; rules written fresh with sources (not ported) | SEDIMENT: one typical hotel floor with core, lifts, stairs and the atrium edge, modelled by script |
| **2 · General geometry verbs** | 2 | *Typical floor*, *Partial level*, *Repeat along*, *Grid* + columns through levels, slab edges past the walls (terraces), furniture at any angle, commercial doors | SEDIMENT: the whole tower, every level editable; Cary: massing with courts, track mezzanine, arena volume |
| **3 · Views from one model** | 2 | section view; axon "Line" preset (explode by level, caps on every level, line classes, white context); schedules (rooms, areas, counts by type); PNG and SVG | consistency tests pass; owner judges the axons against the references |
| **4 · Assets** | 1–2 | registry kind `asset`; record schema; gate script; office, fitness, hotel, courts; batch agent with human licence sign-off | Cary furnished and checked; SEDIMENT rooms pass the owner's corrected rules |
| **5 · Local-first and the shell** | 1–2 | ops in OPFS/IndexedDB plus real files; op sync to the server per compartment; Tauri spike (WKWebView render check, local sitekit) and a decision | a project edited offline merges cleanly; decision recorded in `docs/reuse.md` |

Each phase ends with a release in `CHANGELOG.md` and the benchmark scores on it.

---

## 5. The interaction protocol, made enforceable

- **A deficiency card per gap**, `docs/deficiencies/D-nnn.md`, with the 9 steps as headings (intention, deficiency,
  general solution, precedents, a simpler way, controls, advanced access, workflow test, regression test). A gap is
  closed only when its card links a passing test.
- **The harness measures the rubric.** Every benchmark workflow logs clicks, key presses, mode switches (`ui.state`
  changes the user didn't ask for), time, whether a preview was on screen before each commit (predictability), and
  whether Esc and undo restore the state exactly (recovery). Discoverability is measured by a **cold agent**: a fresh
  agent given only the screen and the goal ("put a lift beside the stair"), with no docs. Its number of attempts goes
  into the score.
- **Scores per workflow**, weighted as the owner's rubric (discoverability 20, cognitive load 20, precision 20, freedom
  15, efficiency 15, recovery 10), written into `results.json` on every run so a regression shows up as a number.
- **Progressive disclosure is a registry field**: every kind declares its essential controls (handles plus 2–4 fields)
  and its advanced ones (relations, rules, overrides, typed values). Simple tasks see only the first.

---

## 6. Agents: interfaces first, lanes after

Phase 0 freezes these in `docs/spec/interfaces.md`: the registry record, the generic op schema, the view API
(`view(state, opts) → drawing`), the rule API (`rule(volume|space|element) → findings with source and status`), the
asset record, and the harness API. Then lanes run in their own git worktrees and own disjoint files:

| Lane | Owns | Never touches |
|---|---|---|
| Geometry | `walls.js`, `levels.js`, `prisms.js`, new `geom/` | UI, rules |
| Interaction | `edit.js`, `infer.js`, the tool modules split from `app.js` | geometry internals |
| Semantics | `analyze.js`, `rules.js`, new `spaces.js`, `volumes.js` | rendering |
| Rendering | `view3d.js`, `render.js`, `style.js`, new `axon/` | model |
| Assets | `catalog.js`, `assets/`, `tools/asset_gate.py` | engine |
| Performance | budgets and profiles only; proposes changes to the owning lane | owns no source |
| Testing | `tests/`, benchmark scripts, the cold-agent runs; **evaluates every lane's branch independently before it merges** | implementation |

One integrator merges a lane only after the testing lane's evaluation passes, all 62 old tests still pass, and the
budgets hold. Research agents stay read-only.

---

## The waves and the facade: systems, not generators

SEDIMENT's waves (the bloom: slab edges that swell and recede level by level, 1.8 m terraces, leaning columns) and a
rhythmic facade are signature elements, so the owner models them: no slider makes a wave. What Stroom builds is the
**tools that make modelling them fast and keep them editable**:
- **A slab edge you draw and shape** with curves and grips (the terrace past the glass), with the guard derived on its edge.
- **"Follow, with a change"**: a level's slab edge relates to the one below (offset by a value you type, or reshaped by
  hand at a few points). Edit one level and the related ones update; break the link per level when you want.
- **Repeat along an edge**: mullions, fins, columns and doors along a curve at a spacing, kept as one editable set.
- **Columns that follow two levels' edges** (the leaning columns), checked for whether they land on something.
- On the rec centre, the same tools carry the lift-and-drop massing and the roof (a roof is its own shape with voids:
  oculus, skylights).

Which of these comes first is decided by phase F's failures, not by this list.

## The rec-centre site: matching Cary's odd geometry

Cary's site is one quadrant of a cloverleaf. The outer ramp wraps it in one long convex curve (that ramp turns about
75° in OpenStreetMap), with a highway face on the curve and a town face (mall, streets) opposite. We scanned every
10 to 70 acre parcel in the four counties (about 20,000) for a smooth convex edge that runs beside a ramp: 74 matched.

![Candidates at one scale](shots/rec-centre-sites.png)

| | Lot | Curve | Fit |
|---|---|---|---|
| **A** | **3876 Stelzer Rd, Columbus** (Franklin 520-105164), 36.9 ac | 86°, ~880 ft radius | my suggestion: county class "commercial vacant land", no buildings in OSM, beside I-270 and Easton Town Center (the mall), curve at the south-east as at Cary, FEMA zone X at its middle |
| C | Cypresswood, Cypress, Houston (Harris 1298040010004), 20.4 ac | 96°, ~760 ft | **chosen by the owner**: closest pure geometry (a corner between two highways), class C2 vacant, no mall, tighter |
| B | 3349 Olentangy River Rd, Columbus | 98° | ruled out: Union Cemetery |
| D | 16799 Cicero Ave, Oak Forest | 91° | ruled out: a large building is on it |

Differences to know about A: it is an L, not a fan, and its curve joins one highway to a city street, not two highways.
Not checked: zoning, ownership, easements, wetlands, slope, or what was built since the map data.

**Already a failure for phase F:** Stroom's lookup stops at 250 m around a lot (`MAX_R`) and the app asks for 120 m, so
on 37 acres it returned 1 building and 2 parcels: no mall, little highway. It took 11.3 s.

## 7. What I need from the owner

Answered 18 Dec: SEDIMENT comes from Floorform (reference only); no merge, no port; another site for the rec centre;
try and fail first. Still open:
1. ~~"Fresh and clean"~~ **Answered 18 Dec: inside today's Stroom.** Fresh rules and systems on its op model; no new
   codebase. Phase F's failures still get recorded against the core, so a core fault is fixed in place, with evidence.
2. ~~The rec-centre site~~ **Answered 18 Dec: the Houston lot** (Cypresswood, Harris 1298040010004). Phase F run 1 is in
   `docs/deficiencies/README.md`.
3. **Phase 0 (after F).** It touches `app.js` (a split with no behaviour change), so it goes first and alone; the lanes
   start after.

## How to make it better

Publish each benchmark score on the updates page as a small table per release ("SEDIMENT: 61% of program modelled,
rubric 3.4/5, 212 clicks for a typical floor"). Progress becomes visible to anyone, and a release that makes a
workflow slower or harder shows up as a falling number.
