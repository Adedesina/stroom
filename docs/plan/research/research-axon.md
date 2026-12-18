# Exploded-axon NPR mode for Stroom: research

Caveat: written from working knowledge, not live-verified this session (no web calls made). Re-check each licence on the repo page before vendoring. Marked "verify" where I am less sure.

## 1. Section cut caps
- three.js stencil caps example (MIT): https://threejs.org/examples/webgl_clipping_stencil.html . Per-clip-plane back/front stencil passes plus a plane mesh. Works, but costs 3 passes per plane per object, caps are one flat colour, and the cap has no geometry (cannot be outlined or hatched, cannot export).
- three-bvh-csg (MIT): https://github.com/gkjohnson/three-bvh-csg . Real boolean subtract of a half-space box. Gives true cut meshes with cap faces, but heavy for many walls and not needed.
- **Analytic caps (recommended).** Walls are prisms from 2D polygons, so the cap at z=4 ft is the wall footprint polygon (minus door and window openings that straddle 4 ft). Draw it as a flat polygon at the cut height in near-black. Walls above 4 ft are simply built with height = min(h, cut) for the exploded view, with a partial opening handled by clipping the opening rectangle in 2D. Exact, fast, outlinable, exportable. Use `THREE.ShapeGeometry` (earcut built in) for caps. Reuse the existing `prisms.js` footprints.
- For curtain walls or glazing above the cut: just truncate their height.

## 2. Outlines and edges
| Technique | Crispness | Speed | SVG/PDF |
|---|---|---|---|
| `EdgesGeometry` + `LineSegments` (core, MIT) | 1 px only, no width in WebGL | very fast | easy: you own the segments |
| `LineSegments2`/`LineMaterial` fat lines (three/examples/jsm/lines, MIT) | screen-space width, crisp, supports `dashed` | fast | easy |
| gkjohnson three-edge-projection (MIT) https://github.com/gkjohnson/three-edge-projection | exact vector lines, hidden-line removal, depends on three-mesh-bvh (MIT) | slow-ish, async, rebuilds on edit | **best**: yields 2D line geometry, SVG easy to write |
| Conditional lines, gkjohnson/threejs-sandbox `conditional-lines` (MIT) and `LDrawConditionalLineMaterial` in three examples | shader decides at draw time if a crease is a silhouette | fast | no |
| Sobel on depth/normal (`webgl_postprocessing_sobel`, pmndrs/postprocessing MIT) | soft, resolution-dependent, noisy on flat axon | fast | none |
| `OutlineEffect` (inverted hull, examples/jsm/effects, MIT) | only silhouettes, thickness varies with depth | fast | none |

Recommendation: edges are almost all orthogonal here, so generate the edge list **ourselves** from the prisms (top outline, base outline, vertical corners; skip coplanar internal edges). Draw with `LineSegments2`, `depthTest` on with a small polygonOffset on the fills so hidden lines vanish naturally (white/flat fills do the hidden-line removal). Use three-edge-projection only for the "export to SVG/PDF" release, fed the same meshes.
Line weight hierarchy: cut caps and section outline thickest (2.5 px), silhouettes 1.5, creases/detail 0.75 (a second `LineMaterial`).

## 3. Drawn material textures
- Do not use photo textures. Generate line-art tiles on a canvas (`CanvasTexture`, `RepeatWrapping`, anisotropy 8+) from a small procedural function: running-bond brick (course height ~ 2.67 in, 8 in length, with jitter), rubble (Voronoi cells with ink edges, jittered). Seeded, so deterministic.
- UVs on boxes: compute **world-space UV in the shader** (`vWorldPos.xz`/`.y` picked by dominant normal axis, i.e. cheap triplanar without blending since all faces are axis-aligned). Gives 1 ft = N tiles regardless of wall length, no stretching. For prisms, `onBeforeCompile` on `MeshBasicMaterial` is enough.
- Alternatively bake UVs in `prisms.js` (u along the wall, v up, in feet): simplest, and what we should do first.
- Hatching shaders: for shaded faces, use a screen-space or world-space hatch from `dot(N, L)` thresholds (Praun "Real-Time Hatching", tonal art maps; three.js has no official example, but several MIT shader demos exist, verify before copying).
- Pattern licences: AutoCAD `acad.pat` is Autodesk copyright. Do not ship it. Safer sources: QCAD / LibreCAD pattern files (GPL, bad fit for a closed bundle), FreeCAD Arch hatch patterns (LGPL, verify), Openclipart / Wikimedia Commons SVG hatches (CC0 or PD, check each). Best: write our own 6-8 patterns; they are ~15 lines each.

