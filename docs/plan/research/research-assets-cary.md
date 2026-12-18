# Research: furniture/equipment assets and the Sasaki Cary benchmark (2026-12-18)

Verified = read on the page this session. Recalled = from memory, check before relying on it.

## PART A: assets

### A1. Bottom line
No commercial manufacturer or aggregator found grants a right to redistribute its 3D/BIM files inside a web app. Every licence found is "use in your own design work", personal use, or no stated grant. Treat all of them as non-redistributable by default.

Recommended model for Stroom: each catalogue entry stores dimensions, clearances and a link to the source page. Stroom renders its own box or low-poly stand-in, generated from the dimensions. Only CC0 or self-made meshes ship. A manufacturer mesh may be loaded in a user's own session, never stored in our repo or CDN, and only if the licence allows it.

### A2. Manufacturers
| Maker | What is published | Terms |
|---|---|---|
| Herman Miller (Knoll CAD Pack is on the same page) | Free Revit, SketchUp, AutoCAD 2D/3D, planning-idea layouts. https://www.hermanmiller.com/resources/3d-models-and-planning-tools (verified to exist; symbol libraries at .../symbol-libraries) | Each page links a "Terms of Use". I did not read it. Recalled: for design use, no redistribution. Verify. |
| Steelcase | Not verified. Recalled: Revit/SketchUp/3D downloads, also via BIMobject, Revit City and Polantis. | Unread. Assume restricted. |
| Knoll | Revit/AutoCAD symbol libraries, reached via the Herman Miller CAD Pack (verified). Knoll product pages not checked. | Unread. |
| Haworth | Not verified. Recalled: a downloads/CAD area and BIM content on BIMobject. | Unread. |
| Vitra | 2D CAD blocks and 3D data on a "CAD Data" tab per product (secondary source). Recalled: the Design Collection also has downloads. | Unread. Assume restricted. |
| Hay | Not verified. Recalled: 3D files on product pages (gated). | Unread. |
| Technogym | No official free download found. Paid third-party packs on CGTrader ($149, "royalty-free", but not Technogym-authorised). A DWG on CAD Forum bans redistribution. https://www.cgtrader.com/3d-models/sports/equipment/technogym-cardio-equipment-treadmill-bike-elliptical-climbing | Do not use the CGTrader packs. They are unlicensed copies of a brand's design. |
| Life Fitness | Official BIM objects on BIMobject, e.g. https://www.bimobject.com/en-us/life-fitness/product/atmos-elliptical (verified to exist) | BIMobject terms apply (below). |
| Precor, Matrix, Rogue | Nothing found. Recalled: Precor and Matrix have some BIM content, Rogue publishes dimensions only. | Ask the maker, or use catalogue dimensions. |
| Sports Imports / Bison (basketball) | Not searched. Recalled: spec sheets with PDF and CAD drawings, not 3D. | Dimensions only. Court sizes come from the rule books anyway. |

Court and room dimensions are facts: regulation basketball, volleyball and pickleball courts, plus clearances from standards. These go in `src/rules.js` with their source and need no licence.

### A3. Aggregators and licence terms
- **BIMobject**: the 2024 user terms limit downloads to personal use, no commercial purpose. https://business.bimobject.com/terms-of-service-eula (verified via search summary). 2018 terms: https://business.bimobject.com/terms-of-service-eula/terms-of-service-eula-2018/. Formats: RFA, SKP, FBX. Not redistributable.
- **Trimble 3D Warehouse**: uploaders keep ownership. A General Model License applies. Use in your own designs is fine, but putting models on a website for members counts as "aggregation" and needs each author's approval. https://help.sketchup.com/en/3d-warehouse/3d-warehouse-terms-use-faq and https://embed-3dwarehouse-classic.sketchup.com/tos/. Not redistributable.
- **CAD Forum (cadforum.cz)**: personal or company design use, no redistribution (verified). https://www.cadforum.cz/catalog_EN/
- **CADENAS PARTcommunity**: CAD download terms bar redistribution. https://www.cadenas.de/en/legal/partcommunity-b2b/terms-of-use
- **CGTrader and TurboSquid**: per-model licences. Check each, and watch for unauthorised brand copies.
- **Specified By, Polantis, ArcAT, RevitCity, BIM Object/NBS National BIM Library**: not read. Recalled: same pattern of free for design use, not for redistribution.

