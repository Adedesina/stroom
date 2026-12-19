"""Stroom site lookup: an address (or 'lat, lon', or a parcel ID) -> the lot and its surroundings, normalised.

    from sitekit import lookup
    site = lookup('1972 N High St, Columbus, OH 43201')

Sources are called in parallel; a source that fails becomes a warning and the rest still come back.
"""
import datetime
import math
from concurrent.futures import ThreadPoolExecutor
from .geo import Local, centroid
from .geocode import geocode
from .net import SourceError
from .sources import parcel_source_for, source_for_parcel_id, osm, BY_KEY
from .normalize import build, pave_layer
from . import timezones

AROUND = 120      # metres of surroundings shown past the lot's own edge
MAX_R = 600       # the largest half-box asked for (a very large lot shows less of its surroundings)
EMPTY = {'parcels': [], 'buildings': [], 'edges': [], 'surfaces': []}


class LookupError_(Exception):
    pass


def _now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


def lookup(q, radius=None, src_key=None):
    """radius: metres around the lot's middle; None fits it to the lot (its furthest corner plus AROUND)."""
    q = (q or '').strip()
    if not q:
        raise LookupError_('Type an address, a parcel ID or "lat, lon".')
    warnings, sources = [], {}
    # a parcel picked on the map names its county: the ID alone can be ambiguous between counties
    src, lot = (BY_KEY.get(src_key) if src_key else None) or source_for_parcel_id(q), None

    if src:                                  # a parcel ID in one of the counties we know
        feats = src.parcel_by_id(q)
        if not feats:
            raise LookupError_(f'No parcel {q} in {src.NAME}.')
        lot = feats[0]
        point = {'lat': None, 'lon': None, 'matched': f'parcel {q}', 'geocoder': f'{src.NAME} parcel ID', 'note': ''}
    else:
        point = geocode(q)
        if not point:
            raise LookupError_(f'No match for "{q}". Try the full address with city and state.')
        src = parcel_source_for(point.get('county_fips'), point['lat'], point['lon'])
        if src:
            try:                             # the county's own address point sits on the building; the Census one is on the street
                c = src.locate(point['matched']) if point['geocoder'] != 'typed coordinates' else None
                if c:
                    point.update(lat=c['lat'], lon=c['lon'], geocoder=f"{point['geocoder']} + {src.NAME} address point", note='county address point')
                    sources['address'] = src.SOURCES['address']
            except SourceError as e:
                warnings.append(f'County address point not available ({e}); using the geocoder point.')
            try:
                feats = src.parcel_at(point['lat'], point['lon'])
                lot = feats[0] if feats else None
                if not lot:
                    warnings.append('The point is not inside a parcel (it may be on the street). Use "Other lot" and click the lot.')
            except SourceError as e:
                warnings.append(f'Parcels not available: {e}')
        else:
            warnings.append('No public parcel source for this place yet, so there is no lot line. Buildings and streets come from OpenStreetMap.')

    if lot:                                  # origin: the lot's centroid
        g = lot['geometry']
        ring = g['coordinates'][0] if g['type'] == 'Polygon' else max(g['coordinates'], key=lambda p: len(p[0]))[0]
        lon0, lat0 = centroid([p[:2] for p in ring])
        if point['lat'] is None:
            point.update(lat=lat0, lon=lon0)
    else:
        lat0, lon0 = point['lat'], point['lon']
    L = Local(lat0, lon0)
    if radius is None:
        pts = [L.xy(*p[:2]) for p in ring] if lot else []
        radius = AROUND + max((math.hypot(x, y) for x, y in pts), default=0)
    radius = max(40, min(MAX_R, int(round(radius))))
    bbox = L.bbox(radius)

    jobs = {'osm': lambda: osm.fetch(bbox)}
    if src:
        jobs['county'] = lambda: src.context(bbox, pave_layer)
    got = {}
    with ThreadPoolExecutor(max_workers=2) as ex:
        futs = {k: ex.submit(f) for k, f in jobs.items()}
        for k, f in futs.items():
            try:
                got[k] = f.result()
            except Exception as e:
                warnings.append(f"{'OpenStreetMap' if k == 'osm' else src.NAME} not available: {e}")
    osm_ways, osm_host = got.get('osm', ([], None))
    if 'osm' in got:
        sources['osm'] = {**osm.SOURCE, 'via': osm_host, 'fetched': _now()}
    county = got.get('county', EMPTY)
    src_keys = {}
    if src:
        for key in ('parcels', 'buildings', 'edges', 'surfaces'):
            if key in src.SOURCES and (county[key] or (key == 'parcels' and lot)):
                sid = f"{src.__name__.split('.')[-1]}:{key}"
                sources[sid] = {**src.SOURCES[key], 'fetched': _now()}
                src_keys[key] = sid
    tz, tz_basis = timezones.for_point(point, src)
    if not tz:
        warnings.append('Time zone unknown for this place: sun times use the place set on the plan.')
    ctx = {'query': {'text': q, 'matched': point.get('matched'), 'geocoder': point.get('geocoder'), 'point': L.xy(point['lon'], point['lat']),
                     'note': point.get('note'), 'county': point.get('county'), 'parcel_source': src.NAME if src else None, 'at': _now()},
           'radius': radius, 'sources': sources, 'warnings': warnings, 'tz': tz, 'tz_basis': tz_basis, 'src_keys': src_keys}
    return build(county, lot, osm_ways, L, ctx)
