"""Source data -> the Stroom site format (stroom.site/1). One format, whatever the sources.

County adapters (sources/*.py) first translate their own field names into common terms; this file only sees those
terms and OpenStreetMap tags, and does the geometry: local metres, merging, heights, widths, classes.

Every feature keeps where it came from (`src`, a key into `sources`) and how sure the value is (`basis`).
Coordinates are metres on a flat sheet: x east, y north, origin at the lot's centroid (or the searched point).
Elevations and heights are metres.
"""
import difflib, math, re
from .geo import area, centroid, inside, tidy, offset_line

FT = 0.3048
STOREY_M = 3.0          # assumed floor-to-floor when only a storey count is known (stated in every result)

# ---- county pavement layer names: hand-typed, with misspellings (ROPADWAYS, PATHSWAYS, Tarmack) ----
PAVE_LAYERS = {'ROADWAYS': 'road', 'ROADWAY': 'road', 'DRIVES': 'drive', 'DRIVE': 'drive', 'PARKING AREA': 'parking',
               'PATHWAYS': 'path', 'WALKWAYS': 'walk', 'RAILROADS': 'rail', 'RAILROAD': 'rail', 'AIRPORTS': 'airport',
               'TARMAC': 'airport', 'TUNNEL': 'tunnel', 'HORSE TRACK': 'other'}
PAVE_TYPES = {'Streets - Public ROW': 'public street', 'Streets - Private': 'private street', 'Alley': 'alley',
              'Access Drives - Schools/Parks/Medical': 'access drive', 'Multipurpose Paths': 'multipurpose path',
              'Bridges': 'bridge', 'Runway': 'runway', 'Tarmac': 'tarmac'}


def pave_layer(raw):
    """(kind, corrected_from). Exact names first; otherwise the closest known name, if it is close."""
    if raw is None:
        return 'unknown', None
    k = re.sub(r'[^A-Z ]', '', str(raw).upper()).strip()
    if k in PAVE_LAYERS:
        return PAVE_LAYERS[k], (raw if k != raw else None)
    m = difflib.get_close_matches(k, PAVE_LAYERS.keys(), n=1, cutoff=0.75)
    return (PAVE_LAYERS[m[0]], raw) if m else ('unknown', None)


# ---- OpenStreetMap roads: kind and a width with its basis ----
ROAD_W = {'motorway': 14, 'trunk': 14, 'primary': 14, 'secondary': 12, 'tertiary': 10, 'unclassified': 7, 'residential': 8,
          'living_street': 6, 'service': 5, 'motorway_link': 7, 'trunk_link': 7, 'primary_link': 7, 'secondary_link': 7, 'tertiary_link': 7}
PATH_W = {'sidewalk': 1.8, 'crossing': 3.0, 'path': 2.0, 'steps': 2.0, 'cycle': 2.0}
LANE_M = 3.3


def num(v):
    """'12', '12 m', '40\\'', '12.5;13' -> metres, or None."""
    if v is None:
        return None
    s = str(v).split(';')[0].strip().lower()
    m = re.match(r"^(-?\d+(?:\.\d+)?)\s*(m|ft|')?$", s)
    if not m:
        m2 = re.match(r"^(\d+)'\s*(\d+)\"?$", s)
        return (int(m2.group(1)) + int(m2.group(2)) / 12) * FT if m2 else None
    x = float(m.group(1))
    return x * FT if m.group(2) in ('ft', "'") else x


def road_kind(t):
    h = t.get('highway')
    if h in ROAD_W:
        if h == 'service':
            sv = t.get('service')
            return {'alley': 'alley', 'driveway': 'drive', 'parking_aisle': 'parking aisle', 'drive-through': 'drive'}.get(sv, 'service road')
        return 'road'
    if h == 'footway':
        return {'sidewalk': 'sidewalk', 'crossing': 'crossing'}.get(t.get('footway'), 'path')
    if h in ('path', 'pedestrian', 'bridleway', 'track'):
        return 'path'
    if h == 'steps':
        return 'steps'
    if h == 'cycleway':
        return 'cycle'
    return None


def road_width(t, kind):
    w = num(t.get('width'))
    if w and 0.5 < w < 60:
        return round(w, 2), 'tagged width'
    if kind in ('road', 'alley', 'drive', 'parking aisle', 'service road'):
        lanes = num(t.get('lanes'))
        if lanes and 0 < lanes < 12:
            return round(lanes * LANE_M, 2), f'{int(lanes)} lanes x {LANE_M} m'
        return ROAD_W.get(t.get('highway'), 5), f"typical for a {t.get('highway')} road"
    return PATH_W.get(kind, 2.0), f'typical for a {kind}'