### A4. CC0 and open sources (recalled, but well known; confirm at ingest time)
- **Poly Haven models**: https://polyhaven.com/models. CC0. Furniture, many with glTF and PBR textures. Mostly home furniture.
- **Kenney**: https://kenney.nl/assets. CC0. Furniture Kit, Prototype Kit, low-poly. Fits a simplified style.
- **Quaternius**: https://quaternius.com. CC0 (most packs). Low-poly packs including furniture.
- **Poly Pizza**: https://poly.pizza. Mixed CC0 and CC-BY. Filter by licence, and keep the author field for CC-BY.
- **Also worth checking**: OpenGameArt (mixed CC0/CC-BY/GPL, filter hard), Sketchfab CC0 filter (per-model licence, API gives the licence field).
- Gap: these are mostly domestic or game props. Office desks, task chairs, gym machines, goals and hoops are thin. Model these ourselves as parametric low-poly generated from the dimension record.

### A5. Format pipeline tools
- **FBX/OBJ/DAE to glTF**: Blender CLI (`blender -b -P convert.py`, glTF exporter), or FBX2glTF (Meta, FBX only), or assimp.
- **IFC to glTF**: IfcOpenShell (LGPL). `IfcConvert in.ifc out.glb`. Works for manufacturer IFC files, e.g. from BIMobject IFC export.
- **RFA (Revit family)**: proprietary and not open. Route is Revit export to IFC or FBX on a licensed seat, or Autodesk Platform Services (cloud, paid, needs an account). No open parser. Skip RFA ingest, prefer IFC or OBJ.
- **SKP**: SketchUp export to glTF/DAE, or Assimp (patchy).
- **glTF post-processing**: gltf-transform CLI (https://gltf-transform.dev): `optimize`, `simplify` (meshoptimizer), `dedup`, `prune`, `weld`, `draco`/`meshopt`, `inspect` for stats. gltf-validator (Khronos) for conformance.
- **Scale and axes**: glTF is metres, Y-up. Stroom is a 6-inch grid, so units are set at import and checked.

### A6. Recommended pipeline
1. **Asset record (JSON, one per asset)**: id, category, name, dims (w, d, h in mm), clearances (front, sides, back, with source and hard/soft flag, same provenance rule as `rules.js`), model path, model kind (`parametric` | `cc0-mesh` | `own`), licence (SPDX id or `proprietary-link-only`), source URL, author, retrieved date, notes.
2. **Rendering**: default is a parametric box or low-poly built from dims plus a few feature primitives (seat, back, top, legs). Mesh files only where the licence is CC0 or CC-BY with author kept. Proprietary entries are link only.
3. **Normalise** (script, Blender or gltf-transform): metres, Y-up, origin at floor centre, one material, meshopt compression, embedded or single .glb.
4. **Credits**: CC-BY authors listed in a credits page, per the "internal credited benchmark" habit. Log the choice in `docs/reuse.md` and a release in `CHANGELOG.md`.

### A7. Batch agent with automated checks: yes, feasible
A batch agent can add assets if every record passes a gate script (Node or Python, no build step needed) before commit:
- **Licence**: field present and in an allow-list (CC0-1.0, CC-BY-4.0, own, proprietary-link-only). `proprietary-link-only` must have no mesh file. Fails if the source URL is missing or does not load.
- **Bounding box vs spec**: compute the glTF POSITION accessor min/max (or `gltf-transform inspect`) and require within 2 percent of the stated dims. This also catches mm vs m and Z-up errors.
- **Scale/units**: reject if max dimension is above 10 m or below 0.05 m.
- **Polycount**: cap, e.g. 5k triangles per asset, 30k per scene budget. File size cap, e.g. 200 KB.
- **Origin**: bbox min Y = 0, centred in X/Z.
- **Validation**: gltf-validator zero errors, no external texture URIs, no animations or cameras or lights.
- **Clearance sanity**: clearances present, non-negative, with a source.
- **Provenance**: agent must paste the licence text URL; a human spot-check of a sample.
Weak spots: an agent cannot judge whether a licence page truly grants rights (it reads text and can misread), and cannot detect a pirated mesh uploaded as CC0 (Sketchfab and Poly Pizza have a few). Keep proprietary and unclear licences as link-only by rule, and require human sign-off for CC-BY-NC or anything ambiguous.

Ship-fast route (matches CLAUDE.md): v1 = 30 parametric records (desk, task chair, meeting table, treadmill, bench, court, hotel bed, wardrobe) with correct dims and clearances, rendered as boxes. Add CC0 meshes later where they exist.

## PART B: Sasaki, Cary Community Recreation and Sports Center

### B1. What it is (verified)
Sasaki page: https://www.sasaki.com/projects/cary-community-recreation-and-sports-center-competition/ (also ?p=15420).
- Client Town of Cary, NC. **Invited design competition.** Sasaki is listed with RATIO Architects. Contact Victor Vizgaitis. No date on the page.
- **284,200 SF.**
- It was a competition entry. The Town later picked another team (below), so this is almost certainly an unbuilt entry.

### B2. Program (Sasaki page)
- **Event Center**: about 100,000 SF central competition space; **12 full-size basketball courts**, reconfigurable for other sports; weight room; walking track. The multi-purpose arena converts to a small arena for **at least 4,000 seats** (championships, performances) or to multi-court tournament play.
- **Wellness Center (south portion)**: fitness areas, multi-activity court, jogging track, multi-purpose space, fitness studios, outdoor fitness space, restaurant and teaching kitchen, childcare, community room.
- **Roof**: accessible green roof, outdoor wellness and community spaces.
- **Pools: none mentioned.** Levels not stated.

### B3. Site
Curved blank-slate site beside a suburban mall slated for redevelopment, near the interchange of two regional highways. One edge faces the highway, the other smaller retail and housing. The Town's RFQ site is the former South Hills Mall (previously Cary Towne Center), per https://www.visitraleigh.com/media/press-release/post/carys-future-community-recreation-and-sports-center/ (dated 28 Mar 2022).

### B4. Design story and key moves (Sasaki page)
- Concept from Cary's history as a regional crossroads and gateway.
- **Lift and drop massing**: the building rises at the highway edge (icon for drivers) and steps down to a human scale at the entry.
- **Oculus** cut through the roof, with a grand spiral stair from ground to roof. Outdoor rooms around it from small groups to large events.
- **Civic plaza and "porch"** at grade linking the future district to both programs. It serves weekday community use and closes for weekend or large events.
- **Two programs, two identities**: community and event uses separate in access and visibility, linked horizontally and vertically.
- Landscape shows NC's three ecoregions (coastal plain, Piedmont, mountains).
- Sustainability: green roof carbon sequestration, north light, cross-ventilation through roof topography, rainwater collected at the oculus for irrigation.
- Images on the page: site aerial, site, massing and plan diagrams, roof axon, program axon, arena configurations, fitness section, sustainability sections, renderings. Good diagram vocabulary to emulate. Not copied.

### B5. Public town documents and what was actually chosen
- Town project page "South Hills Sports and Community Recreation Center" ("The Centre"): https://carync.gov/projects-initiatives/project-updates/community-center-projects/the-centre. **WebFetch got 403**, so I only have search snippets: multi-functional facility for all ages, sports tourism, **$75 million** grant funding (earlier news said $35M seed). Open it in a browser for documents and council agendas.
- Populous page (verified): https://populous.com/projects/cary-sports-recreation-community-center. Populous leads. About **80,000 SF sports center with 8 high-school-size courts** plus about **70,000 SF multi-generational community center**, esports, catering kitchen, adventure walking track. Replaces the aging Herb Young Community Center. Part of South Hills redevelopment.
- Press: WRAL "First look at 'The Center'..." https://www.wral.com/story/iconic-first-look-at-the-center-sports-complex-plans-for-south-hills-mall/20288582/ (not read); Wake County $59M funding, ABC11 https://abc11.com/amp/post/funding-approved-for-$193m-cary-sports-complex-/5940148/ and WUNC https://www.wunc.org/sports/2020-02-18/funding-approved-for-multi-million-dollar-cary-sports-complex (snippets only; a $193M figure appears in the ABC11 title). Search summary says the Town selected Populous with a Raleigh firm (Davis Kane), unverified.
- Town PDFs seen in search but not opened: https://carync.gov/home/showpublisheddocument/12539/636197409247770000 and https://carync.gov/home/showpublisheddocument/31475/638272799601400000 (likely master plan or agenda; check).
- Program shrank from the RFQ (12 courts, 100,000 SF competition) to Populous (8 courts, 80,000 SF). No source explaining why; I found no 2026 status, so check carync.gov.

### B6. Copyright and use
Sasaki images and text are copyrighted. Use only as an internal credited benchmark: cite "Sasaki, Cary Community Recreation and Sports Center (invited competition, Town of Cary)" and the URL, redraw our own diagrams, no copied images. As a test shell it must be labelled "benchmark, not the real design". Numbers (12 courts, 4,000 seats, 284,200 SF, program list) are facts and can be used as a test brief.

### B7. Improvement idea
Use the Sasaki program as a Stroom test brief: a "recreation centre" ruleset (court sizes plus run-out clearances, seating per arena, egress by occupancy) with a scoreboard comparing our planned scheme to the competition numbers.
