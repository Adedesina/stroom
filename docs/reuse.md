# Reuse ledger

Rule: if an existing repo or library already does the job, use it. Every decision is logged here.

| Need | Decision | Why |
|---|---|---|
| 3D cutaway | **Used Three.js** (vendored, MIT, same copy as Floorform) | Mature, no build step needed. |
| Orbit camera | **Used Three.js OrbitControls** | Ships with Three.js. |
| Pathfinding for the walking body | Considered `pathfinding.js` (MIT). **Not used yet.** | We need reach to every target at once, not one A* path. A single flood from the entry over a grid that is already in memory does that in about 20 lines. Revisit for multi-stop routes in the day-in-the-life simulation. |
| Room detection (planar faces) | Considered `polygon-clipping` and Clipper2. **Not used yet.** | On an orthogonal 6-inch grid, flood fill finds rooms exactly. **Adopt Clipper2 or polygon-clipping when walls can be angled (v0.3).** |
| Branching, merging, history | Considered **Automerge** (MIT; fork, merge and history built in). **Planned for v0.3.** | v0.1 is single-user, and a plain op log is ours, simple and readable. Automerge earns its place with real multi-user merge, so we switch then rather than write our own merge. |
| Floor-plan editors | Looked at `react-planner` (MIT) and `blueprint3d` (MIT). **Not used.** | Both are wall-drawing tools without rooms that know their rules, a walking body, or history. Our core is the analysis, not the drawing. |
| Slabs and levels (v0.8) | **Used Clipper2** (already vendored) for the slab outlines: a union of the wall solids, then the outer rings. Considered a BIM kernel (IfcOpenShell, That Open Engine). **Not used.** | A slab here is derived, never drawn: union of footprints. Clipper2 already solves the walls, so the slab comes from the same exact geometry in a few lines. A BIM kernel earns its place when we export IFC. |
| Map for choosing a lot (v0.9) | Considered **Leaflet** (BSD-2) and MapLibre GL (BSD-3). **Not used yet.** Tiles: **OpenStreetMap standard tiles**, fetched through our own `/api/tile` (the page's security policy allows only our own origin) with an identifying User-Agent, a week of caching, and the attribution on the map, as the OSM tile usage policy asks. | The picker needs a slippy map plus our own parcel layer on a canvas, about 400 lines with pan, wheel and pinch. Leaflet would add a second rendering model and a stylesheet for that. If traffic grows past light use, the OSM policy asks us to move to a commercial tile provider or our own tiles; switch to Leaflet or MapLibre then. |
| Parcels outside Ohio (v0.9) | **Used the counties' own public ArcGIS REST services** (Cook County, Harris County), the same way as Franklin and Hamilton: one shared query helper (`sitekit/sources/arcgis.py`) with paging. Considered a national parcel aggregator (Regrid, ReportAll). **Not used.** | The county services are free, public and the source of record. The aggregators are paid for bulk use. Each county costs one small adapter file. Owner and mailing fields are never requested. |
| Construction axes and their inference (v0.9) | **Our own** (`src/axes.js`, in `src/infer.js`). Looked at how SketchUp (axes tool, inference along edges), Rhino (CPlanes) and Revit (rotated grids, "Rotate True North" kept apart from Project North) do it. | No library exists for this: it is a few vectors in the inference engine we already own. The design follows Revit's split: the axes are a drawing preference, north and the site are data. |
| Real parcels and setbacks | Planned: **turf.js** for buffers and offsets, and county GIS for parcels. | For the site zoom level (v0.4). |

- **SunCalc 1.9.0** (BSD-2, vendored): sun position and sunrise/sunset. Used by the sun lens and the wake-up check.