## 4. Stipple ground and dashed lines
- Stipple: a ground quad with a fragment shader: `hash(floor(worldXZ * density))`, threshold against a radial/soft mask, draw tiny discs (`length(fract(p)-.5) < r`). Gives resolution-independent dots in world space. Optional blue-noise texture for even spacing (Christoph Peters blue-noise textures, CC0: http://momentsingraphics.de/BlueNoise.html). Keep dots density falling off from the building.
- Dashes: `LineDashedMaterial` (core, call `computeLineDistances()`) is 1 px. For visible weight use `LineMaterial({dashed:true, dashSize, gapSize})` with `Line2`/`LineSegments2` and call `computeLineDistances()` (MIT). Corner lift lines between levels = one dashed segment per corner at each level.

## 5. Entourage (licences matter)
- Kenney, CC0: https://kenney.nl/assets (City Kit, Car Kit, Nature Kit, people). Safe.
- Quaternius, CC0: https://quaternius.com (low-poly trees, characters, vehicles). Safe.
- KayKit (Kay Lousberg), CC0: https://kaylousberg.itch.io/ (verify per pack).
- Poly Pizza, mixed CC0 and CC-BY: https://poly.pizza . Check each model; CC-BY needs credit in `docs/reuse.md`/about page.
- Openclipart, CC0: https://openclipart.org for 2D vector trees, people, cars (check each is CC0).
- Avoid: Toffu Co. (commercial), SketchUp 3D Warehouse (restrictive terms), Skalgubbar (commercial), Sketchfab (per-model licence).
- Billboards vs 3D: for a drawn look, **flat vector billboards** (SVG rasterised to a canvas texture, always facing the camera since the axon camera is fixed, `sizeAttenuation` irrelevant in ortho) are simplest, light, and consistent. Cars and people at fixed axon angle: draw once as simple extruded boxes with our edge pipeline in the single accent colour. Trees: a circle/cloud billboard plus trunk line, or a stack of 3 sprites. Recommend: procedural simple 3D (cars = boxes, people = capsule+head) through the edge pipeline; trees as billboards. Skip importing glTF in v1; no loader dependency.

## 6. How other tools get the look
- Rhino Make2D (commercial) and Revit exploded views: project 3D edges, classify visible/hidden, layer by line weight, section cut = intersection curves filled solid. Idea to copy: separate **line classes** (cut, silhouette, crease, hidden dashed) and per-class weight.
- Blender Freestyle (GPL, built in) and Grease Pencil Line Art (GPL): feature-edge detection with crease angle threshold, silhouette = adjacent faces with opposite facing; chaining and per-type thickness. Algorithmic reference only.
- SketchUp styles: edges profile/extension/depth-cue weights. Depth-cue thickening is nice: heavier lines for nearer geometry.
- Exploded stack: per level translate by `i * gap`, dashed verticals at each shell corner between consecutive level footprints, a faint white ground only at the base.

## 7. Orthographic axonometric camera
```js
const cam = new THREE.OrthographicCamera(-w/2, w/2, h/2, -h/2, -1000, 1000);
// true isometric: azimuth 45 deg, elevation atan(1/sqrt2)=35.264 deg
const d = 100, el = Math.atan(1/Math.SQRT2), az = Math.PI/4;
cam.position.set(d*Math.cos(el)*Math.sin(az), d*Math.sin(el), d*Math.cos(el)*Math.cos(az));
cam.lookAt(0,0,0);
```
- "30 degree" drafting axon (most architectural drawings): elevation 30, azimuth 45 (or 30/60). Set `el = Math.PI/6`.
- Dimetric: elevation ~20 to 25, azimuth 30 to 45.
- Planometric / military (true plan, 45 deg rotated, verticals scaled): look straight down, rotate scene 45 deg about Y, then apply a shear to the projection matrix: `cam.projectionMatrix.premultiply(shearYbyZ)` (set `projectionMatrixInverse`, and set `matrixAutoUpdate` carefully; `cam.updateProjectionMatrix()` overwrites it, so wrap it). Plan stays undistorted, heights drawn at 45 degrees; best fit for floor-plan-first Stroom.
- Use near/far symmetric and fit the frustum to the exploded stack bounding box. Set `renderer.setPixelRatio(min(devicePixelRatio, 2))` and `antialias:true` for crisp lines; fat lines need `material.resolution` updated on resize.

## Recommended stack (no build step, all MIT)
1. Own edge extractor from prisms -> `LineSegments2` (vendored from three/examples/jsm/lines) with 3 line classes, plus dashed `Line2` for level corner lifts.
2. `MeshBasicMaterial` flat grey-teal fills with `polygonOffset`; analytic poché caps via `ShapeGeometry` at 4 ft in near-black.
3. Procedural canvas tiles for brick/rubble with baked world-feet UVs; own hatch generators for fences (shader or tiled texture on the fence plane, alpha-tested).
4. Stipple ground in a ~20-line fragment shader.
5. Entourage: procedural boxes/capsules + billboard trees in one accent colour. If real assets are wanted later: Kenney or Quaternius (CC0).
6. Orthographic camera presets: iso, 30 deg axon, military (sheared).
7. Later release: three-edge-projection (+ three-mesh-bvh) for the SVG/PDF export, with the same meshes.

Biggest risk: dependency growth. three-bvh-csg and three-edge-projection are only worth it if SVG export becomes a goal. Everything in v1 is code we write.

## Reuse log lines (for docs/reuse.md)
Used: three LineSegments2/LineMaterial (MIT). Considered/rejected: three-bvh-csg (overkill, prisms give caps analytically), OutlineEffect and Sobel (soft, not exportable), acad.pat (Autodesk copyright). Deferred: three-edge-projection (SVG export), Kenney/Quaternius (CC0 entourage).
