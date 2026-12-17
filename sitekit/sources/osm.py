"""OpenStreetMap: buildings, roads, sidewalks and paths anywhere in the world.
(c) OpenStreetMap contributors, ODbL 1.0: the attribution must be shown wherever the data is shown.

Overpass (two public servers) is tried first; when both are busy, the main OpenStreetMap API's map call is used,
which returns everything in a small box (fine for a few hundred metres, and the reason the box stays small)."""
from ..net import get_json, SourceError

OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter']
OSM_API = 'https://api.openstreetmap.org/api/0.6/map.json'
SOURCE = {'name': 'OpenStreetMap', 'url': 'https://www.openstreetmap.org/copyright', 'licence': '(c) OpenStreetMap contributors, ODbL 1.0',
          'accuracy': 'community mapped; varies by place'}


def _from_map(d):
    nodes = {e['id']: (e['lon'], e['lat']) for e in d.get('elements', []) if e['type'] == 'node' and 'lat' in e}
    out = []
    for e in d.get('elements', []):
        t = e.get('tags') or {}
        if e['type'] != 'way' or not ('building' in t or 'highway' in t):
            continue
        g = [nodes[n] for n in e.get('nodes', []) if n in nodes]
        if len(g) >= 2:
            out.append({'type': 'way', 'id': e['id'], 'tags': t, 'geometry': [{'lon': x, 'lat': y} for x, y in g]})
    return out


def fetch(bbox):
    """Ways with building or highway tags, each with its geometry, and which server answered."""
    s, w, n, e = bbox
    b = f'{s:.6f},{w:.6f},{n:.6f},{e:.6f}'
    q = f'[out:json][timeout:20];(way["building"]({b});way["highway"]({b}););out geom tags;'
    errors = []
    # main Overpass server, then the OpenStreetMap API, then a second Overpass server (short waits: a lookup should feel quick)
    tries = [('overpass', OVERPASS[0]), ('map', OSM_API), ('overpass', OVERPASS[1])]
    for how, url in tries:
        host = url.split('/')[2]
        try:
            if how == 'overpass':
                return get_json(url, data={'data': q}, timeout=10, retries=0).get('elements', []), host
            return _from_map(get_json(url, {'bbox': f'{w:.6f},{s:.6f},{e:.6f},{n:.6f}'}, timeout=20, retries=0)), host
        except SourceError as err:
            errors.append(f'{host}: {err}')
    raise SourceError('; '.join(errors))
