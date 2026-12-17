"""Parcels in a box, for the lot picker's map: light records (id, address, acres, use, vacant and why) with their
outlines in longitude/latitude. A box is at most about 900 m across: past that the map asks to zoom in."""
from .sources import PARCEL_SOURCES, source_at
from .net import SourceError

MAX_SPAN_DEG = 0.009


def coverage():
    return [{'key': s.__name__.split('.')[-1], 'name': s.NAME, 'box': list(s.BOX)} for s in PARCEL_SOURCES]


def _ring(g):
    if g['type'] == 'Polygon':
        return g['coordinates'][0]
    if g['type'] == 'MultiPolygon':
        return max(g['coordinates'], key=lambda p: len(p[0]))[0]
    return None


def parcels(bbox):
    s, w, n, e = bbox
    if n - s > MAX_SPAN_DEG * 1.5 or e - w > MAX_SPAN_DEG * 2:
        return {'zoom_in': True, 'parcels': [], 'source': None}
    src = source_at((s + n) / 2, (w + e) / 2)
    if not src:
        return {'parcels': [], 'source': None, 'note': 'No public parcel data here yet. You can still pick a point: buildings and streets come from OpenStreetMap.'}
    out = []
    for p in src.parcels_in(bbox):
        r = _ring(p['geometry']) if p.get('geometry') else None
        if not r or len(r) < 4:
            continue
        out.append({'id': p['id'], 'address': p.get('address'), 'acres': p.get('acres'), 'use': p.get('use'),
                    'vacant': bool(p.get('vacant')), 'ring': [[round(x, 7), round(y, 7)] for x, y in (q[:2] for q in r)]})
    return {'parcels': out, 'source': {'key': src.__name__.split('.')[-1], 'name': src.NAME, 'vacant_basis': getattr(src, 'VACANT_BASIS', None),
                                      'parcels': src.SOURCES['parcels']}}
