# Sites: real lots and their surroundings

Type an address, a parcel ID or "lat, lon" in the Site panel. Stroom finds the lot, the buildings around it with
their heights, the streets, sidewalks and pavement, and puts the unit on the lot. Nothing is made up: every
height and width says where it came from, and anything guessed is drawn dashed or see-through and says so.

## The site is its own compartment

A Stroom project is split into compartments, so that different people can work on different parts at once
without touching each other's work. This version has two:

| compartment | kind | holds | history |
|---|---|---|---|
| `unit-1` | unit | the plan (walls, doors, furniture, branches), drawn on the lot | plan undo and redo |
| `site` | site, read by everyone (`reference`) | the lookup, where the unit sits on the lot | its own undo and redo |

There is no template building: a project starts as an empty lot, and the walls you draw are the building.
Rooms are the spaces the walls enclose; anything that reaches the open is outside. A door in an outside wall is the
entry; a window in an outside wall gives its room daylight and sun. A wall past the lot line is a problem.

Moving the plan on the lot or loading another lot never changes the plan's history, and editing the plan never
changes the site. Turning the plan (which way plan-up faces) belongs to the unit. Levels and more units come
next and will be more compartments of the same kind.

## How a lookup works

1. **Find the place.** The US Census geocoder (it also returns the county, which picks the parcel source). Outside
   the US: OpenStreetMap Nominatim. Then the county's own address point, which sits on the building rather than
   the street.
2. **Find the lot.** The parcel under that point, from the county's GIS. A parcel ID skips step 1.
3. **Fetch the surroundings in parallel** within the radius (120 m by default): the county's parcels, buildings and
   pavement, and OpenStreetMap's buildings, roads and paths. A source that fails becomes a warning; the rest still load.
4. **Normalise** (below) into one format, in metres around the lot's centre.

Runs as a small Python function (`api/site.py`, standard library only) on the same site as the app, so the
browser never calls another domain. Code: `sitekit/`. Command line: `python3 -m sitekit "1972 N High St, Columbus, OH"`.

## Where parcels come from

There is no free national parcel map in the US, so each county gets an adapter in `sitekit/sources/`. Each adapter
turns its county's own field names into the same common terms; the rest of the code never sees a county's fields.

| county | parcels | buildings | pavement |
|---|---|---|---|
| Franklin, OH (Columbus) | Auditor tax parcels | footprints with roof height (measured) | edge-of-pavement lines |
| Hamilton, OH (Cincinnati) | CAGIS parcels | polygons with height, storeys, or the county's estimate | mapped areas: road, sidewalk, driveway, parking |
| anywhere else | none (no lot line yet) | OpenStreetMap | OpenStreetMap centrelines at estimated widths |

Only non-personal fields are ever requested. Parcel layers also hold owner, mailing, sale and value fields;
Stroom never asks for them.

**Add a county:** copy `hamilton_oh.py`, point it at the county's ArcGIS REST layers, map its fields in
`parcel()` and `building()`, and add it to `PARCEL_SOURCES`.

## Normalising

- **Heights**, best source first, and every building says which: county measured → county storeys → county
  estimate → OpenStreetMap height tag → OpenStreetMap levels × 3 m → floors on the parcel record × 3 m →
  assumed by type (garage 3 m, house 7 m, other 6 m). Assumed buildings are dashed in plan and see-through in 3D.
- **The same building from two sources** (its OpenStreetMap centre inside a county footprint) becomes one
  building: the county's outline and height, OpenStreetMap's name.
- **Street widths**: tagged width, else lanes × 3.3 m, else a typical width for the road class. Where a county maps
  real pavement areas those are drawn instead and the estimates are not.
- **Sidewalks** from separate OpenStreetMap ways, or derived from a road's `sidewalk=` tag when there are none
  (and marked derived).
- **Misspelt county layer names** ("ROPADWAYS", "PATHSWAYS", "Tarmack") are read as the closest real name, and
  the corrections are listed in the warnings. Nothing close: "unknown", never a guess.
- **Buildings across the lot line** are split at it: the part on the lot is "existing" (to be replaced, dashed),
  the rest is a neighbour, with a note of how much stands on the lot.
- **Time zone** for the sun: from the county adapter, else the US state, else the country (only countries with a
  single zone; others are left unknown and said).

## The format: `stroom.site/1`

Metres; x east, y north; origin = the lot's centroid (or the searched point if there is no lot).

```
format, compartment, query{text, matched, geocoder, point, county, parcel_source, at}
origin{lat, lon, is, tz, tz_basis}, units, radius_m, assumptions{storey_m, lane_m}
lot{id, outline, area_m2, stated_acres, address, use, floors_on_record, src, basis}
parcels[{id, outline, address, use, floors_on_record, src}]
buildings[{id, outline, height_m, height{basis, note}, base_elev_m?, name?, osm?, area_m2, src}]
surfaces[{id, kind: road|sidewalk|drive|parking, outline, src}]
roads[], walks[] {id, kind, line, width_m, width{basis}, ribbon, name?, class?, src, basis?}
pavement_edges[{id, kind, line, raw{layer, type}, src}]
summary, sources{key: {name, url, licence, accuracy, fetched, via?}}, warnings[]
```

## Limits now

- Parcels in two counties so far (Franklin and Hamilton, Ohio). Elsewhere: buildings and streets, no lot line.
- Ground is flat: no terrain yet (both counties publish elevation; next).
- Street widths are estimates where no county pavement areas exist.
- GIS polygons are not a survey.

## Tests

- `python3 tests/test_sitekit.py`: the normalising rules, offline, on labelled test data.
- `tests-site.html`: plan placement for any north, splitting at the lot line, the site compartment's own history,
  the sun at the site.