def build(county, lot_p, osm_ways, L, ctx):
    """county: {'parcels', 'buildings', 'edges', 'surfaces'} in common terms (or empty lists); lot_p: the lot parcel in
    common terms or None; osm_ways: Overpass-style ways."""
    warnings = list(ctx.get('warnings', []))
    src = ctx.get('src_keys', {})

    def ring_of(geom):
        if not geom:
            return None
        polys = geom['coordinates'] if geom['type'] == 'MultiPolygon' else [geom['coordinates']] if geom['type'] == 'Polygon' else []
        best = None
        for poly in polys:
            r = tidy([L.xy(*p[:2]) for p in poly[0]])
            if r and (best is None or abs(area(r)) > abs(area(best))):
                best = r
        return best

    def rings_of(geom):     # every outer ring (surfaces can be multi-part)
        if not geom:
            return []
        polys = geom['coordinates'] if geom['type'] == 'MultiPolygon' else [geom['coordinates']] if geom['type'] == 'Polygon' else []
        return [r for r in (tidy([L.xy(*p[:2]) for p in poly[0]]) for poly in polys) if r]

    def lines_of(geom):
        if not geom:
            return []
        parts = geom['coordinates'] if geom['type'] == 'MultiLineString' else [geom['coordinates']] if geom['type'] == 'LineString' else []
        return [[L.xy(*p[:2]) for p in part] for part in parts if len(part) >= 2]

    # ---- lot and parcels ----
    lot = None
    if lot_p:
        r = ring_of(lot_p['geometry'])
        if r:
            lot = {'id': lot_p['id'], 'outline': r, 'area_m2': round(abs(area(r)), 1), 'stated_acres': lot_p.get('acres'),
                   'address': lot_p.get('address'), 'use': lot_p.get('use'), 'floors_on_record': lot_p.get('floors'),
                   'src': src.get('parcels'), 'basis': 'county GIS polygon, not a survey'}
    out_parcels = []
    for p in county['parcels']:
        r = ring_of(p['geometry'])
        if not r or (lot and p['id'] == lot['id']):
            continue
        out_parcels.append({'id': p['id'], 'outline': r, 'address': p.get('address'), 'use': p.get('use'),
                            'floors_on_record': p.get('floors'), 'src': src.get('parcels')})
    all_parcels = ([lot] if lot else []) + out_parcels

    def parcel_floors(pt):
        for pc in all_parcels:
            if pc.get('floors_on_record') and inside(pt, pc['outline']):
                return pc['floors_on_record'], pc['id']
        return None, None

    # ---- buildings: the county's first (its heights), then OpenStreetMap where the county has none ----
    buildings = []
    for cb in county['buildings']:
        r = ring_of(cb['geometry'])
        if not r:
            continue
        b = {'id': cb['id'], 'outline': r, 'src': src.get('buildings')}
        if cb.get('name'):
            b['name'] = cb['name']
        if cb.get('height_ft'):
            b['height_m'], b['height'] = round(cb['height_ft'] * FT, 2), {'basis': cb['basis'], 'note': cb['note']}
        elif cb.get('storeys'):
            b['height_m'], b['height'] = round(cb['storeys'] * STOREY_M, 2), {'basis': 'storeys', 'note': f"{cb['note']} x {STOREY_M} m"}
        if cb.get('base_elev_ft') is not None:
            b['base_elev_m'] = round(cb['base_elev_ft'] * FT, 2)
        buildings.append(b)
    county_b = list(buildings)

    osm_b = [w for w in osm_ways if 'building' in w.get('tags', {})]
    osm_r = [w for w in osm_ways if 'highway' in w.get('tags', {})]
    for w in osm_b:
        t = w['tags']
        r = tidy([L.xy(g['lon'], g['lat']) for g in w.get('geometry', [])])
        if not r:
            continue
        c = centroid(r)
        host = next((b for b in county_b if inside(c, b['outline'])), None)
        named = {k: t[k] for k in ('name', 'building', 'building:levels', 'height', 'addr:housenumber', 'addr:street') if k in t}
        if host:                                   # the county already has this building: keep its outline, add OSM's names
            host.setdefault('osm', {}).update(named)
            continue
        buildings.append({'id': f"osm-{w['id']}", 'outline': r, 'src': 'osm', 'osm': named})

    for b in buildings:                         # height for those still without one, best source first
        t = b.get('osm', {})
        if 'name' in t and 'name' not in b:
            b['name'] = t['name']
        b['area_m2'] = round(abs(area(b['outline'])), 1)
        if 'height_m' in b:
            continue
        h = num(t.get('height'))
        lv = num(t.get('building:levels'))
        if h and 1 < h < 400:
            b['height_m'], b['height'] = round(h, 2), {'basis': 'tagged', 'note': 'OpenStreetMap height tag'}
        elif lv and 0 < lv < 120:
            b['height_m'], b['height'] = round(lv * STOREY_M, 2), {'basis': 'storeys', 'note': f'{int(lv)} storeys (OpenStreetMap) x {STOREY_M} m'}
        else:
            fl, pid = parcel_floors(centroid(b['outline']))
            if fl:
                b['height_m'], b['height'] = round(fl * STOREY_M, 2), {'basis': 'storeys', 'note': f'{fl} floors on the county record for {pid} x {STOREY_M} m'}
            else:
                kind = t.get('building', 'yes')
                guess = 3.0 if kind in ('garage', 'garages', 'shed', 'carport', 'roof') else 7.0 if kind in ('house', 'detached', 'residential', 'semidetached_house') else 6.0
                b['height_m'], b['height'] = guess, {'basis': 'assumed', 'note': f'no height in any source; assumed for a "{kind}" building'}

    # ---- surfaces: real mapped areas of pavement, sidewalk, driveway, parking (where a county has them) ----
    surfaces = []
    for sf in county['surfaces']:
        for i, r in enumerate(rings_of(sf['geometry'])):
            surfaces.append({'id': f"{sf['id']}-{i}" if i else sf['id'], 'kind': sf['kind'], 'outline': r, 'src': src.get('surfaces')})
    real = {s['kind'] for s in surfaces}

    # ---- roads, sidewalks, paths (OpenStreetMap centrelines; drawn as estimated widths only where no real areas exist) ----
    roads, walks = [], []
    has_separate_sidewalks = any(w['tags'].get('footway') == 'sidewalk' for w in osm_r)
    for w in osm_r:
        t = w['tags']
        kind = road_kind(t)
        if not kind:
            continue
        line = [L.xy(g['lon'], g['lat']) for g in w.get('geometry', [])]
        if len(line) < 2:
            continue
        width, basis = road_width(t, kind)
        f = {'id': f"osm-{w['id']}", 'kind': kind, 'line': line, 'width_m': width, 'width': {'basis': basis}, 'src': 'osm'}
        is_walk = kind in ('sidewalk', 'crossing', 'path', 'steps', 'cycle')
        f['ribbon'] = not (('sidewalk' in real) if is_walk else ('road' in real))   # real areas win over estimated widths
        if t.get('name'):
            f['name'] = t['name']
        if t.get('highway') in ROAD_W:
            f['class'] = t['highway']
        (walks if is_walk else roads).append(f)
        sw = t.get('sidewalk')
        if kind == 'road' and sw in ('both', 'left', 'right') and not has_separate_sidewalks and 'sidewalk' not in real:
            for side, sgn in (('left', 1), ('right', -1)):
                if sw in (side, 'both'):
                    off = offset_line(line, sgn * (width / 2 + 1.5))
                    if off:
                        walks.append({'id': f"osm-{w['id']}-{side}", 'kind': 'sidewalk', 'line': off, 'width_m': 1.8, 'ribbon': True,
                                      'width': {'basis': 'typical for a sidewalk'}, 'src': 'osm',
                                      'basis': f'derived: the road is tagged sidewalk={sw}; placed beside its estimated edge'})

    # ---- pavement edges (where a county maps them as lines) ----
    edges, fixed = [], {}
    for e in county['edges']:
        if e.get('corrected'):
            fixed[e['corrected']] = e['kind']
        for ln in lines_of(e['geometry']):
            edges.append({'id': e['id'], 'kind': e['kind'], 'line': ln, 'src': src.get('edges'), 'raw': e.get('raw')})
    if fixed:
        warnings.append('County pavement layer names corrected: ' + ', '.join(f'"{k}" read as {v}' for k, v in sorted(fixed.items())))

    hb = {}
    for b in buildings:
        hb[b['height']['basis']] = hb.get(b['height']['basis'], 0) + 1
    return {
        'format': 'stroom.site/1',
        'compartment': {'id': 'site', 'kind': 'site', 'access': 'reference', 'note': 'site context is shared and read-only; units and floors refer to it'},
        'query': ctx['query'],
        'origin': {'lat': L.lat0, 'lon': L.lon0, 'is': 'the centroid of the lot' if lot else 'the searched point', 'tz': ctx.get('tz'), 'tz_basis': ctx.get('tz_basis')},
        'units': 'metres; x east, y north; heights and elevations in metres',
        'radius_m': ctx['radius'],
        'assumptions': {'storey_m': STOREY_M, 'lane_m': LANE_M},
        'lot': lot,
        'parcels': out_parcels,
        'buildings': buildings,
        'surfaces': surfaces,
        'roads': roads,
        'walks': walks,
        'pavement_edges': edges,
        'summary': {'parcels': len(out_parcels) + (1 if lot else 0), 'buildings': len(buildings), 'heights': hb, 'roads': len(roads),
                    'walks': len(walks), 'surfaces': len(surfaces), 'pavement_edges': len(edges)},
        'sources': ctx['sources'],
        'warnings': warnings,
    }
