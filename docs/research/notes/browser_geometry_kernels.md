# Browser geometry kernels for Stroom (22 December 2026)

**[M]** = measured here today. **[U]** = unverified. The rest comes from the linked source, read directly or through a page summary. Licence notes are not legal advice.

## Which kernel should Stroom use?

### Takeaway
Keep **Manifold** as the main kernel, with Stroom's own loft/sweep, Clipper2 and web-ifc as helpers. Hold **occt-wasm** (OpenCascade) in reserve for true fillets and STEP. **Fix first: the live site blocks all WebAssembly, so Manifold does not run there today.**

### Cited Findings
- **Live fault [M].** On `https://stroom.astudios.dev/app/`, `csg.js` reports `READY = false`, and compiling `web-ifc.wasm` throws a Content Security Policy error. The header says `script-src 'self'`; `origin/main:vercel.json` has the same line.
- WebAssembly is blocked when `script-src` lacks `'wasm-unsafe-eval'`. That keyword does not permit JavaScript `eval` — [MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src)
- Manifold on an Apple M1, in the app's Chromium browser pane, using Stroom's vendored 4.0.0 file **[M]**. Synthetic building: 15 storeys, 600 straight walls, 1,200 rectangular openings.

| Task (median) | Main thread | Worker |
|---|---|---|
| Load | 14-17 ms | 14-18 ms |
| Rebuild one wall with 2 openings | 0.2-0.3 ms | 0.8-1.1 ms |
| Rebuild all 600 walls | 95-97 ms | 530-615 ms |
| Join one storey (40 walls) | 8 ms | 24 ms |
| Join all 600 walls | 270 ms | 1,271 ms |

- Each distinct test wall matched its hand-calculated volume within 1e-6 m³ **[M]**.

### Inferences
- **Live drag:** rebuild only the touched elements each frame. Join one storey when the drag pauses. Never join the whole building per frame.
- One design-graph element, one solid, one IFC product keeps BIM data simple.
- The mesh is a disposable result. The JSON keeps true lines, arcs, profiles and paths, so an exact kernel can rebuild it later.
- **Runtime fallback:** Stroom's own plane cutter (`src/loft.js`) if WASM fails, with a visible message.
- **Capability fallback:** occt-wasm, loaded only on request.

### Gaps
- Why the worker was 3-6 times slower is unknown. The hidden browser pane may have been throttled. Retest in a normal window.
- No curves, wall joins, rendering or real Stroom data were timed.

### Time-boxed trial (2 days)
1. **Hour 1:** add `'wasm-unsafe-eval'` to a preview deployment. Confirm `READY` is true and an IFC file exports. Add a deployed-site check for this.
2. **Day 1, Manifold:** one real 15-storey Stroom model, in a worker. Include curved walls, a swept cornice, a lofted flare, a split and a deliberately bad outline. *Pass:* 95% of drag updates under 16 ms; every result closed; every triangle traceable to an element and source face; volume within 0.1% of the hand calculation.
3. **Day 2, occt-wasm:** rebuild 20 elements from the same JSON, fillet 10 edges, write STEP. *Pass:* loads under 3 s on a normal connection; at least 9 of 10 fillets work; face history maps to Stroom IDs; volumes agree with Manifold within tessellation error.
4. **Decision:** if day 1 passes, Manifold stays. Add occt-wasm only if day 2 passes *and* a real user needs 3D fillets or STEP. If day 1 fails on robustness, test ifc-lite's exact mesh kernel next.

## How do the candidates compare?

### Takeaway
No small, permissively licensed browser library does the whole list. Manifold is robust and small but has only flat triangles. OpenCascade does nearly everything but is about 20 times larger when compressed.

### Cited Findings
Versions, licences and dates: npm registry. Sizes: jsDelivr listings, uncompressed unless stated.

