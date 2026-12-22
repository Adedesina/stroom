# Site and existing buildings

Researched 2026-12-22. **[S]** = seen only in a search summary, page not opened. **[U]** = unverified, from general knowledge. Not legal advice.

## 1. How do other tools handle parcel, boundary and existing building?

### Takeaway
The common pattern is: pick parcels, merge those that touch, allow a drawn override. Only Giraffe was confirmed to clear existing buildings automatically, and it hides them rather than recording demolition.

### Cited Findings
| Tool | Parcel and boundary | Existing building |
|---|---|---|
| Giraffe | Pick, draw or remove shapes. Touching parcels merge and slivers close; separate ones stay separate but their areas add up ([edit](https://intercom.help/giraffe-knowledgebase-v6/en/articles/16975878-edit-the-boundary)) | Polygon boundary automatically excludes 3D buildings and trees; edit the exclusion to restore buildings ([create](https://intercom.help/giraffe-knowledgebase/en/articles/14421736-create-a-boundary)) |
| Arcol | Regrid parcels, "Merge adjacent sites", drawing with typed length and angle, point deletion, geolocated file import ([help](https://intercom.help/arcol/en/articles/10447034-site-boundaries)) | Imports "site context"; treatment on the lot not stated |
| Snaptrude | Up to 10 parcels, merge option; parcel checkbox disappears where there is no data ([help](https://help.snaptrude.com/en/articles/11114145-import-site-topography)) | Context masses can be hidden, push-pulled or deleted (same page) |
| Forma | Select property boundaries, then "Define as Site Limit", or draw one [S] ([Autodesk](https://www.autodesk.com/learn/ondemand/curated/forma-quick-start-guide/5aN903tMkNaSHbkrYwEgiU)) | Context buildings live in a shared "base" used by several proposals [S] ([overview](https://www.autodesk.com/blogs/design-with-forma/forma-site-design-tools-overview/)) |
| TestFit | Draw a site; touching polygons can be combined [S] ([help, login needed](https://support.testfit.io/knowledge/getting-started/site-creation)) | Not found |
| SketchUp | Rectangular import frame; flat site, terrain mesh, or both ([help](https://help.sketchup.com/en/site-context-add-location)) | Simple masses, set at the ground's high or low point, optional foundation (same page) |
| Revit | Forma Parcels tech preview brings parcels in as a coordination model [S] ([help](https://help.autodesk.com/cloudhelp/2027/ENU/Revit-WhatsNew/files/GUID-007B7C82-1BC0-4925-8B57-DC032B4F7034.htm)) | Phases (section 2) |

### Inferences
- Stroom should ask "keep, renovate or remove?" rather than silently hide the building.

### Gaps
- Archistar: no help page found. Forma: removing a context building not confirmed.

## 2. How are renovation and demolition recorded?

### Takeaway
Revit derives status from two facts, phase created and phase demolished. IFC stores a status label. Demolished things stay in the model.

### Cited Findings
- **New**: created in this phase. **Existing**: created earlier, still present. **Demolished**: created earlier, removed in this phase. **Temporary**: created and removed in this phase — [Autodesk](https://help.autodesk.com/cloudhelp/2023/ENU/RevitLT-DocumentPresent/files/GUID-DB104358-4D5A-494E-ACAE-BB8B4E72E572.htm)
- That page lists five filters: Show All, Complete, Demolition, New + Existing, Only Current Phase.
- Grading follows the same logic: the original ground is marked demolished and an editable copy is made in the current phase [S] — [Autodesk](https://help.autodesk.com/cloudhelp/2026/ENU/RevitLT-Model/files/GUID-31E2EF0E-875C-4A68-958E-A06E5F2C0838.htm)
- IFC: `Status` in `Pset_WallCommon`, added in IFC4, enumeration `PEnum_ElementStatus`: New, Existing, Demolish, Temporary — [buildingSMART](https://standards.buildingsmart.org/IFC/DEV/IFC4_3/HTML/lexical/Pset_WallCommon.html)

### Inferences
- Store `created_phase` and `demolished_phase`; derive status; write IFC `Status` on export. Start with two phases: Existing, New.
- Revit automatically fills the hole when a door is demolished, which users complain about [S] ([forum](https://forums.autodesk.com/t5/revit-architecture-forum/demolition-wall-infill-not-wanted/td-p/2164041)). Stroom should ask: "leave opening or fill it?"

## 3. What do OSM and other sources contain, and what do licences require?

### Takeaway
Use OSM/Overture for buildings and the county for parcels. Keep them in separate layers with a source on every shape.

### Cited Findings
**Content**
- There is no OSM consensus on including parcels; many mappers say they do not belong — [OSM wiki](https://wiki.openstreetmap.org/wiki/Parcel)
- `building:levels` counts above-ground floors, excluding roof and basement levels. `height` includes the roof. Renderers assume 3 m per floor when height is missing — [OSM wiki](https://wiki.openstreetmap.org/wiki/Key:building:levels)
- Overture merges OSM (top priority), Esri community data and machine-detected roofprints; matches need over 0.5 overlap (IoU); licence ODbL — [Overture](https://docs.overturemaps.org/guides/buildings/). Height and floor count are optional — [schema](https://docs.overturemaps.org/schema/reference/buildings/building/)
- Microsoft US footprints: 129.6 million, ODbL. Imagery is 2019–2020 for about 73 million and averages about 2012 for the rest — [Microsoft](https://github.com/microsoft/USBuildingFootprints)

**ODbL duties**
- Credit OpenStreetMap and its licence on maps and in exported databases — [OSMF attribution](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines)
- Images and PDFs are usually "produced works"; publishing one brings a duty to publish the underlying database. A published derivative database must be ODbL — [OSMF](https://osmfoundation.org/wiki/Licence/Community_Guidelines/Produced_Work_-_Guideline)
- Independent layers stay a "collective" database, with no share-alike on yours. De-duplicating your own list against OSM falls outside that safe case — [OSMF](https://osmfoundation.org/wiki/Licence/Community_Guidelines/Collective_Database_Guideline_Guideline)

**Parcels**
- Regrid API: parcel records may be cached but destroyed on termination; other data needs written approval for offline storage; derivative works beyond web and mobile apps need approval and possibly fees — [Regrid](https://regrid.com/terms/api)
- Franklin County, Ohio serves live tax parcels, easements, lots and right-of-way — [county service](https://gis.franklincountyohio.gov/hosting/rest/services/ParcelFeatures/Parcel_Features/MapServer?f=pjson)

### Inferences
- A user-corrected OSM footprint is probably derivative data. Keep the untouched original, OSM id, date and correction, so the derived layer can be released if required.
- IFC export of context buildings looks more like a database than an image: carry the attribution inside, and offer "exclude context".
- Regrid's terms may conflict with permanently saved projects. Get written permission first. Prefer county data.

### Gaps
- County licences vary; Franklin's reuse terms were not found.
- Share of US buildings with height or level tags: not found.
- Whether a saved private project is "public use" under ODbL needs a lawyer.

## 4. GIS parcel line versus surveyed boundary

### Takeaway
A GIS parcel is a tax-mapping drawing. Only a licensed surveyor's work establishes the line for legal or construction use.

### Cited Findings
- Morrow County, Ohio: parcel lines "ARE NOT SURVEY ACCURATE" — [county FAQ](https://morrowcountyohio.gov/community/gis_in_morrow_county/faqs.php).
- Noble County, Ohio: shapes serve property appraisal, and spatial accuracy cannot be stated [S] — [disclaimer](https://noblecountyohio.gov/wp-content/uploads/DISCLAIMER.pdf)

### Inferences
- Suggested wording: **"County tax map line, not a survey. Good for early design. Get a licensed survey before relying on setbacks or building."**
- Give each boundary a status: `county GIS`, `drawn by user`, `from survey` (with file and date). Show it beside setback results and on exports.

### Gaps
- No typical error in feet was found; do not state one.

## 5. Terrain and slopes

### Takeaway
USGS elevation is free and good enough for early slope decisions, but not for final grading.

### Cited Findings
- 1 m models come from lidar, show bare earth in metres on NAVD88, are public domain, and do not cover everywhere. [S] — [USGS via data.gov](https://catalog.data.gov/dataset/1-meter-digital-elevation-models-dems-usgs-national-map-3dep-downloadable-data-collection)
- Vertical error (RMSE): about 0.82 m for the 1/3 arc-second model, 0.53 m for the multi-resolution service; varies by place — [USGS](https://www.usgs.gov/faqs/what-vertical-accuracy-3d-elevation-program-3dep-dems)
- The free point service needed no key in our test. A downtown Columbus point returned 765.77 ft, 1 m resolution, dated 2023 — [query](https://epqs.nationalmap.gov/v1/json?x=-83.0007&y=39.9612&wkid=4326&units=Feet&includeDate=true)

### Inferences
- Ground under an existing building is interpolated: mark it estimated.
- Keep existing and proposed ground separate, as Revit does.

## 6. North, coordinates, units and IFC

### Takeaway
Model near a local origin, keep one exact link to the real map, and rotate only the view.

### Cited Findings
- `IfcMapConversion` scales, rotates anticlockwise, then moves by Eastings, Northings and OrthogonalHeight. Rotation = arctan(XAxisOrdinate / XAxisAbscissa). The target must be a projected system. Scale is required when units differ — [buildingSMART](https://standards.buildingsmart.org/IFC/DEV/IFC4_3/HTML/lexical/IfcMapConversion.html)
- With a map conversion, `TrueNorth` is omitted or informational and never added again; the map conversion wins — [buildingSMART](https://standards.buildingsmart.org/IFC/DEV/IFC4_3/HTML/lexical/IfcGeometricRepresentationContext.html)
- The US survey foot (1200/3937 m) became obsolete on 1 January 2023; the foot is exactly 0.3048 m — [NIST](https://www.nist.gov/pml/us-surveyfoot). Franklin County still serves EPSG 3735 ([service](https://gis.franklincountyohio.gov/hosting/rest/services/ParcelFeatures/Parcel_Features/MapServer?f=pjson)), which is in US survey feet [U].

### Inferences
- The two feet differ by 2 parts per million: about 4 ft at a 2,000,000 ft coordinate, negligible across one lot. Convert using the stated system, never "feet" alone.
- Store metres, EPSG code, origin, rotation and vertical datum. Grid north and true north differ slightly; use true north for sun studies.

## 7. Recommended flow: address to ready lot

1. **Type an address.** Drop a pin and ask "Is this the lot?" Never auto-confirm.
2. **Confirm the parcel.** Highlight it with parcel number, area, source and date. Show the "not a survey" line.
3. **Add parcels.** Click neighbours. Touching lots merge, tiny slivers close, original lines stay as thin references. Say that joining on screen is not a legal lot merger.
4. **Correct the boundary.** Drag corners, type lengths and angles, or import a survey. Keep the county original and one-click reset.
5. **Load surroundings.** Bring in buildings, streets and ground. Label heights `measured`, `from floors` or `guessed`.
6. **Ask about each building on the lot:** **Remove**, **Keep as is**, or **Renovate**. No silent default. Nothing is deleted; Remove means "demolished in the New phase".
7. **Prepare the ground.** Show slope and choose level 0.
8. **Set north.** Turn the view to the street; true north stays fixed and visible.
9. **Review and start.** Summarise area, sources, warnings and building decisions. Open on the empty lot, or on the existing shell. Views: Existing, Demolition, New.

**Awkward cases**

| Case | What Stroom does |
|---|---|
| Several parcels | Merge touching ones; if one is separate, ask whether it belongs to the project |
| Building crosses the line | Show the overlap. Ask: map misaligned, missing parcel, or shared building? Never auto-clip or auto-remove. If shared, protect the neighbour's part and flag the party wall for professional review |
| No parcel data | Say so; draw over aerial imagery, type survey dimensions, or import a file. Mark `drawn by user` |
| Wrong, missing or outdated footprint | Move, redraw, add, or mark "not there any more". Keep the source shape |
| Partial demolition | First turn the mass into rough walls, floors and roof marked "assumed, measure on site". Draw a cut line; split elements at it; mark one side demolished. Prompt for new end walls and flag structural review |

**Build first:** steps 1–6 with whole-building Remove/Keep. **Next:** phase views and IFC status. **Then:** partial demolition, which needs editable existing walls.