| Candidate | Licence | Latest | Main file | Geometry |
|---|---|---|---|---|
| [manifold-3d](https://www.npmjs.com/package/manifold-3d) | Apache-2.0 | 4.0.0, 9 Dec 2026 | 0.60 MB | Mesh |
| [occt-wasm](https://www.npmjs.com/package/occt-wasm) | MIT/Apache wrapper; LGPL-2.1 + OCCT exception wasm | 5.28.0, 15 Dec 2026 | 21.5 MB (~4.5 MB brotli) | Exact |
| [replicad](https://www.npmjs.com/package/replicad) + [its kernel](https://www.npmjs.com/package/replicad-opencascadejs) | MIT + LGPL-2.1 | 1.2.2, 9 Dec 2026 | 22.9 MB | Exact |
| [opencascade.js](https://www.npmjs.com/package/opencascade.js) | LGPL-2.1 | 1.1.1, 2020; beta, 2023 | 50.3 MB (beta) | Exact |
| [occt-import-js](https://www.npmjs.com/package/occt-import-js) | LGPL-2.1 | 0.0.23, Dec 2024 | 7.6 MB | Import only |
| [brepkit-wasm](https://www.npmjs.com/package/brepkit-wasm) | AGPL-3.0 or commercial | 4.12.12, 21 Dec 2026 | 14.2 MB | Exact, mesh fallback |
| [opengeometry](https://www.npmjs.com/package/opengeometry) | MPL-2.0 | 3.1.0, 9 Dec 2026 | 3.0 MB | Exact |
| [three-bvh-csg](https://www.npmjs.com/package/three-bvh-csg) | MIT | 0.0.19, 24 Nov 2026 | 0.16 MB | Mesh |
| [rhino3dm](https://www.npmjs.com/package/rhino3dm) | MIT | 9.2.0, 9 Dec 2026 | 3.7 MB | NURBS data |
| [verb-nurbs](https://www.npmjs.com/package/verb-nurbs) | MIT | 3.0.3, Apr 2025 | 0.29 MB | NURBS |
| [@jscad/modeling](https://www.npmjs.com/package/@jscad/modeling) | MIT | 2.13.0, Feb 2026 | 0.25 MB | Polygons |
| [truck](https://github.com/ricosjp/truck) | Apache-2.0 | shapeops 0.4.0, Sep 2024 | No npm package found | Exact |
| [web-ifc](https://www.npmjs.com/package/web-ifc) | MPL-2.0 | 0.0.81, 23 Nov 2026 | 1.7 MB + 6.1 MB js | IFC to mesh |
| [@ifc-lite/wasm](https://www.npmjs.com/package/@ifc-lite/wasm) | MPL-2.0 | 17.1.0, Dec 2026 | 5.2 MB | Exact-arithmetic mesh |
| [clipper2-wasm](https://www.npmjs.com/package/clipper2-wasm) / [clipper2-ts](https://www.npmjs.com/package/clipper2-ts) | BSL-1.0 | 0.4.0, May / 3.0.1, 17 Dec 2026 | 0.21 / 0.12 MB | 2D |

**Operations, robustness and face tracking**
- **Manifold:** extrude, revolve, booleans, split, trim, slice, 2D offset, hull. No sweep, loft or fillet call — [type file](https://cdn.jsdelivr.net/npm/manifold-3d@4.0.0/manifold-encapsulated-types.d.ts). It states "guaranteed manifold output", and its IDs track which input object or face a surface came from — [README](https://github.com/elalish/manifold). In 4.0 those IDs became opt-in — [release notes](https://github.com/elalish/manifold/releases/tag/v4.0.0). The published WASM is single-threaded.
- **occt-wasm:** extrude, revolve, sweep, loft, booleans, split, offset, shell, fillet; face history for most of them; STEP in and out — [type file](https://cdn.jsdelivr.net/npm/occt-wasm@5.28.0/dist/index.d.ts). It ships a worker class. Some edges cannot be filleted. Needs Chrome 114+, Safari 17.2+ or Firefox 121+ — [README](https://github.com/andymai/occt-wasm)
- Its loader contains `new Function` ([file](https://cdn.jsdelivr.net/npm/occt-wasm@5.28.0/dist/occt-wasm.js)), as do replicad's and clipper2-wasm's. `'wasm-unsafe-eval'` alone therefore probably won't be enough [U, not run].
- **brepkit:** claims the full list and STEP. Hard booleans fall back to meshes that are "not guaranteed watertight"; face tracking is beta — [README](https://github.com/andymai/brepkit)
- **OpenGeometry:** extrude, sweep, revolve, shell, booleans, STEP. Its README says no lofts, fillets or splines — [README](https://github.com/OpenGeometry-io/OpenGeometry)
- **three-bvh-csg:** booleans only. Calls itself experimental, warns that output may not be watertight, and points to Manifold. Worker support is still on its wanted list — [README](https://github.com/gkjohnson/three-bvh-csg)
- **rhino3dm cannot, client-side:** the 9.2 [type file](https://cdn.jsdelivr.net/npm/rhino3dm@9.2.0/rhino3dm.d.ts) shows no solid boolean, loft, fillet, solid split or offset call. Its intersections cover only simple shapes (lines, arcs, circles, spheres, cylinders, boxes). It does read and write `.3dm`, and extrudes a face along a curve. The README calls 9.2 a beta although npm serves it as `latest` — [README](https://github.com/mcneel/rhino3dm)
- **Rhino.Compute** supplies the missing operations from a server, at $0.10 per core per hour of uptime — [McNeel](https://developer.rhino3d.com/guides/compute/core-hour-billing/)
- **verb:** NURBS curves and surfaces, tessellation and intersection; its README claims no solid booleans — [README](https://github.com/pboyer/verb)
- **JSCAD:** extrude, revolve, slice-based loft, booleans and 2D offset; no fillet folder — [file listing](https://data.jsdelivr.com/v1/packages/npm/@jscad/modeling@2.13.0?structure=flat)
- **truck:** a user reports a boolean panic and a hang that are fixed only on `master` — [issue 135](https://github.com/ricosjp/truck/issues/135). Coincident faces are also an open issue — [issue 114](https://github.com/ricosjp/truck/issues/114)
- **That Open:** web-ifc reads and writes IFC; [fragments](https://www.npmjs.com/package/@thatopen/fragments) (MIT, 3.6.2) displays BIM data. [Clay](https://github.com/ThatOpen/engine_clay), its authoring library, was last pushed in October 2024.
- **CGAL:** most algorithms are GPL, with paid licences available — [CGAL](https://doc.cgal.org/6.1/Manual/license.html). I found no maintained npm build.
- **solidcore** (Rust, Apache-2.0, from NVIDIA's SMLib) targets WASM but is experimental 0.0.x — [README](https://github.com/tangency-labs/solidcore)

**Speed evidence from others**
- brepkit's own benchmark puts OpenCascade WASM at 64.9 ms for ten box-cylinder cuts and 30.3 ms for a 16-hole part — [README](https://github.com/andymai/brepkit). The same author maintains occt-wasm. Hardware differs from mine.

### Inferences
- **MIT, Apache, BSL:** fine in closed or open products; keep the notices.
- **MPL-2.0:** fine in a closed product; publish changes to the MPL files themselves.
- **LGPL (OpenCascade):** workable if the wasm stays a separate, replaceable file with licence texts and source location. occt-wasm's README describes this route.
- **GPL/AGPL (most of CGAL, brepkit 3+):** avoid in a closed product without a paid licence.
- **STEP and IFC:** Manifold exports neither. Keep writing IFC from the design graph: extrusions as swept solids, only complex shapes as faceted B-reps.
- **No bundler:** Manifold, web-ifc and three-bvh-csg suit plain ES modules. Clipper2 should stay the JavaScript version.

### Gaps
- No like-for-like Manifold/OpenCascade benchmark was found or run.

## What do browser BIM and CAD tools use?

### Takeaway
Approaches vary from server-side Parasolid to browser mesh booleans. Several vendors do not name their kernel.

### Cited Findings
- **Onshape:** Parasolid runs on its servers; the browser gets triangles, not precise models — [Onshape](https://www.onshape.com/en/blog/how-does-onshape-really-work)
- **Arcol:** listed as a Manifold user — [Manifold README](https://github.com/elalish/manifold). It has a live, editable history with lofts, sweeps and booleans. A reviewer found geometry fairly simple; detailed modelling, drawings and Safari support were missing — [AEC Magazine](https://aecmag.com/bim/arcol-unleashed-bim-2-0/)
- **Motif:** "an accurate BRep geometry kernel" with a cloud back end; imported meshes sit beside it "without forced conversion". Object coverage is incomplete — [AEC Magazine](https://aecmag.com/bim/inside-motif-the-agent-native-bim-platform/)
- **Qonic:** direct push/pull modelling on an undisclosed lightweight kernel — [AEC Magazine](https://aecmag.com/featured/qonic-accurate-bim/)
- **Hypar:** open Elements library with a minimal B-rep kernel, best on flat faces with holes — [GitHub](https://github.com/hypar-io/Elements)
- **Snaptrude:** kernel not found. Its v1.0 notes list imported curved walls as non-editable; this may be outdated — [release notes](https://snaptrude.com/product-releases/v1-0)
- **Forma:** kernel not found; large meshes can slow design mode — [Autodesk forum](https://forums.autodesk.com/t5/forma-forum/faq-what-is-the-allowed-amount-of-detail-for-revit-files-quot/m-p/11872278)
- **Pascal:** uses three-bvh-csg and rebuilds only changed ("dirty") items — [architecture](https://github.com/pascalorg/editor/blob/main/docs/architecture.md). A user reported door and window cuts leaving slivers or no hole; now closed — [issue 188](https://github.com/pascalorg/editor/issues/188)

### Inferences
- Recurring complaints: limited complex form and incomplete object coverage. Fillets did not come up.

### Gaps
- Most criticism is from reviewers; I found little independent user feedback.

## How should failures be handled and geometry tested?

### Takeaway
Check every result and keep the last good one. Test with known volumes, random edits, saved hard cases and a second kernel.

### Cited Findings
- occt-wasm returns typed errors and lists failed fillet edges. After running out of memory, the kernel must be recreated. Error codes are lost across its worker boundary — [README](https://github.com/andymai/occt-wasm)
- Manifold fuzzes random transformed cube unions and cuts with a 10-second timeout — [test](https://github.com/elalish/manifold/blob/master/test/manifold_fuzz.cpp)
- ifc-lite replaced Manifold with its own exact kernel, partly to drop a C++ toolchain. It checked volumes against Manifold and compares results across processors — [OSArch](https://osarch.org/2026/06/12/ifc-lite-exact-csg-kernel/)
- Commonplace, a new exact TypeScript kernel (v0.1, Apache-2.0, slow, no IFC), runs about 40 invariants per edit, 1,269 OpenCascade boolean cases and nightly fuzzing — [AEC Magazine](https://aecmag.com/cad/the-one-man-geometry-kernel/)
- Thingi10K, 10,000 public meshes, is used to test mesh booleans — [Lévy](https://arxiv.org/abs/2405.12949v2)
- FreeCAD documents face names changing after an operation — [FreeCAD wiki](https://wiki.freecad.org/Topological_naming_problem)

### Inferences
**Failure pattern**
- One worker owns the kernel. Number each request and drop stale answers; restart the worker on timeout.
- During a drag, show the changed elements only. On release, compute and check the final solid. On failure, keep the last good solid and name the element.
- Use one documented tolerance in metres. Snap inputs before the kernel, and work near a local origin.
- Name faces by meaning (`wall-12/outer`, `opening-4/jamb-left`), never by index. Carry them as Manifold `faceID`s.

**Test set**
- *Invariants:* closed; positive volume; `vol(A) + vol(B) = vol(A∪B) + vol(A∩B)`; split parts add up to the whole; moving or rotating changes nothing.
- *Random edits:* seeded, with every failure saved permanently.
- *Second opinion:* IfcOpenShell on exported IFC, which Stroom already does, plus occt-wasm if adopted.
- *Golden images:* a few fixed views for edges and shading only. Numbers judge correctness.

### Gaps
- No vendor's internal test practice was found.
